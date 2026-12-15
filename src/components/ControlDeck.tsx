import { useRef, useState } from 'react';
import {
  Brush,
  Clock,
  Flame,
  Leaf,
  Pause,
  Play,
  RefreshCw,
  Share2,
  Shuffle,
  Snowflake,
  Trash2,
  Upload,
  Wind,
} from 'lucide-react';
import {
  AppTheme,
  FlakeShape,
  PenguinTimerMinutes,
  PresetId,
  SnowConfig,
  WallpaperOption,
} from '../types/snow';

interface ControlDeckProps {
  config: SnowConfig;
  setConfig: React.Dispatch<React.SetStateAction<SnowConfig>>;
  onThemeChange: (theme: AppTheme) => void;
  activePreset: PresetId | null;
  onApplyPreset: (preset: PresetId) => void;
  wallpapers: WallpaperOption[];
  selectedWallpaperId: string;
  onSelectWallpaper: (id: string) => void;
  onUploadWallpaper: (dataUrl: string, fileName: string) => void;
  onShakeSnow: () => void;
  onMeltAll: () => void;
  onClearAllSnow: () => void;
  onShuffleShapes: () => void;
  onPenguinSweep: () => void;
  onOpenShare: () => void;
  onResetDefaults: () => void;
  nextSweepSeconds: number | null;
}

type InspectorTab = 'atmosphere' | 'sweeper';

const PRESET_OPTIONS: { id: PresetId; label: string }[] = [
  { id: 'gentle', label: 'Gentle Flurry' },
  { id: 'alpine', label: 'Alpine Night' },
  { id: 'blizzard', label: 'Blizzard' },
  { id: 'crystal', label: 'Crystal Frost' },
];

const FLAKE_SHAPES: { id: FlakeShape; label: string; autumnLabel: string }[] = [
  { id: 'circle', label: 'Circle', autumnLabel: 'Birch' },
  { id: 'star', label: 'Star', autumnLabel: 'Maple' },
  { id: 'geometric', label: 'Geometric', autumnLabel: 'Ginkgo' },
  { id: 'crystal', label: 'Crystal', autumnLabel: 'Oak' },
  { id: 'pixel', label: 'Pixel', autumnLabel: 'Pixel' },
  { id: 'bokeh', label: 'Bokeh', autumnLabel: 'Bokeh' },
];

function sliderFillStyle(
  value: number,
  min: number,
  max: number,
  isAutumn: boolean
): React.CSSProperties {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  const fill = isAutumn ? 'rgba(251, 146, 60, 0.78)' : 'rgba(125, 211, 252, 0.72)';
  return {
    background: `linear-gradient(to right, ${fill} 0%, ${fill} ${pct}%, rgba(255, 255, 255, 0.1) ${pct}%, rgba(255, 255, 255, 0.1) 100%)`,
  };
}

function ShapeGlyph({ shape }: { shape: FlakeShape }) {
  switch (shape) {
    case 'circle':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
          <circle cx="8" cy="8" r="4.5" fill="currentColor" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
          <polygon
            points="8,1.2 9.6,5.2 13.9,4.6 11.2,8 13.9,11.4 9.6,10.8 8,14.8 6.4,10.8 2.1,11.4 4.8,8 2.1,4.6 6.4,5.2"
            fill="currentColor"
          />
        </svg>
      );
    case 'geometric':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
          <polygon
            points="8,1.5 13.6,4.75 13.6,11.25 8,14.5 2.4,11.25 2.4,4.75"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <polygon points="8,4.3 11.2,9.9 4.8,9.9" fill="currentColor" opacity="0.85" />
        </svg>
      );
    case 'crystal':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
          <g stroke="currentColor" strokeWidth="1.35" strokeLinecap="round">
            <line x1="8" y1="1.5" x2="8" y2="14.5" />
            <line x1="2.4" y1="4.75" x2="13.6" y2="11.25" />
            <line x1="13.6" y1="4.75" x2="2.4" y2="11.25" />
          </g>
        </svg>
      );
    case 'pixel':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
          <rect x="4" y="4" width="8" height="8" fill="currentColor" />
        </svg>
      );
    case 'bokeh':
      return (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
          <circle cx="8" cy="8" r="5.5" fill="currentColor" opacity="0.35" />
          <circle cx="8" cy="8" r="2.7" fill="currentColor" opacity="0.8" />
        </svg>
      );
  }
}

