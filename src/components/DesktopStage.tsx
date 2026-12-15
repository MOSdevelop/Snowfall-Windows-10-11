import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronUp,
  CloudSnow,
  Download,
  FileText,
  Leaf,
  Maximize2,
  Minimize2,
  Minus,
  Pause,
  Play,
  Search,
  Snowflake,
  Square,
  Volume2,
  VolumeX,
  Wifi,
  Wind,
  X,
} from 'lucide-react';
import {
  DesktopWindowState,
  PresetId,
  SnowConfig,
  SnowTelemetry,
  WallpaperOption,
} from '../types/snow';
import { SnowCanvas, SnowCanvasHandle } from './SnowCanvas';

interface DesktopStageProps {
  config: SnowConfig;
  setConfig: React.Dispatch<React.SetStateAction<SnowConfig>>;
  windows: DesktopWindowState[];
  setWindows: React.Dispatch<React.SetStateAction<DesktopWindowState[]>>;
  wallpaper: WallpaperOption;
  telemetry: SnowTelemetry;
  onTelemetry: (t: SnowTelemetry) => void;
  audioPlaying: boolean;
  audioVolume: number;
  onToggleAudio: () => void;
  onAudioVolumeChange: (v: number) => void;
  onApplyPreset: (preset: PresetId) => void;
  onOpenExport: () => void;
  onSweepPenguin: () => void;
  canvasRef: React.RefObject<SnowCanvasHandle | null>;
}

const TASKBAR_HEIGHT = 48;

