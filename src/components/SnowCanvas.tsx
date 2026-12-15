import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { DesktopWindowState, FlakeShape, SnowConfig, SnowTelemetry } from '../types/snow';

export interface SnowCanvasHandle {
  shakeSnow: () => void;
  meltAll: () => void;
  clearAllSnow: () => void;
  burstBlizzard: () => void;
  randomizeShapes: () => void;
  sweepWithPenguin: () => void;
}

interface SnowCanvasProps {
  config: SnowConfig;
  windows: DesktopWindowState[];
  taskbarHeight: number;
  onTelemetry?: (telemetry: SnowTelemetry) => void;
}

interface Flake {
  x: number;
  y: number;
  z: number;
  radius: number;
  phase: number;
  freq: number;
  angle: number;
  spin: number;
  opacity: number;
  vx: number;
  vy: number;
  shape: FlakeShape;
  colorIndex: number;
  isAvalanche?: boolean;
}

interface SweptPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  colorIndex?: number;
}

interface DriftSurface {
  id: string;
  buckets: Float32Array;
  lastX: number;
  lastY: number;
  width: number;
}

interface PenguinJob {
  surfaceId: string;
  startX: number;
  endX: number;
  y: number;
  dir: 1 | -1;
}

interface PenguinState {
  active: boolean;
  tool: 'broom' | 'shovel';
  scarfColor: string;
  x: number;
  y: number;
  dir: 1 | -1;
  walkCycle: number;
  phase: 'waiting' | 'walking' | 'hopping' | 'waving' | 'leaving';
  waitTimer: number;
  jobs: PenguinJob[];
  currentJob: PenguinJob | null;
  hopProgress: number;
  hopStartX: number;
  hopStartY: number;
  hopEndX: number;
  hopEndY: number;
  waveTimer: number;
  jumpY: number;
  jumpVy: number;
}

const BUCKET_PX = 4;

const AUTUMN_LEAF_RGB: [number, number, number][] = [
  [249, 115, 22], // vibrant orange
  [251, 146, 60], // bright tangerine
  [245, 158, 11], // warm amber
  [250, 204, 21], // golden yellow
  [234, 88, 12],  // burnt orange
];