export function ControlDeck({
  config,
  setConfig,
  onThemeChange,
  activePreset,
  onApplyPreset,
  wallpapers,
  selectedWallpaperId,
  onSelectWallpaper,
  onUploadWallpaper,
  onShakeSnow,
  onMeltAll,
  onClearAllSnow,
  onShuffleShapes,
  onPenguinSweep,
  onOpenShare,
  onResetDefaults,
  nextSweepSeconds,
}: ControlDeckProps) {
  const [tab, setTab] = useState<InspectorTab>('atmosphere');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isAutumn = config.theme === 'autumn';
  const activeOptionCls = isAutumn
    ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
    : 'border-sky-300/40 bg-sky-400/12 text-sky-200';
  const activeToggleCls = isAutumn
    ? 'border-amber-400/45 bg-amber-500/18 text-amber-200'
    : 'border-sky-300/45 bg-sky-400/15 text-sky-200';
  const checkboxCls = isAutumn
    ? 'h-4 w-4 rounded border-white/20 bg-[#110C08] accent-amber-400'
    : 'h-4 w-4 rounded border-white/20 bg-[#0B0D12] accent-sky-400';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUploadWallpaper(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleShapeClick = (shapeId: FlakeShape) => {
    if (!config.mixedShapes) {
      setConfig((prev) => ({
        ...prev,
        flakeShape: shapeId,
        enabledShapes: prev.enabledShapes.includes(shapeId)
          ? prev.enabledShapes
          : [...prev.enabledShapes, shapeId],
      }));
      return;
    }

    setConfig((prev) => {
      const exists = prev.enabledShapes.includes(shapeId);
      if (exists && prev.enabledShapes.length <= 1) {
        return prev;
      }
      const nextEnabled = exists
        ? prev.enabledShapes.filter((s) => s !== shapeId)
        : [...prev.enabledShapes, shapeId];
      return {
        ...prev,
        flakeShape: nextEnabled[0],
        enabledShapes: nextEnabled,
      };
    });
  };

  const toggleMixedMode = () => {
    setConfig((prev) => {
      const nextMixed = !prev.mixedShapes;
      const nextEnabled =
        nextMixed && prev.enabledShapes.length < 2
          ? Array.from(new Set<FlakeShape>([prev.flakeShape, 'star', 'geometric', 'circle']))
          : prev.enabledShapes;
      return {
        ...prev,
        mixedShapes: nextMixed,
        enabledShapes: nextEnabled,
      };
    });
  };

  return (
    <aside
      className={`flex h-full flex-col overflow-hidden rounded-xl border text-zinc-100 shadow-[0_20px_50px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.04)] transition-colors duration-200 ${
        isAutumn
          ? 'border-amber-200/12 bg-[#1A140F]'
          : 'border-white/10 bg-[#11141B]'
      }`}
    >
      {/* Pinned Top Master Control */}
      <div
        className={`flex items-center justify-between gap-3 border-b px-5 py-4 ${
          isAutumn ? 'border-amber-200/10' : 'border-white/[0.08]'
        }`}
      >
        <div>
          <h2 className="font-display text-sm font-semibold tracking-tight text-white">
            {isAutumn ? 'Autumn Foliage Studio' : 'Snowfall Studio'}
          </h2>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            {config.snowEnabled
              ? config.paused
                ? 'Simulation paused'
                : isAutumn
                  ? 'Active falling leaves overlay'
                  : 'Active desktop overlay'
              : isAutumn
                ? 'Falling leaves turned off'
                : 'Snowfall turned off'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setConfig((prev) => ({ ...prev, paused: !prev.paused }))}
            title={config.paused ? 'Resume' : 'Pause'}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.09] hover:text-white whitespace-nowrap"
          >
            {config.paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            <span>{config.paused ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={config.snowEnabled}
            aria-label={isAutumn ? 'Toggle falling leaves on or off' : 'Toggle snowfall on or off'}
            onClick={() =>
              setConfig((prev) => ({
                ...prev,
                snowEnabled: !prev.snowEnabled,
                paused: false,
              }))
            }
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
              config.snowEnabled
                ? isAutumn
                  ? 'border-amber-300/50 bg-amber-500/90 focus-visible:outline-2 focus-visible:outline-amber-300'
                  : 'border-sky-300/50 bg-sky-400/90 focus-visible:outline-2 focus-visible:outline-sky-300'
                : 'border-white/10 bg-zinc-800 focus-visible:outline-2 focus-visible:outline-zinc-400'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-150 ${
                config.snowEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Theme Selector + Segmented Inspector Navigation */}
      <div
        className={`border-b px-5 py-3 space-y-2.5 ${
          isAutumn ? 'border-amber-200/10' : 'border-white/[0.08]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-zinc-400">Theme</span>
          <div
            className={`grid grid-cols-2 gap-1 rounded-lg border p-0.5 ${
              isAutumn ? 'border-amber-200/10 bg-[#110C08]' : 'border-white/[0.06] bg-[#0B0D12]'
            }`}
          >
            <button
              type="button"
              onClick={() => onThemeChange('winter')}
              aria-pressed={!isAutumn}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                !isAutumn
                  ? 'bg-[#1B202C] text-sky-200 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Snowflake className="h-3 w-3" />
              <span>Winter / Ice</span>
            </button>
            <button
              type="button"
              onClick={() => onThemeChange('autumn')}
              aria-pressed={isAutumn}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                isAutumn
                  ? 'bg-[#312217] text-amber-200 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Leaf className="h-3 w-3" />
              <span>Autumn Leaves</span>
            </button>
          </div>
        </div>

        <div
          className={`grid grid-cols-2 gap-1 rounded-lg p-1 border ${
            isAutumn ? 'border-amber-200/10 bg-[#110C08]' : 'border-white/[0.06] bg-[#0B0D12]'
          }`}
        >
          <button
            type="button"
            onClick={() => setTab('atmosphere')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'atmosphere'
                ? isAutumn
                  ? 'bg-[#2C2017] text-white shadow-sm'
                  : 'bg-[#1B202C] text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Atmosphere & Shapes
          </button>
          <button
            type="button"
            onClick={() => setTab('sweeper')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'sweeper'
                ? isAutumn
                  ? 'bg-[#2C2017] text-white shadow-sm'
                  : 'bg-[#1B202C] text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Sweeper & Scene
          </button>
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 frost-scroll">
        {tab === 'atmosphere' ? (
          <>
            {/* Presets */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-medium text-zinc-400">Presets</h3>
                <button
                  type="button"
                  onClick={onResetDefaults}
                  title="Reset all controls to default Winter studio"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white transition-colors"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {PRESET_OPTIONS.map((preset) => {
                  const isActive = activePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onApplyPreset(preset.id)}
                      className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? activeOptionCls
                          : 'border-white/[0.07] bg-white/[0.02] text-zinc-300 hover:border-white/15 hover:bg-white/[0.05] hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Particle Shapes & Randomizer */}
            <div className="border-t border-white/[0.07] pt-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-medium text-zinc-400">
                  {isAutumn ? 'Leaf Shapes' : 'Snowflake Shapes'}
                </h3>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={toggleMixedMode}
                    aria-pressed={config.mixedShapes}
                    className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      config.mixedShapes
                        ? activeToggleCls
                        : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:text-white'
                    }`}
                  >
                    {config.mixedShapes ? 'Mixed: On' : 'Mixed: Off'}
                  </button>
                  <button
                    type="button"
                    onClick={onShuffleShapes}
                    title="Randomize mixed shapes on screen"
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] hover:text-white whitespace-nowrap"
                  >
                    <Shuffle className="h-3 w-3" />
                    <span>Shuffle</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {FLAKE_SHAPES.map((item) => {
                  const active = config.mixedShapes
                    ? config.enabledShapes.includes(item.id)
                    : config.flakeShape === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleShapeClick(item.id)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? activeOptionCls
                          : 'border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                      }`}
                    >
                      <ShapeGlyph shape={item.id} />
                      <span>{isAutumn ? item.autumnLabel : item.label}</span>
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] text-zinc-500">
                {config.mixedShapes
                  ? `Randomizing from ${config.enabledShapes.length} ${isAutumn ? 'leaf' : 'flake'} shapes · click to toggle`
                  : `Single shape (${
                      isAutumn
                        ? FLAKE_SHAPES.find((s) => s.id === config.flakeShape)?.autumnLabel ?? config.flakeShape
                        : config.flakeShape
                    }) · enable Mixed to combine`}
              </p>
            </div>

            {/* Precision Physics Sliders */}
            <div className="border-t border-white/[0.07] pt-4 space-y-3.5">
              <h3 className="text-xs font-medium text-zinc-400">Physics Parameters</h3>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="flake-count" className="text-zinc-300">
                    {isAutumn ? 'Leaf Density' : 'Flake Density'}
                  </label>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-200">
                    {config.flakeCount} {isAutumn ? 'leaves' : 'flakes'}
                  </span>
                </div>
                <input
                  id="flake-count"
                  type="range"
                  min={50}
                  max={800}
                  step={10}
                  value={config.flakeCount}
                  style={sliderFillStyle(config.flakeCount, 50, 800, isAutumn)}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, flakeCount: Number(e.target.value) }))
                  }
                  className="frost-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="fall-speed" className="text-zinc-300">
                    Fall Speed
                  </label>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-200">
                    {config.fallSpeed.toFixed(1)}x
                  </span>
                </div>
                <input
                  id="fall-speed"
                  type="range"
                  min={0.4}
                  max={4.0}
                  step={0.1}
                  value={config.fallSpeed}
                  style={sliderFillStyle(config.fallSpeed, 0.4, 4.0, isAutumn)}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, fallSpeed: Number(e.target.value) }))
                  }
                  className="frost-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="wind-speed" className="text-zinc-300">
                    Crosswind
                  </label>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-200">
                    {config.windSpeed > 0 ? '+' : ''}
                    {config.windSpeed.toFixed(1)} m/s
                  </span>
                </div>
                <input
                  id="wind-speed"
                  type="range"
                  min={-10}
                  max={10}
                  step={0.5}
                  value={config.windSpeed}
                  style={sliderFillStyle(config.windSpeed, -10, 10, isAutumn)}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, windSpeed: Number(e.target.value) }))
                  }
                  className="frost-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="turbulence" className="text-zinc-300">
                    Turbulence
                  </label>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-200">
                    {config.turbulence}%
                  </span>
                </div>
                <input
                  id="turbulence"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={config.turbulence}
                  style={sliderFillStyle(config.turbulence, 0, 100, isAutumn)}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, turbulence: Number(e.target.value) }))
                  }
                  className="frost-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="flake-size" className="text-zinc-300">
                    {isAutumn ? 'Leaf Size' : 'Flake Diameter'}
                  </label>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-200">
                    {config.flakeSize} px
                  </span>
                </div>
                <input
                  id="flake-size"
                  type="range"
                  min={3}
                  max={14}
                  step={1}
                  value={config.flakeSize}
                  style={sliderFillStyle(config.flakeSize, 3, 14, isAutumn)}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, flakeSize: Number(e.target.value) }))
                  }
                  className="frost-slider w-full"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between pt-1 text-xs text-zinc-300">
                <span>Accumulate on Windows & Taskbar</span>
                <input
                  type="checkbox"
                  checked={config.accumulate}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, accumulate: e.target.checked }))
                  }
                  className={checkboxCls}
                />
              </label>
            </div>
          </>
        ) : (
          <>
            {/* Penguin Auto-Sweep Timer */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-zinc-300">
                  <Clock className={`h-3.5 w-3.5 ${isAutumn ? 'text-amber-300' : 'text-sky-300'}`} />
                  <span>Penguin Auto-Sweep Timer</span>
                </span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isAutumn ? 'text-amber-300' : 'text-sky-300'
                  }`}
                >
                  {config.penguinTimerMinutes === 0
                    ? 'Manual'
                    : nextSweepSeconds !== null
                      ? `Next ${Math.floor(nextSweepSeconds / 60)
                          .toString()
                          .padStart(2, '0')}:${(nextSweepSeconds % 60).toString().padStart(2, '0')}`
                      : `${config.penguinTimerMinutes}m`}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { val: 0, label: 'Manual' },
                    { val: 10, label: '10 min' },
                    { val: 15, label: '15 min' },
                    { val: 20, label: '20 min' },
                    { val: 30, label: '30 min' },
                    { val: 60, label: '1 hour' },
                  ] as { val: PenguinTimerMinutes; label: string }[]
                ).map((opt) => {
                  const active = config.penguinTimerMinutes === opt.val;
                  return (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({ ...prev, penguinTimerMinutes: opt.val }))
                      }
                      className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? activeOptionCls
                          : 'border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2 pt-2">
                <label className="flex cursor-pointer items-center justify-between text-xs text-zinc-300">
                  <span>Penguin Duo (Broom + Shovel)</span>
                  <input
                    type="checkbox"
                    checked={config.penguinDuo}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, penguinDuo: e.target.checked }))
                    }
                    className={checkboxCls}
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between text-xs text-zinc-300">
                  <span>Taskbar Snowman</span>
                  <input
                    type="checkbox"
                    checked={config.showSnowman}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, showSnowman: e.target.checked }))
                    }
                    className={checkboxCls}
                  />
                </label>

                <p className="text-[11px] text-zinc-500">
                  Click any penguin or the snowman on screen to make them jump.
                </p>
              </div>
            </div>

            {/* Cursor Tool & Surface Actions */}
            <div className="border-t border-white/[0.07] pt-4 space-y-3">
              <h3 className="text-xs font-medium text-zinc-400">Interactive Cleanup</h3>
              <div
                className={`grid grid-cols-2 gap-1.5 rounded-lg p-1 border ${
                  isAutumn ? 'border-amber-200/10 bg-[#110C08]' : 'border-white/[0.06] bg-[#0B0D12]'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({ ...prev, cursorMode: 'wake', cursorWake: true }))
                  }
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    config.cursorMode === 'wake'
                      ? isAutumn
                        ? 'bg-[#2C2017] text-white shadow-sm'
                        : 'bg-[#1B202C] text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Wind className="h-3.5 w-3.5" />
                  <span>Wind Cursor</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, cursorMode: 'broom' }))}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    config.cursorMode === 'broom'
                      ? isAutumn
                        ? 'bg-[#2C2017] text-white shadow-sm'
                        : 'bg-[#1B202C] text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Brush className="h-3.5 w-3.5" />
                  <span>Broom Cursor</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onShakeSnow}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] hover:text-white whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Shake Ledges</span>
                </button>
                <button
                  type="button"
                  onClick={onMeltAll}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] hover:text-white whitespace-nowrap"
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>{isAutumn ? 'Clear Piles' : 'Melt Drifts'}</span>
                </button>
              </div>
            </div>

            {/* Desktop Backdrop */}
            <div className="border-t border-white/[0.07] pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-medium text-zinc-400">Desktop Backdrop</h3>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`inline-flex items-center gap-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    isAutumn
                      ? 'text-amber-300 hover:text-amber-200'
                      : 'text-sky-300 hover:text-sky-200'
                  }`}
                >
                  <Upload className="h-3 w-3" />
                  <span>Upload Screenshot</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                {wallpapers.map((wp) => {
                  const selected = wp.id === selectedWallpaperId;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => onSelectWallpaper(wp.id)}
                      title={wp.name}
                      className={`group relative aspect-video overflow-hidden rounded-lg border transition-all ${
                        selected
                          ? isAutumn
                            ? 'border-amber-300 ring-2 ring-amber-300/25'
                            : 'border-sky-300 ring-2 ring-sky-300/25'
                          : 'border-white/10 hover:border-white/30'
                      }`}
                      style={{ backgroundImage: wp.fallbackGradient }}
                    >
                      <img
                        src={wp.src}
                        alt={wp.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Pinned Bottom Quick Action Footer */}
      <div
        className={`border-t px-5 py-3.5 ${
          isAutumn ? 'border-amber-200/10 bg-[#140F0B]' : 'border-white/[0.08] bg-[#0D1016]'
        }`}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPenguinSweep}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              isAutumn
                ? 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                : 'bg-zinc-100 text-zinc-950 hover:bg-white'
            }`}
          >
            <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" aria-hidden="true">
              <ellipse cx="10" cy="12" rx="5.5" ry="6" fill="#0F172A" />
              <ellipse cx="10" cy="13" rx="3.4" ry="4.2" fill="#F8FAFC" />
              <circle cx="10" cy="6" r="4" fill="#0F172A" />
              <circle cx="8.7" cy="5.6" r="0.8" fill="#FFFFFF" />
              <circle cx="11.3" cy="5.6" r="0.8" fill="#FFFFFF" />
              <polygon points="9,6.8 11,6.8 10,8.2" fill="#F97316" />
            </svg>
            <span>Send Penguin</span>
          </button>

          <button
            type="button"
            onClick={onClearAllSnow}
            title="Clear all accumulated particles"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.09] hover:text-white whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>

          <button
            type="button"
            onClick={onOpenShare}
            title="Download & Share Windows App"
            aria-label="Download & Share Windows App"
            className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] p-2 text-zinc-200 transition-colors hover:bg-white/[0.09] hover:text-white shrink-0"
          >
            <Share2 className="h-3.5 w-3.5 text-sky-300" />
          </button>
        </div>
      </div>
    </aside>
  );
}