function FrostAppIcon({
  className = 'h-7 w-7',
  isAutumn = false,
}: {
  className?: string;
  isAutumn?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-center rounded-[7px] border bg-[#111827] shadow-[0_2px_8px_rgba(0,0,0,0.45)] ${
        isAutumn ? 'border-amber-400/75' : 'border-sky-400/75'
      } ${className}`}
    >
      {isAutumn ? (
        <Leaf className="h-[58%] w-[58%] text-amber-300" strokeWidth={2.2} />
      ) : (
        <Snowflake className="h-[58%] w-[58%] text-sky-200" strokeWidth={2.2} />
      )}
    </div>
  );
}

function ShortcutBadge() {
  return (
    <span
      aria-hidden="true"
      className="absolute -bottom-0.5 -left-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-[2px] border border-zinc-400/70 bg-white text-[9px] font-bold leading-none text-sky-600 shadow-sm"
    >
      ↗
    </span>
  );
}

export function DesktopStage({
  config,
  setConfig,
  windows,
  setWindows,
  wallpaper,
  telemetry,
  onTelemetry,
  audioPlaying,
  audioVolume,
  onToggleAudio,
  onAudioVolumeChange,
  onApplyPreset,
  onOpenExport,
  onSweepPenguin,
  canvasRef,
}: DesktopStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [imgError, setImgError] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [trayMenuOpen, setTrayMenuOpen] = useState(false);
  const [blizzardActive, setBlizzardActive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [notesText, setNotesText] = useState(
    'FrostScreen Winter Scratchpad\n\n- Drag this window quickly to shake accumulated snow off the title bar.\n- Move your cursor across the screen to part falling snowflakes.\n- Click the snowflake icon in the Windows System Tray (bottom-right) just like in the real Windows app!'
  );

  // Reset image error when wallpaper source changes
  useEffect(() => {
    setImgError(false);
  }, [wallpaper.src]);

  // Update taskbar clock every 15s
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (!stageRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await stageRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial in restricted iframe contexts
    }
  };

  const focusWindow = (id: DesktopWindowState['id']) => {
    setWindows((prev) => {
      const maxZ = Math.max(10, ...prev.map((w) => w.zIndex));
      return prev.map((w) =>
        w.id === id ? { ...w, isOpen: true, isMinimized: false, zIndex: maxZ + 1 } : w
      );
    });
  };

  const toggleTaskbarWindow = (id: DesktopWindowState['id']) => {
    setWindows((prev) => {
      const target = prev.find((w) => w.id === id);
      if (!target) return prev;
      const maxZ = Math.max(10, ...prev.map((w) => w.zIndex));
      const isTopMost = target.isOpen && !target.isMinimized && target.zIndex === maxZ;

      return prev.map((w) => {
        if (w.id !== id) return w;
        if (!w.isOpen || w.isMinimized) {
          return { ...w, isOpen: true, isMinimized: false, zIndex: maxZ + 1 };
        }
        if (isTopMost) {
          return { ...w, isMinimized: true };
        }
        return { ...w, zIndex: maxZ + 1 };
      });
    });
  };

  const minimizeWindow = (id: DesktopWindowState['id']) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, isMinimized: true } : w)));
  };

  const toggleMaximizeWindow = (id: DesktopWindowState['id']) => {
    setWindows((prev) => {
      const maxZ = Math.max(10, ...prev.map((w) => w.zIndex));
      return prev.map((w) =>
        w.id === id ? { ...w, isMaximized: !w.isMaximized, zIndex: maxZ + 1 } : w
      );
    });
  };

  const closeWindow = (id: DesktopWindowState['id']) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, isOpen: false, isMinimized: false } : w))
    );
  };

  const startDrag = (id: DesktopWindowState['id'], e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const win = windows.find((w) => w.id === id);
    if (!win || win.isMaximized || !stageRef.current) return;

    focusWindow(id);
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = win.x;
    const origY = win.y;
    const stageRect = stageRef.current.getBoundingClientRect();

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const maxX = Math.max(0, stageRect.width - win.width);
      const maxY = Math.max(0, stageRect.height - TASKBAR_HEIGHT - 38);
      const nextX = Math.max(0, Math.min(maxX, origX + dx));
      const nextY = Math.max(0, Math.min(maxY, origY + dy));
      setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, x: nextX, y: nextY } : w)));
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateString = now.toLocaleDateString([], {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  });

  const isAutumn = config.theme === 'autumn';

  const shortcuts: {
    id: DesktopWindowState['id'];
    label: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'notes',
      label: 'Winter Notes.txt',
      icon: (
        <FileText
          className={`h-6 w-6 ${isAutumn ? 'text-amber-300' : 'text-sky-300'}`}
          strokeWidth={1.75}
        />
      ),
    },
    {
      id: 'weather',
      label: 'Weather Monitor',
      icon: (
        <CloudSnow
          className={`h-6 w-6 ${isAutumn ? 'text-orange-300' : 'text-cyan-300'}`}
          strokeWidth={1.75}
        />
      ),
    },
    {
      id: 'audio',
      label: 'Winter Chimes',
      icon: (
        <Volume2
          className={`h-6 w-6 ${isAutumn ? 'text-yellow-300' : 'text-indigo-300'}`}
          strokeWidth={1.75}
        />
      ),
    },
  ];

  return (
    <div
      ref={stageRef}
      onClick={() => {
        if (startOpen) setStartOpen(false);
        if (trayMenuOpen) setTrayMenuOpen(false);
      }}
      className={`relative h-full min-h-[540px] w-full overflow-hidden rounded-xl border shadow-[0_24px_80px_rgba(0,0,0,0.65)] select-none ${
        isAutumn ? 'border-amber-200/15 bg-[#120D09]' : 'border-white/10 bg-[#0B0D12]'
      }`}
    >
      {/* Wallpaper Backdrop with resilient gradient fallback */}
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: wallpaper.fallbackGradient }}
      >
        {!imgError && (
          <img
            src={wallpaper.src}
            alt={wallpaper.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
            draggable={false}
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-slate-950/12" />
      </div>

      {/* Top-right stage fullscreen button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          void toggleFullscreen();
        }}
        title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Windows 11 Desktop'}
        className="absolute top-3 right-3 z-40 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-950/65 px-2.5 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md transition-colors hover:bg-slate-900/85 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        <span className="whitespace-nowrap">{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
      </button>

      {/* Authentic Windows 11 Desktop Shortcuts Column */}
      <div className="relative z-10 flex w-28 flex-col gap-2.5 p-3.5">
        {/* Installed FrostScreen Desktop Shortcut */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setStartOpen(false);
            setTrayMenuOpen((v) => !v);
          }}
          title="FrostScreen.lnk — Click to open Tray Settings"
          className="group flex flex-col items-center gap-1 rounded-[4px] border border-transparent p-2 text-center transition-colors hover:border-white/20 hover:bg-white/12 focus-visible:border-sky-300/60 focus-visible:bg-white/15 focus-visible:outline-none"
        >
          <div className="relative flex h-11 w-11 items-center justify-center transition-transform duration-150 group-hover:scale-105">
            <FrostAppIcon className="h-10 w-10" isAutumn={isAutumn} />
            <ShortcutBadge />
          </div>
          <span className="line-clamp-2 text-[11px] font-medium leading-tight text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
            FrostScreen
          </span>
        </button>

        {shortcuts.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              focusWindow(item.id);
            }}
            className="group flex flex-col items-center gap-1 rounded-[4px] border border-transparent p-2 text-center transition-colors hover:border-white/20 hover:bg-white/12 focus-visible:border-sky-300/60 focus-visible:bg-white/15 focus-visible:outline-none"
          >
            <div className="relative flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-slate-900/70 shadow-sm backdrop-blur-md transition-transform duration-150 group-hover:scale-105">
              {item.icon}
              <ShortcutBadge />
            </div>
            <span className="line-clamp-2 text-[11px] font-medium leading-tight text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
              {item.label}
            </span>
          </button>
        ))}
      </div>

      {/* Draggable Simulated Windows 11 Windows */}
      {windows
        .filter((w) => w.isOpen && !w.isMinimized)
        .map((win) => {
          const style: React.CSSProperties = win.isMaximized
            ? {
                left: 0,
                top: 0,
                width: '100%',
                height: `calc(100% - ${TASKBAR_HEIGHT}px)`,
                zIndex: win.zIndex,
              }
            : {
                left: win.x,
                top: win.y,
                width: win.width,
                height: win.height,
                zIndex: win.zIndex,
              };

          return (
            <div
              key={win.id}
              style={style}
              onPointerDown={() => focusWindow(win.id)}
              onClick={(e) => e.stopPropagation()}
              className={`absolute flex flex-col overflow-hidden border text-zinc-100 shadow-[0_22px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl ${
                isAutumn
                  ? 'border-amber-200/18 bg-[#1B140E]/90'
                  : 'border-white/[0.14] bg-[#1A1E27]/90'
              } ${win.isMaximized ? 'rounded-none' : 'rounded-[8px]'}`}
            >
              {/* Windows 11 Title Bar */}
              <div
                onPointerDown={(e) => startDrag(win.id, e)}
                onDoubleClick={() => toggleMaximizeWindow(win.id)}
                className={`flex h-9 shrink-0 cursor-grab items-center justify-between border-b pl-3 active:cursor-grabbing ${
                  isAutumn
                    ? 'border-amber-200/10 bg-[#140E09]/75'
                    : 'border-white/[0.08] bg-[#13161E]/80'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0 pr-2">
                  {win.id === 'notes' && (
                    <FileText
                      className={`h-3.5 w-3.5 shrink-0 ${isAutumn ? 'text-amber-300' : 'text-sky-300'}`}
                    />
                  )}
                  {win.id === 'weather' && (
                    <CloudSnow
                      className={`h-3.5 w-3.5 shrink-0 ${isAutumn ? 'text-orange-300' : 'text-cyan-300'}`}
                    />
                  )}
                  {win.id === 'audio' && (
                    <Volume2
                      className={`h-3.5 w-3.5 shrink-0 ${isAutumn ? 'text-yellow-300' : 'text-indigo-300'}`}
                    />
                  )}
                  <span className="truncate text-xs font-medium text-slate-200">{win.title}</span>
                </div>
                <div className="flex h-full items-center shrink-0">
                  <button
                    type="button"
                    aria-label={`Minimize ${win.title}`}
                    onClick={() => minimizeWindow(win.id)}
                    className="flex h-full w-11 items-center justify-center text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Maximize ${win.title}`}
                    onClick={() => toggleMaximizeWindow(win.id)}
                    className="flex h-full w-11 items-center justify-center text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white"
                  >
                    <Square className="h-2.5 w-2.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Close ${win.title}`}
                    onClick={() => closeWindow(win.id)}
                    className="flex h-full w-11 items-center justify-center text-slate-300 transition-colors hover:bg-[#C42B1C] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Window Body */}
              <div className="flex-1 overflow-auto p-3.5 frost-scroll">
                {win.id === 'notes' && (
                  <textarea
                    value={notesText}
                    onChange={(e) => setNotesText(e.target.value)}
                    aria-label="Winter Notes editor"
                    className="h-full w-full resize-none bg-transparent font-sans text-xs leading-relaxed text-slate-200 outline-none placeholder:text-slate-500"
                    spellCheck={false}
                  />
                )}

                {win.id === 'weather' && (
                  <div className="flex h-full flex-col justify-between gap-3">
                    <div className="grid grid-cols-2 border border-white/[0.08] rounded-md bg-[#0B0D12]/45 divide-x divide-y divide-white/[0.08]">
                      <div className="p-2.5">
                        <div className="text-[11px] text-zinc-400">
                          {isAutumn ? 'Active Leaves' : 'Active Flakes'}
                        </div>
                        <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-white">
                          {telemetry.activeFlakes}
                        </div>
                      </div>
                      <div className="p-2.5">
                        <div className="text-[11px] text-zinc-400">
                          {isAutumn ? 'Leaf Pile' : 'Peak Drift'}
                        </div>
                        <div
                          className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${
                            isAutumn ? 'text-amber-300' : 'text-sky-300'
                          }`}
                        >
                          {telemetry.accumulatedMm.toFixed(1)} mm
                        </div>
                      </div>
                      <div className="p-2.5">
                        <div className="text-[11px] text-zinc-400">Wind Vector</div>
                        <div className="mt-0.5 font-mono text-sm font-medium tabular-nums text-zinc-100">
                          {config.windSpeed > 0 ? '+' : ''}
                          {config.windSpeed.toFixed(1)} m/s
                        </div>
                      </div>
                      <div className="p-2.5">
                        <div className="text-[11px] text-zinc-400">Render Rate</div>
                        <div className="mt-0.5 font-mono text-sm font-medium tabular-nums text-emerald-400">
                          {telemetry.fps} FPS
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => canvasRef.current?.burstBlizzard()}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-white/[0.07] px-3 py-1.5 text-xs font-medium text-zinc-100 border border-white/10 transition-colors hover:bg-white/12"
                      >
                        <Wind className={`h-3.5 w-3.5 ${isAutumn ? 'text-amber-300' : 'text-sky-300'}`} />
                        <span>Gust Burst</span>
                      </button>
                      <button
                        type="button"
                        onClick={onSweepPenguin}
                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isAutumn
                            ? 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                            : 'bg-zinc-100 text-zinc-950 hover:bg-white'
                        }`}
                      >
                        <Snowflake className="h-3.5 w-3.5" />
                        <span>Penguin Sweep</span>
                      </button>
                    </div>
                  </div>
                )}

                {win.id === 'audio' && (
                  <div className="flex h-full flex-col justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-slate-100">
                        Procedural Winter Soundscape
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        Synthesizes soft filtered snow wind synced to your wind slider alongside
                        gentle winter celesta chimes.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300">Ambience Volume</span>
                        <span className="font-mono tabular-nums text-sky-300">
                          {Math.round(audioVolume * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={audioVolume}
                        onChange={(e) => onAudioVolumeChange(Number(e.target.value))}
                        aria-label="Ambience volume"
                        className="frost-slider w-full"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={onToggleAudio}
                      className={`inline-flex w-full items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-medium transition-colors ${
                        audioPlaying
                          ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                          : 'bg-white/10 text-slate-100 hover:bg-white/15'
                      }`}
                    >
                      {audioPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          <span>Pause Ambience</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          <span>Play Winter Ambience</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

      {/* Snow Physics Overlay Canvas (Sits above windows & taskbar just like FrostScreen.exe) */}
      <SnowCanvas
        ref={canvasRef}
        config={config}
        windows={windows}
        taskbarHeight={TASKBAR_HEIGHT}
        onTelemetry={onTelemetry}
      />

      {/* Windows 11 Start Menu Popover */}
      {startOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ bottom: TASKBAR_HEIGHT + 10 }}
          className="absolute left-1/2 -translate-x-1/2 z-40 w-[340px] max-w-[calc(100%-24px)] rounded-xl border border-white/15 bg-[#1B1F29]/95 p-4 text-slate-100 shadow-[0_24px_70px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
        >
          <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-2.5">
              <FrostAppIcon className="h-7 w-7" isAutumn={isAutumn} />
              <div>
                <div className="font-display text-xs font-semibold text-white">Windows 11 · Pinned</div>
                <div className="font-mono text-[10px] text-slate-400">
                  {config.flakeCount} active {isAutumn ? 'leaves' : 'flakes'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setStartOpen(false);
                onOpenExport();
              }}
              className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[11px] font-medium text-sky-200 hover:bg-white/15"
            >
              <Download className="h-3 w-3" />
              <span>Install</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onApplyPreset('gentle');
                setStartOpen(false);
              }}
              className="rounded-lg border border-white/10 bg-white/[0.05] px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-white/10"
            >
              Gentle Flurry
            </button>
            <button
              type="button"
              onClick={() => {
                onApplyPreset('blizzard');
                setStartOpen(false);
              }}
              className="rounded-lg border border-white/10 bg-white/[0.05] px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-white/10"
            >
              Blizzard Storm
            </button>
            <button
              type="button"
              onClick={() => {
                onSweepPenguin();
                setStartOpen(false);
              }}
              className="rounded-lg border border-white/10 bg-white/[0.05] px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-white/10"
            >
              Penguin Broom
            </button>
            <button
              type="button"
              onClick={() => {
                setConfig((prev) => ({ ...prev, snowEnabled: !prev.snowEnabled }));
                setStartOpen(false);
              }}
              className="rounded-lg border border-white/10 bg-white/[0.05] px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-white/10"
            >
              {config.snowEnabled ? 'Turn Snow Off' : 'Turn Snow On'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setStartOpen(false);
              onOpenExport();
            }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Windows App (.zip)</span>
          </button>
        </div>
      )}

      {/* Authentic Windows System Tray Menu (Mirrors FrostScreen.exe NotifyIcon Menu) */}
      {trayMenuOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ bottom: TASKBAR_HEIGHT + 8 }}
          className="absolute right-3 z-40 w-64 rounded-lg border border-white/15 bg-[#1C2029]/96 py-1.5 text-xs text-zinc-100 shadow-[0_20px_50px_rgba(0,0,0,0.75)] backdrop-blur-2xl"
        >
          <div className="flex items-center justify-between border-b border-white/[0.08] px-3 py-2 mb-1">
            <div className="flex items-center gap-2">
              <FrostAppIcon className="h-5 w-5" isAutumn={isAutumn} />
              <span className="font-semibold text-white">FrostScreen Tray</span>
            </div>
            <span className={`font-mono text-[10px] ${isAutumn ? 'text-amber-300' : 'text-sky-300'}`}>
              {config.snowEnabled ? (config.paused ? 'Paused' : 'Running') : 'Off'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setConfig((prev) => ({
                ...prev,
                theme: prev.theme === 'autumn' ? 'winter' : 'autumn',
              }));
              setTrayMenuOpen(false);
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10"
          >
            <span>Autumn Leaves Mode</span>
            {isAutumn && <Check className="h-3.5 w-3.5 text-amber-300" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setConfig((prev) => ({
                ...prev,
                snowEnabled: !prev.snowEnabled,
                paused: false,
              }));
              setTrayMenuOpen(false);
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10"
          >
            <span>
              {config.snowEnabled
                ? isAutumn
                  ? 'Turn Leaves Off'
                  : 'Turn Snow Off'
                : isAutumn
                  ? 'Turn Leaves On'
                  : 'Turn Snow On'}
            </span>
            {config.snowEnabled && (
              <Check className={`h-3.5 w-3.5 ${isAutumn ? 'text-amber-300' : 'text-sky-300'}`} />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setConfig((prev) => ({ ...prev, paused: !prev.paused }));
              setTrayMenuOpen(false);
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10"
          >
            <span>
              {config.paused
                ? isAutumn
                  ? 'Resume Leaves'
                  : 'Resume Snow'
                : isAutumn
                  ? 'Pause Leaves'
                  : 'Pause Snow'}
            </span>
            {config.paused && (
              <Check className={`h-3.5 w-3.5 ${isAutumn ? 'text-amber-300' : 'text-sky-300'}`} />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !blizzardActive;
              setBlizzardActive(next);
              onApplyPreset(next ? 'blizzard' : 'gentle');
              setTrayMenuOpen(false);
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10"
          >
            <span>{isAutumn ? 'Wind Gust Mode' : 'Blizzard Mode'}</span>
            {blizzardActive && (
              <Check className={`h-3.5 w-3.5 ${isAutumn ? 'text-amber-300' : 'text-sky-300'}`} />
            )}
          </button>

          <div className="my-1 border-t border-white/[0.08]" />

          <button
            type="button"
            onClick={() => {
              onSweepPenguin();
              setTrayMenuOpen(false);
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10"
          >
            <span>{isAutumn ? 'Sweep Leaves with Penguin' : 'Sweep Snow with Penguin'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setConfig((prev) => ({ ...prev, penguinDuo: !prev.penguinDuo }));
              setTrayMenuOpen(false);
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10"
          >
            <span>Penguin Duo (Broom + Shovel)</span>
            {config.penguinDuo && (
              <Check className={`h-3.5 w-3.5 ${isAutumn ? 'text-amber-300' : 'text-sky-300'}`} />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setConfig((prev) => ({ ...prev, showSnowman: !prev.showSnowman }));
              setTrayMenuOpen(false);
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10"
          >
            <span>Taskbar Snowman</span>
            {config.showSnowman && (
              <Check className={`h-3.5 w-3.5 ${isAutumn ? 'text-amber-300' : 'text-sky-300'}`} />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setConfig((prev) => ({ ...prev, accumulate: !prev.accumulate }));
              setTrayMenuOpen(false);
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10"
          >
            <span>{isAutumn ? 'Leaves on Open Windows' : 'Snow on Open Windows'}</span>
            {config.accumulate && (
              <Check className={`h-3.5 w-3.5 ${isAutumn ? 'text-amber-300' : 'text-sky-300'}`} />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              canvasRef.current?.clearAllSnow();
              setTrayMenuOpen(false);
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-white/10"
          >
            <span>{isAutumn ? 'Clear Accumulated Leaves' : 'Clear Accumulated Snow'}</span>
          </button>

          <div className="my-1 border-t border-white/[0.08]" />

          <button
            type="button"
            onClick={() => {
              setTrayMenuOpen(false);
              onOpenExport();
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left font-medium text-sky-300 hover:bg-white/10"
          >
            <span>Download Windows App...</span>
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Authentic Windows 11 Taskbar */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ height: TASKBAR_HEIGHT }}
        className={`absolute inset-x-0 bottom-0 z-40 flex items-center justify-between border-t px-2.5 backdrop-blur-2xl ${
          isAutumn
            ? 'border-amber-200/15 bg-[#120D09]/88'
            : 'border-white/[0.1] bg-[#0F1218]/86'
        }`}
      >
        {/* Left: Windows 11 Weather / Widgets Chip */}
        <button
          type="button"
          onClick={() => focusWindow('weather')}
          title="Open Weather Monitor"
          className="hidden sm:flex items-center gap-2 rounded-md px-2 py-1 text-left transition-colors hover:bg-white/[0.08]"
        >
          <CloudSnow className={`h-4 w-4 ${isAutumn ? 'text-amber-300' : 'text-sky-300'}`} />
          <div className="leading-tight">
            <div className="text-[11px] font-medium text-zinc-100 font-mono tabular-nums">
              {isAutumn ? '9°C' : '-2°C'}
            </div>
            <div className="text-[9.5px] text-zinc-400 font-mono tabular-nums">
              {config.paused
                ? 'Paused'
                : `${telemetry.activeFlakes} ${isAutumn ? 'leaves' : 'flakes'}`}
            </div>
          </div>
        </button>

        {/* Center: Windows 11 Start, Search & Pinned Apps */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Open Windows 11 Start Menu"
            onClick={() => {
              setTrayMenuOpen(false);
              setStartOpen((v) => !v);
            }}
            className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
              startOpen ? 'bg-white/15' : 'hover:bg-white/10'
            }`}
          >
            <svg viewBox="0 0 16 16" className="h-[18px] w-[18px]" aria-hidden="true">
              <defs>
                <linearGradient id="win11Logo" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor={isAutumn ? '#FBBF24' : '#60CDFF'} />
                  <stop offset="100%" stopColor={isAutumn ? '#EA580C' : '#0078D4'} />
                </linearGradient>
              </defs>
              <rect x="1.5" y="1.5" width="5.9" height="5.9" rx="0.5" fill="url(#win11Logo)" />
              <rect x="8.6" y="1.5" width="5.9" height="5.9" rx="0.5" fill="url(#win11Logo)" />
              <rect x="1.5" y="8.6" width="5.9" height="5.9" rx="0.5" fill="url(#win11Logo)" />
              <rect x="8.6" y="8.6" width="5.9" height="5.9" rx="0.5" fill="url(#win11Logo)" />
            </svg>
          </button>

          <button
            type="button"
            onClick={() => {
              setTrayMenuOpen(false);
              setStartOpen((v) => !v);
            }}
            className="hidden md:flex h-7 items-center gap-2 rounded-full border border-white/10 bg-white/[0.08] px-3 text-[11px] text-zinc-300 transition-colors hover:bg-white/[0.12] mr-0.5"
          >
            <Search className="h-3 w-3 text-zinc-400" />
            <span>Search</span>
          </button>

          {/* Pinned FrostScreen App on Taskbar */}
          <button
            type="button"
            title="FrostScreen App"
            onClick={() => {
              setStartOpen(false);
              setTrayMenuOpen((v) => !v);
            }}
            className={`relative flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
              trayMenuOpen ? 'bg-white/15' : 'hover:bg-white/10'
            }`}
          >
            <FrostAppIcon className="h-6 w-6" isAutumn={isAutumn} />
            <span
              className={`absolute bottom-0.5 h-[3px] rounded-full transition-all ${
                config.snowEnabled
                  ? isAutumn
                    ? 'w-3.5 bg-amber-400'
                    : 'w-3.5 bg-sky-400'
                  : 'w-1.5 bg-zinc-400'
              }`}
            />
          </button>

          {shortcuts.map((item) => {
            const winState = windows.find((w) => w.id === item.id);
            const isOpen = winState?.isOpen ?? false;
            const isActive = isOpen && !winState?.isMinimized;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => toggleTaskbarWindow(item.id)}
                className={`relative flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
                  isActive ? 'bg-white/[0.12]' : 'hover:bg-white/10'
                }`}
              >
                <span className="scale-[0.76]">{item.icon}</span>
                {isOpen && (
                  <span
                    className={`absolute bottom-0.5 h-[3px] rounded-full transition-all ${
                      isActive
                        ? isAutumn
                          ? 'w-3.5 bg-amber-400'
                          : 'w-3.5 bg-sky-400'
                        : 'w-1.5 bg-slate-400'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Right: Authentic Windows 11 System Tray */}
        <div className="flex items-center gap-0.5 shrink-0">
          {/* Show Hidden Icons Chevron */}
          <button
            type="button"
            title="Show hidden icons (FrostScreen)"
            onClick={() => {
              setStartOpen(false);
              setTrayMenuOpen((v) => !v);
            }}
            className="flex h-8 w-6 items-center justify-center rounded text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>

          {/* FrostScreen Snowflake System Tray Icon (Click / Right-click just like Windows!) */}
          <button
            type="button"
            title="FrostScreen Desktop Snow — Click for Tray Menu"
            onClick={() => {
              setStartOpen(false);
              setTrayMenuOpen((v) => !v);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setStartOpen(false);
              setTrayMenuOpen(true);
            }}
            className={`relative flex h-8 w-8 items-center justify-center rounded transition-colors ${
              trayMenuOpen ? 'bg-white/15' : 'hover:bg-white/10'
            }`}
          >
            {isAutumn ? (
              <Leaf
                className={`h-4 w-4 ${config.snowEnabled ? 'text-amber-300' : 'text-zinc-500'}`}
              />
            ) : (
              <Snowflake
                className={`h-4 w-4 ${config.snowEnabled ? 'text-sky-300' : 'text-zinc-500'}`}
              />
            )}
            {config.snowEnabled && !config.paused && (
              <span className="absolute right-1 bottom-1 h-1.5 w-1.5 rounded-full bg-emerald-400" />
            )}
          </button>

          {/* Quick Penguin Sweep */}
          <button
            type="button"
            title="Sweep snow with cartoon penguin"
            onClick={onSweepPenguin}
            className="flex h-8 items-center gap-1 rounded px-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
          >
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
              <ellipse cx="8" cy="10" rx="4.5" ry="5" fill="#1E293B" />
              <ellipse cx="8" cy="10.8" rx="2.7" ry="3.4" fill="#F8FAFC" />
              <circle cx="8" cy="4.8" r="3.2" fill="#1E293B" />
              <polygon points="7.2,5.4 8.8,5.4 8,6.6" fill="#F97316" />
            </svg>
          </button>

          {/* Quick Settings: Wi-Fi + Volume */}
          <div className="hidden sm:flex items-center rounded px-1 hover:bg-white/10">
            <span className="flex h-8 w-6 items-center justify-center text-slate-300">
              <Wifi className="h-3.5 w-3.5" />
            </span>
            <button
              type="button"
              title={audioPlaying ? 'Mute Winter Ambience' : 'Play Winter Ambience'}
              onClick={onToggleAudio}
              className="flex h-8 w-6 items-center justify-center text-slate-300 transition-colors hover:text-white"
            >
              {audioPlaying ? (
                <Volume2 className="h-3.5 w-3.5 text-sky-300" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {/* Windows 11 Time & Date Stack */}
          <div className="flex flex-col items-end rounded px-2 py-0.5 text-right leading-tight hover:bg-white/10">
            <span className="font-mono text-[11px] font-medium tabular-nums text-slate-100">
              {timeString}
            </span>
            <span className="font-mono text-[10px] tabular-nums text-slate-400">{dateString}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