function leafRgba(colorIndex: number, alpha: number): string {
  const rgb = AUTUMN_LEAF_RGB[((colorIndex % AUTUMN_LEAF_RGB.length) + AUTUMN_LEAF_RGB.length) % AUTUMN_LEAF_RGB.length];
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function pickShape(cfg: SnowConfig): FlakeShape {
  if (cfg.mixedShapes && cfg.enabledShapes.length > 0) {
    const idx = Math.floor(Math.random() * cfg.enabledShapes.length);
    return cfg.enabledShapes[idx];
  }
  return cfg.flakeShape;
}

export const SnowCanvas = forwardRef<SnowCanvasHandle, SnowCanvasProps>(function SnowCanvas(
  { config, windows, taskbarHeight, onTelemetry },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const configRef = useRef(config);
  const windowsRef = useRef(windows);
  const taskbarHeightRef = useRef(taskbarHeight);
  const telemetryCbRef = useRef(onTelemetry);

  configRef.current = config;
  windowsRef.current = windows;
  taskbarHeightRef.current = taskbarHeight;
  telemetryCbRef.current = onTelemetry;

  const flakesRef = useRef<Flake[]>([]);
  const puffsRef = useRef<SweptPuff[]>([]);
  const driftsRef = useRef<Map<string, DriftSurface>>(new Map());
  const meltingRef = useRef(false);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 800, height: 600 });
  const penguinsRef = useRef<PenguinState[]>([]);
  const snowmanBounceRef = useRef<{ y: number; vy: number }>({ y: 0, vy: 0 });

  const gustRef = useRef<{ x: number; y: number; vx: number; vy: number; active: boolean; down: boolean }>({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    active: false,
    down: false,
  });

  const spawnFlake = (width: number, height: number, cfg: SnowConfig, randomY: boolean): Flake => {
    const z = 0.35 + Math.random() * 0.75;
    const shape = pickShape(cfg);
    const baseR = cfg.flakeSize * 0.48 * z * (0.72 + Math.random() * 0.56);
    const radius = shape === 'bokeh' ? baseR * 1.6 : Math.max(1.4, baseR);
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -radius * 3 - Math.random() * 24,
      z,
      radius,
      phase: Math.random() * Math.PI * 2,
      freq: 0.7 + Math.random() * 1.4,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 1.8,
      opacity: shape === 'bokeh' ? 0.18 + z * 0.34 : Math.min(0.95, 0.34 + z * 0.56),
      vx: 0,
      vy: 0,
      shape,
      colorIndex: Math.floor(Math.random() * AUTUMN_LEAF_RGB.length),
    };
  };

  useEffect(() => {
    const flakes = flakesRef.current;
    if (flakes.length === 0) return;

    const allowed =
      config.mixedShapes && config.enabledShapes.length > 0
        ? new Set(config.enabledShapes)
        : new Set<FlakeShape>([config.flakeShape]);

    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      if (!f.isAvalanche && !allowed.has(f.shape)) {
        f.shape = pickShape(config);
        f.opacity = f.shape === 'bokeh' ? 0.18 + f.z * 0.34 : Math.min(0.95, 0.34 + f.z * 0.56);
      }
    }
  }, [config.flakeShape, config.mixedShapes, config.enabledShapes]);

  const buildPenguinAgent = (
    tool: 'broom' | 'shovel',
    scarfColor: string,
    waitTimer: number,
    jobs: PenguinJob[],
    tbTop: number
  ): PenguinState => {
    const clonedJobs = jobs.map((j) => ({ ...j }));
    const firstJob = clonedJobs.shift()!;
    const isTaskbar = firstJob.surfaceId === 'taskbar';
    return {
      active: true,
      tool,
      scarfColor,
      x: -28,
      y: isTaskbar ? firstJob.y : tbTop,
      dir: 1,
      walkCycle: tool === 'shovel' ? 1.4 : 0,
      phase: waitTimer > 0 ? 'waiting' : isTaskbar ? 'walking' : 'hopping',
      waitTimer,
      jobs: clonedJobs,
      currentJob: firstJob,
      hopProgress: 0,
      hopStartX: -20,
      hopStartY: firstJob.y - 24,
      hopEndX: firstJob.startX,
      hopEndY: firstJob.y,
      waveTimer: 0,
      jumpY: 0,
      jumpVy: 0,
    };
  };

  useImperativeHandle(ref, () => ({
    shakeSnow: () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const drifts = driftsRef.current;
      const flakes = flakesRef.current;
      drifts.forEach((surface) => {
        for (let i = 0; i < surface.buckets.length; i += 2) {
          const h = surface.buckets[i];
          if (h > 1.8) {
            flakes.push({
              x: surface.lastX + i * BUCKET_PX,
              y: surface.lastY - h * 0.5,
              z: 0.7 + Math.random() * 0.35,
              radius: 1.8 + Math.random() * 2.1,
              phase: Math.random() * Math.PI * 2,
              freq: 1.4,
              angle: 0,
              spin: (Math.random() - 0.5) * 2.5,
              opacity: 0.9,
              vx: (Math.random() - 0.5) * 90,
              vy: 20 + Math.random() * 55,
              shape: 'circle',
              colorIndex: Math.floor(Math.random() * AUTUMN_LEAF_RGB.length),
              isAvalanche: true,
            });
          }
          surface.buckets[i] = 0;
          if (i + 1 < surface.buckets.length) surface.buckets[i + 1] = 0;
        }
      });
    },
    meltAll: () => {
      meltingRef.current = true;
    },
    clearAllSnow: () => {
      driftsRef.current.forEach((surface) => {
        surface.buckets.fill(0);
      });
      flakesRef.current = [];
      puffsRef.current = [];
    },
    burstBlizzard: () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const cfg = configRef.current;
      if (!cfg.snowEnabled) return;
      for (let i = 0; i < 90; i++) {
        const f = spawnFlake(rect.width, rect.height, cfg, false);
        f.y = Math.random() * rect.height * 0.25 - 20;
        f.vx = cfg.windSpeed * 24 + (Math.random() - 0.5) * 60;
        f.isAvalanche = true;
        flakesRef.current.push(f);
      }
    },
    randomizeShapes: () => {
      const cfg = configRef.current;
      const flakes = flakesRef.current;
      for (let i = 0; i < flakes.length; i++) {
        if (!flakes[i].isAvalanche) {
          const nextShape = pickShape(cfg);
          flakes[i].shape = nextShape;
          flakes[i].opacity =
            nextShape === 'bokeh'
              ? 0.18 + flakes[i].z * 0.34
              : Math.min(0.95, 0.34 + flakes[i].z * 0.56);
        }
      }
    },
    sweepWithPenguin: () => {
      const { width, height } = sizeRef.current;
      const cfg = configRef.current;
      const tbTop = height - taskbarHeightRef.current;
      const openWins = windowsRef.current
        .filter((w) => w.isOpen && !w.isMinimized && !w.isMaximized)
        .sort((a, b) => a.y - b.y);

      const jobs: PenguinJob[] = [];
      let maxSnowPx = 0;

      for (const win of openWins) {
        const surf = driftsRef.current.get(win.id);
        let hasSnow = false;
        if (surf) {
          for (let i = 0; i < surf.buckets.length; i++) {
            if (surf.buckets[i] > maxSnowPx) maxSnowPx = surf.buckets[i];
            if (surf.buckets[i] > 0.6) {
              hasSnow = true;
            }
          }
        }
        if (hasSnow && win.y > 32) {
          jobs.push({
            surfaceId: win.id,
            startX: win.x + 12,
            endX: win.x + win.width - 12,
            y: win.y,
            dir: 1,
          });
        }
      }

      const tbSurf = driftsRef.current.get('taskbar');
      if (tbSurf) {
        for (let i = 0; i < tbSurf.buckets.length; i++) {
          if (tbSurf.buckets[i] > maxSnowPx) maxSnowPx = tbSurf.buckets[i];
        }
      }

      jobs.push({
        surfaceId: 'taskbar',
        startX: 24,
        endX: Math.max(120, width - 24),
        y: tbTop,
        dir: 1,
      });

      const useDuo = cfg.penguinDuo || maxSnowPx >= 11;
      const isAutumn = cfg.theme === 'autumn';
      const nextPenguins: PenguinState[] = [
        buildPenguinAgent('broom', isAutumn ? '#F59E0B' : '#38BDF8', 0, jobs, tbTop),
      ];

      if (useDuo) {
        nextPenguins.push(buildPenguinAgent('shovel', isAutumn ? '#EA580C' : '#FB7185', 0.65, jobs, tbTop));
      }

      penguinsRef.current = nextPenguins;
    },
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    const driftCanvas = document.createElement('canvas');
    const driftCtx = driftCanvas.getContext('2d');

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      sizeRef.current = { width, height };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      driftCanvas.width = canvas.width;
      driftCanvas.height = canvas.height;
      driftCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);

      const tbBuckets = Math.max(1, Math.ceil(width / BUCKET_PX));
      const existingTb = driftsRef.current.get('taskbar');
      if (!existingTb || existingTb.buckets.length !== tbBuckets) {
        const nextBuckets = new Float32Array(tbBuckets);
        if (existingTb) {
          const copyLen = Math.min(existingTb.buckets.length, tbBuckets);
          nextBuckets.set(existingTb.buckets.subarray(0, copyLen));
        }
        driftsRef.current.set('taskbar', {
          id: 'taskbar',
          buckets: nextBuckets,
          lastX: 0,
          lastY: height - taskbarHeightRef.current,
          width,
        });
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    if (flakesRef.current.length === 0 && configRef.current.snowEnabled) {
      const cfg = configRef.current;
      for (let i = 0; i < cfg.flakeCount; i++) {
        flakesRef.current.push(spawnFlake(width, height, cfg, true));
      }
    }

    const sweepDriftAtPoint = (cx: number, cy: number, radiusPx: number, dirX: number) => {
      driftsRef.current.forEach((surface) => {
        if (Math.abs(cy - surface.lastY) > 36) return;
        const startBucket = Math.max(0, Math.floor((cx - radiusPx - surface.lastX) / BUCKET_PX));
        const endBucket = Math.min(
          surface.buckets.length - 1,
          Math.ceil((cx + radiusPx - surface.lastX) / BUCKET_PX)
        );
        for (let b = startBucket; b <= endBucket; b++) {
          const h = surface.buckets[b];
          if (h > 0.3) {
            if (Math.random() < 0.35) {
              puffsRef.current.push({
                x: surface.lastX + b * BUCKET_PX,
                y: surface.lastY - Math.min(h, 8),
                vx: dirX * (25 + Math.random() * 55) + (Math.random() - 0.5) * 40,
                vy: -28 - Math.random() * 45,
                radius: 1.8 + Math.random() * 2.2,
                life: 0,
                maxLife: 0.45 + Math.random() * 0.35,
                colorIndex: Math.floor(Math.random() * AUTUMN_LEAF_RGB.length),
              });
            }
            surface.buckets[b] = 0;
          }
        }
      });
    };

    const parentEl = canvas.parentElement;
    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = e.clientX - rect.left;
      const ny = e.clientY - rect.top;
      const g = gustRef.current;
      g.vx = (nx - g.x) * 0.85;
      g.vy = (ny - g.y) * 0.85;
      g.x = nx;
      g.y = ny;
      g.active = true;

      if (configRef.current.cursorMode === 'broom' || g.down) {
        const dirSign = g.vx >= 0 ? 1 : -1;
        sweepDriftAtPoint(nx, ny, configRef.current.cursorMode === 'broom' ? 28 : 20, dirSign);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = e.clientX - rect.left;
      const ny = e.clientY - rect.top;

      // Check if user clicked on an active penguin for a joyful hop!
      for (const p of penguinsRef.current) {
        if (!p.active || p.phase === 'waiting') continue;
        const dist = Math.hypot(nx - p.x, ny - (p.y - 20 - p.jumpY));
        if (dist <= 36) {
          p.jumpVy = 235;
          for (let s = 0; s < 8; s++) {
            const a = (s / 8) * Math.PI * 2;
            puffsRef.current.push({
              x: p.x,
              y: p.y - 22 - p.jumpY,
              vx: Math.cos(a) * (45 + Math.random() * 40),
              vy: Math.sin(a) * (45 + Math.random() * 40) - 35,
              radius: 2 + Math.random() * 1.8,
              life: 0,
              maxLife: 0.55,
              colorIndex: s % AUTUMN_LEAF_RGB.length,
            });
          }
          break;
        }
      }

      // Check if user clicked on the taskbar snowman
      if (configRef.current.showSnowman) {
        const snowmanX = Math.max(120, width * 0.78);
        const snowmanY = height - taskbarHeightRef.current;
        if (Math.hypot(nx - snowmanX, ny - (snowmanY - 26)) <= 32) {
          snowmanBounceRef.current.vy = 180;
          for (let s = 0; s < 6; s++) {
            puffsRef.current.push({
              x: snowmanX + (Math.random() - 0.5) * 16,
              y: snowmanY - 34,
              vx: (Math.random() - 0.5) * 70,
              vy: -50 - Math.random() * 45,
              radius: 2.1,
              life: 0,
              maxLife: 0.5,
              colorIndex: s % AUTUMN_LEAF_RGB.length,
            });
          }
        }
      }

      if (e.target === parentEl || e.target === canvas) {
        gustRef.current.down = true;
      }
      if (configRef.current.cursorMode === 'broom') {
        sweepDriftAtPoint(nx, ny, 32, 1);
      }
    };

    const onPointerUp = () => {
      gustRef.current.down = false;
    };
    const onPointerLeave = () => {
      gustRef.current.active = false;
      gustRef.current.down = false;
    };

    parentEl?.addEventListener('pointermove', onPointerMove);
    parentEl?.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    parentEl?.addEventListener('pointerleave', onPointerLeave);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let frameCount = 0;
    let fpsTimer = 0;
    let currentFps = 60;

    const drawCrystalFlake = (x: number, y: number, r: number, angle: number, opacity: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.strokeStyle = `rgba(240, 249, 255, ${opacity})`;
      ctx.lineWidth = Math.max(0.85, r * 0.16);
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        ctx.beginPath();
        ctx.moveTo(-cos * r, -sin * r);
        ctx.lineTo(cos * r, sin * r);
        ctx.stroke();

        if (r >= 3.2) {
          const bx = cos * r * 0.58;
          const by = sin * r * 0.58;
          const barbLen = r * 0.32;
          const a1 = a + Math.PI / 4;
          const a2 = a - Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a1) * barbLen, by + Math.sin(a1) * barbLen);
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a2) * barbLen, by + Math.sin(a2) * barbLen);
          ctx.moveTo(-bx, -by);
          ctx.lineTo(-bx - Math.cos(a1) * barbLen, -by - Math.sin(a1) * barbLen);
          ctx.moveTo(-bx, -by);
          ctx.lineTo(-bx - Math.cos(a2) * barbLen, -by - Math.sin(a2) * barbLen);
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    const drawStarFlake = (x: number, y: number, r: number, angle: number, opacity: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      const points = 6;
      const outerR = r * 1.38;
      const innerR = r * 0.54;
      for (let i = 0; i < points * 2; i++) {
        const rad = i % 2 === 0 ? outerR : innerR;
        const a = (i * Math.PI) / points;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(240, 249, 255, ${opacity * 0.9})`;
      ctx.fill();
      ctx.restore();
    };

    const drawGeometricFlake = (x: number, y: number, r: number, angle: number, opacity: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      const outerR = r * 1.32;
      const innerR = r * 0.62;

      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * outerR;
        const py = Math.sin(a) * outerR;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = `rgba(224, 242, 254, ${opacity})`;
      ctx.lineWidth = Math.max(0.9, r * 0.16);
      ctx.stroke();

      if (r >= 2.3) {
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = (i * 2 * Math.PI) / 3;
          const px = Math.cos(a) * innerR;
          const py = Math.sin(a) * innerR;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = `rgba(240, 249, 255, ${opacity * 0.65})`;
        ctx.fill();
      }
      ctx.restore();
    };

    const drawBirchLeaf = (x: number, y: number, r: number, angle: number, opacity: number, colorIdx: number) => {
      const lr = Math.max(2.2, r * 1.45);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, -lr);
      ctx.quadraticCurveTo(lr * 0.92, -lr * 0.25, 0, lr * 0.95);
      ctx.quadraticCurveTo(-lr * 0.92, -lr * 0.25, 0, -lr);
      ctx.closePath();
      ctx.fillStyle = leafRgba(colorIdx, opacity);
      ctx.fill();

      ctx.strokeStyle = `rgba(120, 53, 15, ${Math.min(0.65, opacity * 0.65)})`;
      ctx.lineWidth = Math.max(0.75, lr * 0.11);
      ctx.beginPath();
      ctx.moveTo(0, -lr * 0.72);
      ctx.lineTo(0, lr * 1.22);
      ctx.stroke();
      ctx.restore();
    };

    const drawMapleLeaf = (x: number, y: number, r: number, angle: number, opacity: number, colorIdx: number) => {
      const lr = Math.max(2.6, r * 1.65);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, -lr);
      ctx.lineTo(lr * 0.26, -lr * 0.42);
      ctx.lineTo(lr * 0.88, -lr * 0.46);
      ctx.lineTo(lr * 0.48, lr * 0.04);
      ctx.lineTo(lr * 0.74, lr * 0.55);
      ctx.lineTo(lr * 0.18, lr * 0.34);
      ctx.lineTo(0, lr * 0.7);
      ctx.lineTo(-lr * 0.18, lr * 0.34);
      ctx.lineTo(-lr * 0.74, lr * 0.55);
      ctx.lineTo(-lr * 0.48, lr * 0.04);
      ctx.lineTo(-lr * 0.88, -lr * 0.46);
      ctx.lineTo(-lr * 0.26, -lr * 0.42);
      ctx.closePath();
      ctx.fillStyle = leafRgba(colorIdx, opacity);
      ctx.fill();

      ctx.strokeStyle = `rgba(120, 53, 15, ${Math.min(0.65, opacity * 0.6)})`;
      ctx.lineWidth = Math.max(0.75, lr * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, -lr * 0.58);
      ctx.lineTo(0, lr * 1.15);
      ctx.stroke();
      ctx.restore();
    };

    const drawGinkgoLeaf = (x: number, y: number, r: number, angle: number, opacity: number, colorIdx: number) => {
      const lr = Math.max(2.4, r * 1.55);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, lr * 0.72);
      ctx.lineTo(-lr * 0.92, -lr * 0.38);
      ctx.quadraticCurveTo(-lr * 0.42, -lr * 0.98, -lr * 0.05, -lr * 0.62);
      ctx.lineTo(0, -lr * 0.38);
      ctx.lineTo(lr * 0.05, -lr * 0.62);
      ctx.quadraticCurveTo(lr * 0.42, -lr * 0.98, lr * 0.92, -lr * 0.38);
      ctx.closePath();
      ctx.fillStyle = leafRgba(colorIdx, opacity);
      ctx.fill();

      ctx.strokeStyle = `rgba(120, 53, 15, ${Math.min(0.6, opacity * 0.6)})`;
      ctx.lineWidth = Math.max(0.7, lr * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, lr * 0.65);
      ctx.lineTo(0, lr * 1.18);
      ctx.stroke();
      ctx.restore();
    };

    const drawOakLeaf = (x: number, y: number, r: number, angle: number, opacity: number, colorIdx: number) => {
      const lr = Math.max(2.5, r * 1.6);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(0, -lr);
      ctx.quadraticCurveTo(lr * 0.46, -lr * 0.72, lr * 0.32, -lr * 0.42);
      ctx.quadraticCurveTo(lr * 0.85, -lr * 0.25, lr * 0.44, lr * 0.06);
      ctx.quadraticCurveTo(lr * 0.72, lr * 0.42, lr * 0.24, lr * 0.56);
      ctx.lineTo(0, lr * 0.8);
      ctx.lineTo(-lr * 0.24, lr * 0.56);
      ctx.quadraticCurveTo(-lr * 0.72, lr * 0.42, -lr * 0.44, lr * 0.06);
      ctx.quadraticCurveTo(-lr * 0.85, -lr * 0.25, -lr * 0.32, -lr * 0.42);
      ctx.quadraticCurveTo(-lr * 0.46, -lr * 0.72, 0, -lr);
      ctx.closePath();
      ctx.fillStyle = leafRgba(colorIdx, opacity);
      ctx.fill();

      ctx.strokeStyle = `rgba(120, 53, 15, ${Math.min(0.65, opacity * 0.6)})`;
      ctx.lineWidth = Math.max(0.7, lr * 0.1);
      ctx.beginPath();
      ctx.moveTo(0, -lr * 0.68);
      ctx.lineTo(0, lr * 1.18);
      ctx.stroke();
      ctx.restore();
    };

    const drawSmoothDrift = (
      targetCtx: CanvasRenderingContext2D,
      startX: number,
      baseY: number,
      buckets: Float32Array,
      isAutumn: boolean
    ) => {
      let hasSnow = false;
      for (let i = 0; i < buckets.length; i++) {
        if (buckets[i] > 0.35) {
          hasSnow = true;
          break;
        }
      }
      if (!hasSnow) return;

      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.moveTo(startX, baseY + 1);

      for (let i = 0; i < buckets.length; i++) {
        const x = startX + i * BUCKET_PX;
        const y = baseY - buckets[i];
        if (i === 0) {
          targetCtx.lineTo(x, y);
        } else {
          const prevX = startX + (i - 1) * BUCKET_PX;
          const prevY = baseY - buckets[i - 1];
          const midX = (prevX + x) * 0.5;
          const midY = (prevY + y) * 0.5;
          targetCtx.quadraticCurveTo(prevX, prevY, midX, midY);
        }
      }
      const endX = startX + buckets.length * BUCKET_PX;
      targetCtx.lineTo(endX, baseY - buckets[buckets.length - 1]);
      targetCtx.lineTo(endX, baseY + 1);
      targetCtx.closePath();

      const grad = targetCtx.createLinearGradient(0, baseY - 22, 0, baseY + 1);
      if (isAutumn) {
        grad.addColorStop(0, 'rgba(251, 191, 36, 0.94)');
        grad.addColorStop(0.45, 'rgba(249, 115, 22, 0.92)');
        grad.addColorStop(1, 'rgba(194, 65, 12, 0.88)');
      } else {
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
        grad.addColorStop(1, 'rgba(219, 234, 254, 0.85)');
      }
      targetCtx.fillStyle = grad;
      targetCtx.fill();
      targetCtx.restore();
    };

    const drawSnowman = (sx: number, sy: number, bounceY: number, isAutumn: boolean) => {
      ctx.save();
      ctx.translate(sx, sy - bounceY);

      // Ground shadow
      ctx.fillStyle = 'rgba(2, 6, 23, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 1 + bounceY * 0.4, 17, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Twig arms
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, -28);
      ctx.lineTo(-22, -35);
      ctx.moveTo(-18, -32.5);
      ctx.lineTo(-21, -38);
      ctx.moveTo(10, -28);
      ctx.lineTo(22, -35);
      ctx.moveTo(18, -32.5);
      ctx.lineTo(22, -37.5);
      ctx.stroke();

      // Bottom snowball
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(0, -12, 13.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Middle snowball
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, -28, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Coal buttons
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(0, -30, 1.5, 0, Math.PI * 2);
      ctx.arc(0, -24.5, 1.5, 0, Math.PI * 2);
      ctx.arc(0, -14, 1.6, 0, Math.PI * 2);
      ctx.fill();

      // Cozy scarf
      ctx.fillStyle = isAutumn ? '#EA580C' : '#FB7185';
      ctx.beginPath();
      ctx.roundRect(-8.5, -37.5, 17, 4.2, 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(3.5, -36, 4, 9, 1.8);
      ctx.fill();

      // Head snowball
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, -43.5, 8.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Coal eyes
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(-2.8, -45.2, 1.35, 0, Math.PI * 2);
      ctx.arc(2.8, -45.2, 1.35, 0, Math.PI * 2);
      ctx.fill();

      // Carrot nose
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(0, -43.8);
      ctx.lineTo(7.5, -42.5);
      ctx.lineTo(0, -41.2);
      ctx.closePath();
      ctx.fill();

      // Top hat
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.roundRect(-10.5, -52.2, 21, 3, 1.5);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(-6.5, -62.5, 13, 11, 2);
      ctx.fill();
      ctx.fillStyle = isAutumn ? '#F59E0B' : '#38BDF8';
      ctx.fillRect(-6.5, -54.5, 13, 2.2);

      ctx.restore();
    };

    const drawCartoonPenguin = (p: PenguinState) => {
      if (!p.active || p.phase === 'waiting') return;

      const isWaving = p.phase === 'waving';
      const waddle = p.phase === 'walking' || p.phase === 'leaving' ? Math.sin(p.walkCycle * 6) : 0;
      const bounce =
        p.phase === 'walking' || p.phase === 'leaving' ? Math.abs(Math.sin(p.walkCycle * 6)) * 2.5 : 0;
      const toolSwing = p.phase === 'walking' ? Math.sin(p.walkCycle * 9) * 0.28 : 0;

      ctx.save();
      ctx.translate(p.x, p.y - bounce - p.jumpY);
      if (!isWaving) {
        ctx.scale(p.dir, 1);
      }
      ctx.rotate(waddle * 0.08);

      // Soft ground shadow
      ctx.fillStyle = 'rgba(2, 6, 23, 0.26)';
      ctx.beginPath();
      ctx.ellipse(0, 1 + (bounce + p.jumpY) * 0.35, 14, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cute orange webbed feet
      const leftFootX = -5 + waddle * 4;
      const rightFootX = 5 - waddle * 4;
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.ellipse(leftFootX, -1.5, 5.2, 2.5, 0, 0, Math.PI * 2);
      ctx.ellipse(rightFootX, -1.5, 5.2, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Chubby body
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.ellipse(0, -17, 13.5, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      // Soft white belly
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.ellipse(isWaving ? 0 : 2.5, -15.5, 9.5, 12.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Round cartoon head
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(0, -33, 11.5, 0, Math.PI * 2);
      ctx.fill();

      // White face mask
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      if (isWaving) {
        ctx.ellipse(-3.6, -32.2, 4.2, 5.2, 0, 0, Math.PI * 2);
        ctx.ellipse(3.6, -32.2, 4.2, 5.2, 0, 0, Math.PI * 2);
      } else {
        ctx.ellipse(3.5, -32.2, 6.2, 6.6, 0, 0, Math.PI * 2);
      }
      ctx.fill();

      // Eyes + catchlights
      ctx.fillStyle = '#0F172A';
      if (isWaving) {
        ctx.beginPath();
        ctx.arc(-4.2, -33.5, 2.0, 0, Math.PI * 2);
        ctx.arc(4.2, -33.5, 2.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(-3.6, -34.2, 0.7, 0, Math.PI * 2);
        ctx.arc(4.8, -34.2, 0.7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(4.8, -33.6, 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(5.4, -34.3, 0.75, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rosy cheeks
      ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
      ctx.beginPath();
      if (isWaving) {
        ctx.ellipse(-6.5, -30.2, 2.3, 1.4, 0, 0, Math.PI * 2);
        ctx.ellipse(6.5, -30.2, 2.3, 1.4, 0, 0, Math.PI * 2);
      } else {
        ctx.ellipse(2.2, -30, 2.4, 1.4, 0, 0, Math.PI * 2);
      }
      ctx.fill();

      // Orange beak
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      if (isWaving) {
        ctx.moveTo(-2.8, -31.2);
        ctx.lineTo(2.8, -31.2);
        ctx.lineTo(0, -27.8);
      } else {
        ctx.moveTo(8.5, -32.2);
        ctx.lineTo(15.2, -30.2);
        ctx.lineTo(8.5, -28.0);
      }
      ctx.closePath();
      ctx.fill();

      // Colored winter scarf
      ctx.fillStyle = p.scarfColor;
      ctx.beginPath();
      ctx.roundRect(-10.5, -25.2, 21, 5.2, 2.6);
      ctx.fill();

      if (!isWaving) {
        const tailWave = Math.sin(p.walkCycle * 7) * 2.2;
        ctx.beginPath();
        ctx.moveTo(-8, -22.5);
        ctx.quadraticCurveTo(-15, -20 + tailWave, -17, -14 + tailWave);
        ctx.lineTo(-12.5, -13.5 + tailWave);
        ctx.quadraticCurveTo(-11, -18.5, -6, -21);
        ctx.closePath();
        ctx.fill();
      }

      if (isWaving) {
        const waveAngle = -0.75 + Math.sin(p.waveTimer * 10) * 0.45;
        ctx.save();
        ctx.translate(11, -20);
        ctx.rotate(waveAngle);
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.ellipse(5, 0, 7, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.tool === 'shovel') {
        // Cartoon Snow Shovel held forward
        ctx.save();
        ctx.translate(6, -15);
        ctx.rotate(toolSwing * 0.7);

        // Shovel handle
        ctx.strokeStyle = '#92400E';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-5, -10);
        ctx.lineTo(13, 10);
        ctx.stroke();

        // D-grip handle
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(-6.5, -11.5, 2.6, 0, Math.PI * 2);
        ctx.stroke();

        // Blue shovel scoop blade
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.roundRect(10.5, 7.5, 10.5, 7.5, 2);
        ctx.fill();
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.restore();

        ctx.save();
        ctx.translate(4, -17);
        ctx.rotate(0.42 + toolSwing * 0.35);
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.ellipse(4, 1, 7.2, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        // Sweeping wooden broom
        ctx.save();
        ctx.translate(6, -16);
        ctx.rotate(toolSwing);

        ctx.strokeStyle = '#B45309';
        ctx.lineWidth = 2.7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-6, -10);
        ctx.lineTo(13, 12);
        ctx.stroke();

        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(10.5, 9.5);
        ctx.lineTo(15.2, 11.2);
        ctx.stroke();

        ctx.fillStyle = '#FBBF24';
        ctx.beginPath();
        ctx.moveTo(10.5, 9.8);
        ctx.lineTo(15.5, 10.8);
        ctx.lineTo(20.5, 17.5);
        ctx.lineTo(8.5, 16.8);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = '#D97706';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(12, 11.5);
        ctx.lineTo(12.5, 16.5);
        ctx.moveTo(14.5, 11.5);
        ctx.lineTo(16.5, 16.8);
        ctx.stroke();

        ctx.restore();

        ctx.save();
        ctx.translate(4, -17);
        ctx.rotate(0.45 + toolSwing * 0.4);
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.ellipse(4, 1, 7.2, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      frameCount++;
      fpsTimer += dt;

      const cfg = configRef.current;
      const openWins = windowsRef.current
        .filter((w) => w.isOpen && !w.isMinimized)
        .map((w) =>
          w.isMaximized
            ? { ...w, x: 0, y: 0, width, height: height - taskbarHeightRef.current }
            : w
        )
        .sort((a, b) => b.zIndex - a.zIndex);

      const tbTop = height - taskbarHeightRef.current;

      const activeIds = new Set<string>(['taskbar']);
      for (const win of openWins) {
        activeIds.add(win.id);
        const targetBuckets = Math.max(1, Math.ceil(win.width / BUCKET_PX));
        let surface = driftsRef.current.get(win.id);
        if (!surface) {
          surface = {
            id: win.id,
            buckets: new Float32Array(targetBuckets),
            lastX: win.x,
            lastY: win.y,
            width: win.width,
          };
          driftsRef.current.set(win.id, surface);
        } else {
          if (surface.buckets.length !== targetBuckets) {
            const resized = new Float32Array(targetBuckets);
            resized.set(surface.buckets.subarray(0, Math.min(surface.buckets.length, targetBuckets)));
            surface.buckets = resized;
            surface.width = win.width;
          }
          const moveDist = Math.hypot(win.x - surface.lastX, win.y - surface.lastY);
          if (moveDist > 9) {
            const shedRatio = Math.min(0.65, moveDist / 55);
            for (let i = 0; i < surface.buckets.length; i += 2) {
              const h = surface.buckets[i];
              if (h > 1.5 && Math.random() < shedRatio) {
                flakesRef.current.push({
                  x: win.x + i * BUCKET_PX,
                  y: win.y - h * 0.3,
                  z: 0.75,
                  radius: 1.8 + Math.random() * 1.8,
                  phase: Math.random() * Math.PI * 2,
                  freq: 1.2,
                  angle: 0,
                  spin: 0,
                  opacity: 0.88,
                  vx: (win.x - surface.lastX) * 1.5 + (Math.random() - 0.5) * 40,
                  vy: 25 + Math.random() * 45,
                  shape: pickShape(cfg),
                  colorIndex: Math.floor(Math.random() * AUTUMN_LEAF_RGB.length),
                  isAvalanche: true,
                });
                surface.buckets[i] *= 0.35;
              }
            }
          }
          surface.lastX = win.x;
          surface.lastY = win.y;
        }
      }

      driftsRef.current.forEach((_, key) => {
        if (!activeIds.has(key)) {
          driftsRef.current.delete(key);
        }
      });

      const tbSurface = driftsRef.current.get('taskbar');
      if (tbSurface) {
        tbSurface.lastY = tbTop;
      }

      if (meltingRef.current || !cfg.accumulate) {
        let anyLeft = false;
        driftsRef.current.forEach((surface) => {
          for (let i = 0; i < surface.buckets.length; i++) {
            if (surface.buckets[i] > 0.05) {
              surface.buckets[i] *= Math.pow(0.08, dt);
              anyLeft = true;
            } else {
              surface.buckets[i] = 0;
            }
          }
        });
        if (!anyLeft) meltingRef.current = false;
      }

      // Snowman click bounce physics
      const sb = snowmanBounceRef.current;
      if (sb.y > 0 || sb.vy !== 0) {
        sb.y += sb.vy * dt;
        sb.vy -= 680 * dt;
        if (sb.y <= 0) {
          sb.y = 0;
          sb.vy = 0;
        }
      }

      // Update Swept Puffs
      const puffs = puffsRef.current;
      for (let i = puffs.length - 1; i >= 0; i--) {
        const pf = puffs[i];
        pf.life += dt;
        pf.x += pf.vx * dt;
        pf.y += pf.vy * dt;
        pf.vy += 120 * dt;
        if (pf.life >= pf.maxLife) {
          puffs.splice(i, 1);
        }
      }

      // Update Penguin Agents (Single or Duo)
      const snowmanX = Math.max(120, width * 0.78);
      for (let pIdx = penguinsRef.current.length - 1; pIdx >= 0; pIdx--) {
        const p = penguinsRef.current[pIdx];
        if (!p.active) {
          penguinsRef.current.splice(pIdx, 1);
          continue;
        }

        if (p.phase === 'waiting') {
          p.waitTimer -= dt;
          if (p.waitTimer <= 0) {
            p.phase = p.currentJob && p.currentJob.surfaceId === 'taskbar' ? 'walking' : 'hopping';
          }
          continue;
        }

        // Click-jump physics
        if (p.jumpY > 0 || p.jumpVy !== 0) {
          p.jumpY += p.jumpVy * dt;
          p.jumpVy -= 760 * dt;
          if (p.jumpY <= 0) {
            p.jumpY = 0;
            p.jumpVy = 0;
          }
        }

        p.walkCycle += dt * 1.6;
        if (p.phase === 'hopping') {
          p.hopProgress = Math.min(1, p.hopProgress + dt * 1.9);
          const t = p.hopProgress;
          p.x = p.hopStartX + (p.hopEndX - p.hopStartX) * t;
          const linearY = p.hopStartY + (p.hopEndY - p.hopStartY) * t;
          const arc = Math.sin(t * Math.PI) * 38;
          p.y = linearY - arc;
          if (t >= 1) {
            p.phase = 'walking';
            p.y = p.hopEndY;
          }
        } else if (p.phase === 'walking' && p.currentJob) {
          const job = p.currentJob;
          if (job.surfaceId === 'taskbar') {
            p.y = tbTop;
            job.endX = Math.max(120, width - 24);
            // Hop politely over the snowman if present
            if (cfg.showSnowman && Math.abs(p.x - snowmanX) < 18 && p.jumpY === 0 && p.jumpVy === 0) {
              p.jumpVy = 215;
            }
          } else {
            const winSurf = driftsRef.current.get(job.surfaceId);
            if (winSurf) {
              p.y = winSurf.lastY;
              job.endX = winSurf.lastX + winSurf.width - 12;
            }
          }

          const walkSpeed = job.surfaceId === 'taskbar' ? 165 : 135;
          p.x += p.dir * walkSpeed * dt;

          sweepDriftAtPoint(p.x + p.dir * 16, p.y, p.tool === 'shovel' ? 28 : 22, p.dir);

          if ((p.dir === 1 && p.x >= job.endX) || (p.dir === -1 && p.x <= job.endX)) {
            if (p.jobs.length > 0) {
              const nextJob = p.jobs.shift()!;
              p.currentJob = nextJob;
              p.phase = 'hopping';
              p.hopProgress = 0;
              p.hopStartX = p.x;
              p.hopStartY = p.y;
              p.hopEndX = nextJob.startX;
              p.hopEndY = nextJob.y;
              p.dir = nextJob.endX >= nextJob.startX ? 1 : -1;
            } else {
              p.phase = 'waving';
              p.waveTimer = 0;
            }
          }
        } else if (p.phase === 'waving') {
          p.waveTimer += dt;
          if (p.waveTimer >= 1.15) {
            p.phase = 'leaving';
            p.dir = 1;
          }
        } else if (p.phase === 'leaving') {
          p.x += 175 * dt;
          if (p.x > width + 48) {
            p.active = false;
            p.currentJob = null;
          }
        }
      }

      const flakes = flakesRef.current;
      if (!cfg.paused) {
        elapsed += dt;
        const targetCount = cfg.snowEnabled ? cfg.flakeCount : 0;
        const baseFlakesCount = flakes.filter((f) => !f.isAvalanche).length;

        if (baseFlakesCount < targetCount) {
          const toAdd = Math.min(18, targetCount - baseFlakesCount);
          for (let i = 0; i < toAdd; i++) {
            flakes.push(spawnFlake(width, height, cfg, false));
          }
        } else if (baseFlakesCount > targetCount) {
          let removed = 0;
          const toRemove = cfg.snowEnabled ? baseFlakesCount - targetCount : Math.min(20, baseFlakesCount);
          for (let i = flakes.length - 1; i >= 0 && removed < toRemove; i--) {
            if (!flakes[i].isAvalanche) {
              if (!cfg.snowEnabled) {
                flakes[i].opacity -= dt * 2.2;
                if (flakes[i].opacity <= 0.02) {
                  flakes.splice(i, 1);
                  removed++;
                }
              } else {
                flakes.splice(i, 1);
                removed++;
              }
            }
          }
        }

        const windBase = cfg.windSpeed * 15;
        const turb = cfg.turbulence / 100;
        const g = gustRef.current;

        for (let i = flakes.length - 1; i >= 0; i--) {
          const f = flakes[i];
          const sway = Math.sin(elapsed * f.freq + f.phase) * (16 + turb * 54) * f.z;
          const targetVx = windBase * f.z + sway;
          const targetVy = (44 * cfg.fallSpeed) * (0.55 + f.z * 0.65);

          f.vx += (targetVx - f.vx) * 0.08;
          f.vy += (targetVy - f.vy) * 0.08;

          if (!f.isAvalanche) {
            const desiredBase = cfg.flakeSize * 0.48 * f.z;
            const desiredR = f.shape === 'bokeh' ? desiredBase * 1.6 : Math.max(1.4, desiredBase);
            f.radius += (desiredR - f.radius) * 0.08;
          }

          if (cfg.cursorWake && cfg.cursorMode === 'wake' && g.active) {
            const dx = f.x - g.x;
            const dy = f.y - g.y;
            const distSq = dx * dx + dy * dy;
            const wakeRadius = g.down ? 175 : 105;
            if (distSq < wakeRadius * wakeRadius && distSq > 4) {
              const dist = Math.sqrt(distSq);
              const force = (1 - dist / wakeRadius) * (g.down ? 420 : 185);
              f.vx += (dx / dist) * force * dt + g.vx * 0.28;
              f.vy += (dy / dist) * force * dt + g.vy * 0.28;
            }
          }

          f.x += f.vx * dt;
          f.y += f.vy * dt;
          f.angle += f.spin * dt;

          if (f.x < -20) f.x = width + 18;
          if (f.x > width + 20) f.x = -18;

          let collided = false;
          if (cfg.accumulate && cfg.snowEnabled && !meltingRef.current && f.vy > 0) {
            for (let wIdx = 0; wIdx < openWins.length; wIdx++) {
              const win = openWins[wIdx];
              if (f.x >= win.x + 4 && f.x <= win.x + win.width - 4) {
                let occluded = false;
                for (let higher = 0; higher < wIdx; higher++) {
                  const hw = openWins[higher];
                  if (f.x >= hw.x && f.x <= hw.x + hw.width && win.y >= hw.y && win.y <= hw.y + hw.height) {
                    occluded = true;
                    break;
                  }
                }
                if (!occluded) {
                  const surface = driftsRef.current.get(win.id);
                  if (surface) {
                    const bIdx = Math.floor((f.x - win.x) / BUCKET_PX);
                    if (bIdx >= 0 && bIdx < surface.buckets.length) {
                      const surfaceY = win.y - surface.buckets[bIdx];
                      if (f.y >= surfaceY && f.y <= win.y + 10) {
                        if (surface.buckets[bIdx] < 18) {
                          const add = Math.max(0.32, f.radius * 0.26);
                          surface.buckets[bIdx] += add;
                          if (bIdx > 0) surface.buckets[bIdx - 1] = Math.max(surface.buckets[bIdx - 1], surface.buckets[bIdx] * 0.72);
                          if (bIdx < surface.buckets.length - 1)
                            surface.buckets[bIdx + 1] = Math.max(surface.buckets[bIdx + 1], surface.buckets[bIdx] * 0.72);
                        }
                        collided = true;
                        break;
                      }
                    }
                  }
                }
              }
            }

            if (!collided && tbSurface) {
              const bIdx = Math.floor(f.x / BUCKET_PX);
              if (bIdx >= 0 && bIdx < tbSurface.buckets.length) {
                const surfaceY = tbTop - tbSurface.buckets[bIdx];
                if (f.y >= surfaceY && f.y <= tbTop + 12) {
                  if (tbSurface.buckets[bIdx] < 22) {
                    const add = Math.max(0.35, f.radius * 0.28);
                    tbSurface.buckets[bIdx] += add;
                    if (bIdx > 0) tbSurface.buckets[bIdx - 1] = Math.max(tbSurface.buckets[bIdx - 1], tbSurface.buckets[bIdx] * 0.74);
                    if (bIdx < tbSurface.buckets.length - 1)
                      tbSurface.buckets[bIdx + 1] = Math.max(tbSurface.buckets[bIdx + 1], tbSurface.buckets[bIdx] * 0.74);
                  }
                  collided = true;
                }
              }
            }
          }

          if (collided || f.y > height + 20) {
            if (f.isAvalanche || !cfg.snowEnabled) {
              flakes.splice(i, 1);
            } else {
              flakes[i] = spawnFlake(width, height, cfg, false);
            }
          }
        }

        if (cfg.accumulate) {
          driftsRef.current.forEach((surface) => {
            const b = surface.buckets;
            for (let i = 1; i < b.length - 1; i++) {
              const avg = (b[i - 1] + b[i] * 2 + b[i + 1]) * 0.25;
              b[i] += (avg - b[i]) * 0.07;
            }
          });
        }
      }

      ctx.clearRect(0, 0, width, height);
      const isAutumn = cfg.theme === 'autumn';

      if (cfg.accumulate) {
        if (driftCtx) {
          driftCtx.clearRect(0, 0, width, height);
          if (tbSurface) {
            drawSmoothDrift(driftCtx, 0, tbTop, tbSurface.buckets, isAutumn);
          }
          const backToFront = [...openWins].reverse();
          for (const win of backToFront) {
            // Erase any snowdrift behind this front-most window
            driftCtx.save();
            driftCtx.beginPath();
            if (win.isMaximized) {
              driftCtx.rect(win.x, win.y, win.width, win.height);
            } else {
              driftCtx.roundRect(win.x, win.y, win.width, win.height, 8);
            }
            driftCtx.clip();
            driftCtx.clearRect(win.x, win.y, win.width, win.height);
            driftCtx.restore();

            const surface = driftsRef.current.get(win.id);
            if (surface && win.y > 4) {
              drawSmoothDrift(driftCtx, win.x, win.y, surface.buckets, isAutumn);
            }
          }
          ctx.drawImage(driftCanvas, 0, 0, width, height);
        } else if (tbSurface) {
          drawSmoothDrift(ctx, 0, tbTop, tbSurface.buckets, isAutumn);
        }
      }

      if (cfg.showSnowman) {
        drawSnowman(snowmanX, tbTop, snowmanBounceRef.current.y, isAutumn);
      }

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        if (f.opacity <= 0.01) continue;
        if (isAutumn) {
          switch (f.shape) {
            case 'pixel': {
              const size = Math.max(2.5, Math.round(f.radius * 1.85));
              ctx.fillStyle = leafRgba(f.colorIndex, f.opacity);
              ctx.fillRect(Math.round(f.x), Math.round(f.y), size, size);
              break;
            }
            case 'crystal': {
              drawOakLeaf(f.x, f.y, f.radius, f.angle, f.opacity, f.colorIndex);
              break;
            }
            case 'star': {
              drawMapleLeaf(f.x, f.y, f.radius, f.angle, f.opacity, f.colorIndex);
              break;
            }
            case 'geometric': {
              drawGinkgoLeaf(f.x, f.y, f.radius, f.angle, f.opacity, f.colorIndex);
              break;
            }
            case 'bokeh': {
              const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
              grad.addColorStop(0, leafRgba(f.colorIndex, f.opacity));
              grad.addColorStop(0.55, leafRgba((f.colorIndex + 2) % AUTUMN_LEAF_RGB.length, f.opacity * 0.45));
              grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
              ctx.fill();
              break;
            }
            case 'circle':
            default: {
              drawBirchLeaf(f.x, f.y, f.radius, f.angle, f.opacity, f.colorIndex);
              break;
            }
          }
          continue;
        }

        switch (f.shape) {
          case 'pixel': {
            const size = Math.max(2, Math.round(f.radius * 1.65));
            ctx.fillStyle = `rgba(241, 248, 255, ${f.opacity})`;
            ctx.fillRect(Math.round(f.x), Math.round(f.y), size, size);
            break;
          }
          case 'crystal': {
            if (f.radius >= 2.1) {
              drawCrystalFlake(f.x, f.y, f.radius * 1.45, f.angle, f.opacity);
            } else {
              ctx.fillStyle = `rgba(245, 250, 255, ${f.opacity})`;
              ctx.beginPath();
              ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
              ctx.fill();
            }
            break;
          }
          case 'star': {
            if (f.radius >= 1.9) {
              drawStarFlake(f.x, f.y, f.radius, f.angle, f.opacity);
            } else {
              ctx.fillStyle = `rgba(245, 250, 255, ${f.opacity})`;
              ctx.beginPath();
              ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
              ctx.fill();
            }
            break;
          }
          case 'geometric': {
            if (f.radius >= 2.0) {
              drawGeometricFlake(f.x, f.y, f.radius, f.angle, f.opacity);
            } else {
              ctx.fillStyle = `rgba(245, 250, 255, ${f.opacity})`;
              ctx.beginPath();
              ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
              ctx.fill();
            }
            break;
          }
          case 'bokeh': {
            const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
            grad.addColorStop(0, `rgba(240, 249, 255, ${f.opacity})`);
            grad.addColorStop(0.55, `rgba(186, 230, 253, ${f.opacity * 0.48})`);
            grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
            ctx.fill();
            break;
          }
          case 'circle':
          default: {
            ctx.fillStyle = `rgba(245, 250, 255, ${f.opacity})`;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
            ctx.fill();
            break;
          }
        }
      }

      for (let i = 0; i < puffs.length; i++) {
        const pf = puffs[i];
        const alpha = Math.max(0, 1 - pf.life / pf.maxLife) * 0.85;
        if (isAutumn) {
          ctx.fillStyle = leafRgba(pf.colorIndex ?? (i % AUTUMN_LEAF_RGB.length), alpha);
          ctx.beginPath();
          ctx.ellipse(pf.x, pf.y, pf.radius * 1.25, pf.radius * 0.8, pf.life * 5 + i, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(248, 250, 252, ${alpha})`;
          ctx.beginPath();
          ctx.arc(pf.x, pf.y, pf.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (cfg.cursorMode === 'broom' && gustRef.current.active) {
        ctx.save();
        ctx.strokeStyle = isAutumn ? 'rgba(251, 146, 60, 0.78)' : 'rgba(125, 211, 252, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(gustRef.current.x, gustRef.current.y, 26, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (const penguin of penguinsRef.current) {
        drawCartoonPenguin(penguin);
      }

      if (fpsTimer >= 0.25) {
        currentFps = Math.round(frameCount / fpsTimer);
        frameCount = 0;
        fpsTimer = 0;
        if (telemetryCbRef.current) {
          let maxDepthPx = 0;
          driftsRef.current.forEach((s) => {
            for (let i = 0; i < s.buckets.length; i++) {
              if (s.buckets[i] > maxDepthPx) maxDepthPx = s.buckets[i];
            }
          });
          telemetryCbRef.current({
            activeFlakes: flakes.length,
            accumulatedMm: Number((maxDepthPx * 1.4).toFixed(1)),
            fps: currentFps,
          });
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      parentEl?.removeEventListener('pointermove', onPointerMove);
      parentEl?.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      parentEl?.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-30 h-full w-full"
      aria-hidden="true"
    />
  );
});
