import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  FileArchive,
  GitBranch,
  Leaf,
  Link2,
  MessageSquareText,
  Monitor,
  RefreshCw,
  Share2,
  Shuffle,
  Snowflake,
  X,
} from 'lucide-react';
import { AppUpdater } from './AppUpdater';
import {
  AppTheme,
  ExportFormat,
  FlakeShape,
  PenguinTimerMinutes,
  PresetId,
  SnowConfig,
} from './types/snow';
import {
  buildShareMessage,
  buildShareUrl,
  decodeSnowConfig,
  downloadDirectBat,
  downloadWindowsZip,
  encodeSnowConfig,
} from './utils/shareUtils';
import {
  generateCSharpBuildBatch,
  generatePowerShellScript,
  generateWindowsBatchApp,
} from './utils/windowsGenerator';

const STORAGE_KEY = 'snowfall_config_v3';

const PRESETS: Record<PresetId, Partial<SnowConfig>> = {
  gentle: {
    snowEnabled: true,
    flakeCount: 220,
    fallSpeed: 1.0,
    windSpeed: 1.5,
    turbulence: 35,
    flakeSize: 6,
    flakeShape: 'circle',
    mixedShapes: false,
    accumulate: true,
    paused: false,
  },
  alpine: {
    snowEnabled: true,
    flakeCount: 340,
    fallSpeed: 1.3,
    windSpeed: -2.0,
    turbulence: 45,
    flakeSize: 7,
    flakeShape: 'circle',
    mixedShapes: true,
    enabledShapes: ['circle', 'star', 'crystal'],
    accumulate: true,
    paused: false,
  },
  blizzard: {
    snowEnabled: true,
    flakeCount: 680,
    fallSpeed: 2.9,
    windSpeed: 7.5,
    turbulence: 85,
    flakeSize: 6,
    flakeShape: 'circle',
    mixedShapes: false,
    accumulate: true,
    paused: false,
  },
  crystal: {
    snowEnabled: true,
    flakeCount: 190,
    fallSpeed: 0.9,
    windSpeed: 0.5,
    turbulence: 25,
    flakeSize: 10,
    flakeShape: 'crystal',
    mixedShapes: true,
    enabledShapes: ['crystal', 'star', 'geometric'],
    accumulate: true,
    paused: false,
  },
};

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

const WIN_FORMAT_TABS: { id: ExportFormat; label: string; filename: string; summary: string }[] = [
  {
    id: 'bat',
    label: 'Direct Open (.bat)',
    filename: 'Snowfall.bat',
    summary:
      'Opens Snowfall immediately with snow, live Settings, and automatic GitHub updates — no installation wizard required.',
  },
  {
    id: 'exe-builder',
    label: 'Portable .exe',
    filename: 'Build-Snowfall-Exe.bat',
    summary:
      'Compiles a standalone portable Snowfall.exe in the current folder and launches it immediately.',
  },
  {
    id: 'ps1',
    label: 'PowerShell (.ps1)',
    filename: 'Snowfall.ps1',
    summary: 'Clean PowerShell + WPF source script for inspection or Windows Terminal.',
  },
];

const DEFAULT_SNOW_CONFIG: SnowConfig = {
  theme: 'winter',
  snowEnabled: true,
  flakeCount: 680,
  fallSpeed: 2.9,
  windSpeed: 7.5,
  turbulence: 85,
  flakeSize: 6,
  flakeShape: 'circle',
  mixedShapes: false,
  enabledShapes: ['circle', 'star', 'geometric', 'crystal'],
  accumulate: true,
  cursorWake: true,
  cursorMode: 'wake',
  penguinTimerMinutes: 0,
  penguinDuo: true,
  showSnowman: true,
  paused: false,
  githubRepo: 'MOSdevelop/Snowfall',
  autoUpdate: true,
};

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

export default function App() {
  const [config, setConfig] = useState<SnowConfig>(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('s');
    if (token) {
      return decodeSnowConfig(token, DEFAULT_SNOW_CONFIG);
    }
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return decodeSnowConfig(saved, DEFAULT_SNOW_CONFIG);
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_SNOW_CONFIG;
  });

  const [activePreset, setActivePreset] = useState<PresetId | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('s') ? null : 'blizzard';
  });
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [copiedShareMode, setCopiedShareMode] = useState<'dl' | 'msg' | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [winFormat, setWinFormat] = useState<ExportFormat>('bat');
  const [showSource, setShowSource] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);

  const isAutumn = config.theme === 'autumn';
  const activeOptionCls = isAutumn
    ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
    : 'border-sky-300/40 bg-sky-400/12 text-sky-200';
  const checkboxCls = isAutumn
    ? 'h-4 w-4 rounded border-white/20 bg-[#110C08] accent-amber-400'
    : 'h-4 w-4 rounded border-white/20 bg-[#0B0D12] accent-sky-400';

  const shareAutoUrl = useMemo(() => buildShareUrl(config, true), [config]);
  const activeWinMeta = WIN_FORMAT_TABS.find((t) => t.id === winFormat) ?? WIN_FORMAT_TABS[0];

  const generatedCode = useMemo(() => {
    if (!showSource) return '';
    if (winFormat === 'bat') return generateWindowsBatchApp(config);
    if (winFormat === 'exe-builder') return generateCSharpBuildBatch(config);
    return generatePowerShellScript(config);
  }, [config, showSource, winFormat]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, encodeSnowConfig(config));
    } catch {
      // Ignore storage errors
    }
  }, [config]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('dl') === '1') {
      downloadWindowsZip(config);
      setDownloadNotice(
        'Snowfall-Windows.zip downloaded! Extract it and double-click Snowfall.bat to launch Snowfall.'
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(shareAutoUrl, {
      width: 140,
      margin: 1,
      color: { dark: '#0B0D12', light: '#F8FAFC' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [shareAutoUrl]);

  const handleApplyPreset = (presetId: PresetId) => {
    setActivePreset(presetId);
    setConfig((prev) => ({ ...prev, ...PRESETS[presetId] }));
  };

  const handleConfigChange: React.Dispatch<React.SetStateAction<SnowConfig>> = (updater) => {
    setActivePreset(null);
    setConfig(updater);
  };

  const handleThemeChange = (theme: AppTheme) => {
    setConfig((prev) => ({ ...prev, theme }));
  };

  const handleResetDefaults = () => {
    setActivePreset('blizzard');
    setConfig(DEFAULT_SNOW_CONFIG);
  };

  const handleShapeClick = (shapeId: FlakeShape) => {
    setActivePreset(null);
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
      if (exists && prev.enabledShapes.length <= 1) return prev;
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

  const handleShuffleShapes = () => {
    const allShapes: FlakeShape[] = ['circle', 'star', 'geometric', 'crystal', 'pixel', 'bokeh'];
    const shuffled = [...allShapes].sort(() => Math.random() - 0.5).slice(0, 3);
    setActivePreset(null);
    setConfig((prev) => ({
      ...prev,
      mixedShapes: true,
      flakeShape: shuffled[0],
      enabledShapes: shuffled,
    }));
  };

  const handlePrimaryWindowsDownload = () => {
    downloadWindowsZip(config);
    setDownloadNotice(
      'Snowfall-Windows.zip downloaded — extract it and double-click Snowfall.bat to open Snowfall directly.'
    );
  };

  const handleDirectBatDownload = () => {
    downloadDirectBat(config);
    setDownloadNotice(
      'Snowfall.bat downloaded! Double-click it (More info -> Run anyway if Windows SmartScreen prompts).'
    );
  };

  const handleDownloadSelectedSource = () => {
    if (winFormat === 'bat') {
      handleDirectBatDownload();
      return;
    }
    const crlfCode = generatedCode.replace(/\r?\n/g, '\r\n');
    const blob = new Blob([crlfCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeWinMeta.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopySource = async () => {
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopiedSource(true);
      window.setTimeout(() => setCopiedSource(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyShare = async (mode: 'dl' | 'msg') => {
    const text = mode === 'msg' ? buildShareMessage(config) : shareAutoUrl;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedShareMode(mode);
      window.setTimeout(() => setCopiedShareMode(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Snowfall — Windows 10/11 Desktop App',
          text: 'Download Snowfall (snow & autumn leaves on your Windows desktop).',
          url: shareAutoUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyShare('dl');
  };

  const validGithubRepo =
    /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(config.githubRepo.trim())
      ? config.githubRepo.trim()
      : 'MOSdevelop/Snowfall';

  return (
    <div
      data-theme={config.theme}
      className="flex min-h-screen flex-col bg-[#0B0D12] text-zinc-100"
    >
      {/* Clean Header */}
      <header className="flex items-center justify-between gap-6 border-b border-white/[0.08] bg-[#0E1117] px-6 py-3.5">
        <div className="flex items-center gap-3 shrink-0">
          <img
            src="./Snowfall-Icon.png"
            alt="Snowfall app icon"
            className="h-8 w-8 rounded-lg shrink-0"
          />
          <div>
            <div className="font-display text-lg font-semibold tracking-[-0.02em] text-white leading-tight">
              Snowfall
            </div>
            <div className="text-[11px] text-zinc-400">
              Windows 10 / 11 Desktop App · v2.0.0
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleDirectBatDownload}
            className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/10 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-sky-300" />
            <span>Snowfall.bat</span>
          </button>
          <button
            type="button"
            onClick={handlePrimaryWindowsDownload}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white whitespace-nowrap"
          >
            <FileArchive className="h-3.5 w-3.5" />
            <span>Download Windows App (.zip)</span>
          </button>
        </div>
      </header>

      {/* Download Banner */}
      {downloadNotice && (
        <div className="border-b border-white/10 bg-[#131822] px-6 py-2.5 text-xs text-zinc-200 flex items-center justify-between gap-3">
          <span>{downloadNotice}</span>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => setDownloadNotice(null)}
            className="rounded p-0.5 text-zinc-400 hover:bg-white/10 hover:text-white shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main Windows App Hub (No Desktop Preview Simulator) */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 p-6 lg:grid-cols-[1.25fr_0.95fr]">
        {/* Left Column: Direct Windows App, GitHub Auto-Update Coupling & Sharing */}
        <div className="space-y-5">
          {/* Primary Windows App Card */}
          <section className="rounded-xl border border-white/10 bg-[#11141B] p-6 shadow-[0_20px_50px_rgba(0,0,0,0.45)] space-y-5">
            <div className="flex items-start gap-4">
              <img
                src="./Snowfall-Icon.png"
                alt="Snowfall Windows app icon"
                className="h-14 w-14 rounded-xl shrink-0"
              />
              <div className="min-w-0">
                <h1 className="font-display text-xl font-bold tracking-tight text-white">
                  Snowfall for Windows 10 &amp; 11
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  Native Windows click-through desktop snow &amp; autumn leaves app with taskbar
                  penguins, snowman, System Tray controls, and built-in GitHub auto-updates. Opens
                  directly with zero setup wizard.
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-mono text-sky-300">
                  <span>{isAutumn ? 'Autumn leaves' : 'Winter snow'}</span>
                  <span className="text-zinc-600">·</span>
                  <span>{config.flakeCount} particles</span>
                  <span className="text-zinc-600">·</span>
                  <span>{config.penguinDuo ? 'Penguin duo' : 'Solo penguin'}</span>
                  <span className="text-zinc-600">·</span>
                  <span>v2.0.0</span>
                </div>
              </div>
            </div>

            {/* 1-Click Downloads */}
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={handlePrimaryWindowsDownload}
                className="flex items-center justify-between gap-3 rounded-lg bg-zinc-100 px-4 py-3.5 text-left text-zinc-950 transition-colors hover:bg-white"
              >
                <div>
                  <div className="text-sm font-semibold">Download Windows App (.zip)</div>
                  <div className="text-[11px] text-zinc-600">
                    Contains Snowfall.bat · Opens directly
                  </div>
                </div>
                <FileArchive className="h-5 w-5 shrink-0" />
              </button>

              <button
                type="button"
                onClick={handleDirectBatDownload}
                className="flex items-center justify-between gap-3 rounded-lg border border-sky-300/35 bg-sky-400/12 px-4 py-3.5 text-left text-sky-100 transition-colors hover:bg-sky-400/20"
              >
                <div>
                  <div className="text-sm font-semibold">Direct Open (.bat)</div>
                  <div className="text-[11px] text-sky-200/80">
                    Double-click Snowfall.bat to launch
                  </div>
                </div>
                <Download className="h-5 w-5 shrink-0 text-sky-300" />
              </button>
            </div>

            {/* Quick Usage Steps */}
            <div className="rounded-lg border border-white/[0.07] bg-[#0D1016] px-4 py-3 text-xs text-zinc-400 leading-relaxed">
              <span className="font-medium text-zinc-200">Quick launch on Windows:</span> Extract{' '}
              <span className="text-zinc-200">Snowfall-Windows.zip</span> and double-click{' '}
              <span className="text-zinc-200">Snowfall.bat</span> (click{' '}
              <span className="text-zinc-200">More info → Run anyway</span> if SmartScreen prompts).
              Snowfall starts right away with live Settings and System Tray controls.
            </div>

            {/* App Icon Downloads */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-[#0D1016] px-4 py-2.5">
              <div className="flex items-center gap-2.5">
                <img src="./Snowfall-Icon.png" alt="" className="h-6 w-6 rounded" />
                <span className="text-xs font-medium text-zinc-200">Snowfall App Icon</span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href="./Snowfall.ico"
                  download="Snowfall.ico"
                  className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-zinc-100 hover:bg-white/10"
                >
                  <Download className="h-3 w-3 text-sky-300" />
                  <span>.ico</span>
                </a>
                <a
                  href="./Snowfall-Icon.png"
                  download="Snowfall-Icon.png"
                  className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-zinc-100 hover:bg-white/10"
                >
                  <Download className="h-3 w-3 text-sky-300" />
                  <span>.png</span>
                </a>
                <a
                  href="./snowfall-icon.svg"
                  download="Snowfall-Icon.svg"
                  className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-zinc-100 hover:bg-white/10"
                >
                  <Download className="h-3 w-3 text-sky-300" />
                  <span>.svg</span>
                </a>
              </div>
            </div>
          </section>

          {/* GitHub Auto-Update Coupling Card */}
          <section className="rounded-xl border border-white/10 bg-[#11141B] p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-400/25 bg-sky-400/10 text-sky-300">
                  <GitBranch className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    GitHub Auto-Update Coupling
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Baked into Snowfall.bat so the Windows app updates itself from GitHub
                  </p>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={config.autoUpdate}
                  onChange={(e) =>
                    handleConfigChange((prev) => ({ ...prev, autoUpdate: e.target.checked }))
                  }
                  className={checkboxCls}
                />
                <span>Auto-update</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-zinc-400 shrink-0">github.com/</span>
              <input
                type="text"
                value={config.githubRepo}
                onChange={(e) =>
                  handleConfigChange((prev) => ({ ...prev, githubRepo: e.target.value }))
                }
                placeholder="owner/repo (e.g. MOSdevelop/Snowfall)"
                aria-label="GitHub repository for automatic Windows updates"
                className="flex-1 rounded-lg border border-white/[0.12] bg-[#0B0D12] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-sky-400/60"
              />
            </div>

            <ol className="space-y-1 text-xs text-zinc-400 leading-relaxed pl-4 list-decimal">
              <li>
                Push this project from AI Studio to{' '}
                <span className="font-mono text-zinc-200">github.com/{validGithubRepo}</span>.
              </li>
              <li>
                Download <span className="text-zinc-200">Snowfall.bat</span> (or{' '}
                <span className="text-zinc-200">.zip</span>) and run it on Windows.
              </li>
              <li>
                Whenever you publish a new Release or Tag (e.g.{' '}
                <span className="font-mono text-zinc-200">v2.0.1</span>) on GitHub, Snowfall
                automatically downloads, builds, and restarts into the newest version.
              </li>
            </ol>
          </section>

          {/* Share & Advanced Source Card */}
          <section className="rounded-xl border border-white/10 bg-[#11141B] p-5 space-y-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex flex-col items-center gap-1 shrink-0">
                <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-slate-50 p-1.5">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="QR code for Snowfall Windows download"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <Monitor className="h-6 w-6 text-zinc-400" />
                  )}
                </div>
                <span className="text-[11px] text-zinc-400">Scan to download</span>
              </div>

              <div className="flex-1 space-y-2.5 min-w-0">
                <div className="text-xs font-semibold text-white">Share Snowfall Windows App</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => void handleCopyShare('dl')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-white/10 whitespace-nowrap"
                  >
                    {copiedShareMode === 'dl' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Link Copied</span>
                      </>
                    ) : (
                      <>
                        <Link2 className="h-3.5 w-3.5 text-sky-300" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyShare('msg')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-white/10 whitespace-nowrap"
                  >
                    {copiedShareMode === 'msg' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Copied</span>
                      </>
                    ) : (
                      <>
                        <MessageSquareText className="h-3.5 w-3.5 text-sky-300" />
                        <span>WhatsApp</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-100 hover:bg-white/10 whitespace-nowrap"
                  >
                    <Share2 className="h-3.5 w-3.5 text-sky-300" />
                    <span>Share</span>
                  </button>
                </div>

                <input
                  type="text"
                  readOnly
                  value={shareAutoUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Direct auto-download share link"
                  className="w-full rounded-md border border-white/[0.08] bg-[#0B0D12] px-3 py-1.5 font-mono text-[11px] text-zinc-400 outline-none focus:border-sky-400/50 focus:text-zinc-200"
                />
              </div>
            </div>

            {/* Collapsible Other Formats / Source */}
            <div className="border-t border-white/[0.07] pt-3">
              <button
                type="button"
                onClick={() => setShowSource((v) => !v)}
                className="flex w-full items-center justify-between text-xs font-medium text-zinc-400 hover:text-zinc-200 transition-colors"
              >
                <span>Other Windows formats &amp; generated source (.bat, Portable .exe, .ps1)</span>
                {showSource ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {showSource && (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.06] bg-[#0B0D12] p-1 w-fit">
                    {WIN_FORMAT_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setWinFormat(tab.id)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          winFormat === tab.id
                            ? 'bg-zinc-100 text-zinc-950'
                            : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-zinc-400">{activeWinMeta.summary}</p>
                  <div className="flex h-48 flex-col overflow-hidden rounded-lg border border-white/[0.08] bg-[#0B0D12]">
                    <div className="flex items-center justify-between border-b border-slate-800/80 px-3.5 py-2">
                      <span className="font-mono text-xs text-slate-400">{activeWinMeta.filename}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopySource()}
                          className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
                        >
                          {copiedSource ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              <span className="text-emerald-400">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadSelectedSource}
                          className="inline-flex items-center gap-1.5 rounded bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-950 hover:bg-white"
                        >
                          <Download className="h-3 w-3" />
                          <span>Download</span>
                        </button>
                      </div>
                    </div>
                    <pre className="flex-1 overflow-auto p-3.5 font-mono text-[11px] leading-relaxed text-slate-300 frost-scroll">
                      <code>{generatedCode}</code>
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Startup Configuration Baked Into the Windows App */}
        <aside className="rounded-xl border border-white/10 bg-[#11141B] p-5 space-y-5 h-fit">
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5">
            <div>
              <h2 className="font-display text-sm font-semibold text-white">
                Windows App Startup Settings
              </h2>
              <p className="text-[11px] text-zinc-400">
                Bundled into Snowfall.bat (also editable live in Windows Tray)
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Reset</span>
            </button>
          </div>

          {/* Season Mode */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-zinc-400">Season Mode</span>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/[0.06] bg-[#0B0D12] p-0.5">
              <button
                type="button"
                onClick={() => handleThemeChange('winter')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                  !isAutumn ? 'bg-[#1B202C] text-sky-200' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Snowflake className="h-3 w-3" />
                <span>Winter Snow</span>
              </button>
              <button
                type="button"
                onClick={() => handleThemeChange('autumn')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                  isAutumn ? 'bg-[#312217] text-amber-200' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Leaf className="h-3 w-3" />
                <span>Autumn Leaves</span>
              </button>
            </div>
          </div>

          {/* Presets */}
          <div className="space-y-2">
            <h3 className="text-xs font-medium text-zinc-400">Presets</h3>
            <div className="grid grid-cols-2 gap-1.5">
              {PRESET_OPTIONS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyPreset(preset.id)}
                  className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                    activePreset === preset.id
                      ? activeOptionCls
                      : 'border-white/[0.07] bg-white/[0.02] text-zinc-300 hover:border-white/15 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Shapes */}
          <div className="space-y-2 border-t border-white/[0.07] pt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-medium text-zinc-400">
                {isAutumn ? 'Leaf Shapes' : 'Snowflake Shapes'}
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    handleConfigChange((prev) => ({
                      ...prev,
                      mixedShapes: !prev.mixedShapes,
                    }))
                  }
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                    config.mixedShapes
                      ? activeOptionCls
                      : 'border-white/10 bg-white/[0.03] text-zinc-300'
                  }`}
                >
                  {config.mixedShapes ? 'Mixed: On' : 'Mixed: Off'}
                </button>
                <button
                  type="button"
                  onClick={handleShuffleShapes}
                  className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.08]"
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
                    onClick={() => handleShapeClick(item.id)}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? activeOptionCls
                        : 'border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {isAutumn ? item.autumnLabel : item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sliders */}
          <div className="space-y-3 border-t border-white/[0.07] pt-4">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-300">{isAutumn ? 'Leaf Density' : 'Flake Density'}</span>
                <span className="font-mono text-[11px] text-zinc-200">{config.flakeCount}</span>
              </div>
              <input
                type="range"
                min={50}
                max={800}
                step={10}
                value={config.flakeCount}
                style={sliderFillStyle(config.flakeCount, 50, 800, isAutumn)}
                onChange={(e) =>
                  handleConfigChange((prev) => ({ ...prev, flakeCount: Number(e.target.value) }))
                }
                className="frost-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-300">Fall Speed</span>
                <span className="font-mono text-[11px] text-zinc-200">
                  {config.fallSpeed.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={4.0}
                step={0.1}
                value={config.fallSpeed}
                style={sliderFillStyle(config.fallSpeed, 0.4, 4.0, isAutumn)}
                onChange={(e) =>
                  handleConfigChange((prev) => ({ ...prev, fallSpeed: Number(e.target.value) }))
                }
                className="frost-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-300">Wind Speed</span>
                <span className="font-mono text-[11px] text-zinc-200">
                  {config.windSpeed.toFixed(1)} m/s
                </span>
              </div>
              <input
                type="range"
                min={-10}
                max={10}
                step={0.5}
                value={config.windSpeed}
                style={sliderFillStyle(config.windSpeed, -10, 10, isAutumn)}
                onChange={(e) =>
                  handleConfigChange((prev) => ({ ...prev, windSpeed: Number(e.target.value) }))
                }
                className="frost-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-300">Particle Size</span>
                <span className="font-mono text-[11px] text-zinc-200">{config.flakeSize} px</span>
              </div>
              <input
                type="range"
                min={3}
                max={14}
                step={1}
                value={config.flakeSize}
                style={sliderFillStyle(config.flakeSize, 3, 14, isAutumn)}
                onChange={(e) =>
                  handleConfigChange((prev) => ({ ...prev, flakeSize: Number(e.target.value) }))
                }
                className="frost-slider w-full"
              />
            </div>
          </div>

          {/* Penguin & Desktop Behavior */}
          <div className="space-y-2.5 border-t border-white/[0.07] pt-4">
            <div className="flex items-center justify-between text-xs text-zinc-300">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Clock className="h-3.5 w-3.5 text-sky-300" />
                <span>Penguin Auto-Sweep</span>
              </span>
              <span className="font-mono text-[11px] text-sky-300">
                {config.penguinTimerMinutes === 0 ? 'Manual' : `${config.penguinTimerMinutes}m`}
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
              ).map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() =>
                    handleConfigChange((prev) => ({ ...prev, penguinTimerMinutes: opt.val }))
                  }
                  className={`rounded-lg border px-2 py-1.5 text-xs font-medium whitespace-nowrap ${
                    config.penguinTimerMinutes === opt.val
                      ? activeOptionCls
                      : 'border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 pt-2">
              <label className="flex cursor-pointer items-center justify-between text-xs text-zinc-300">
                <span>Accumulate on Open Windows &amp; Taskbar</span>
                <input
                  type="checkbox"
                  checked={config.accumulate}
                  onChange={(e) =>
                    handleConfigChange((prev) => ({ ...prev, accumulate: e.target.checked }))
                  }
                  className={checkboxCls}
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between text-xs text-zinc-300">
                <span>Penguin Duo (Broom + Shovel)</span>
                <input
                  type="checkbox"
                  checked={config.penguinDuo}
                  onChange={(e) =>
                    handleConfigChange((prev) => ({ ...prev, penguinDuo: e.target.checked }))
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
                    handleConfigChange((prev) => ({ ...prev, showSnowman: e.target.checked }))
                  }
                  className={checkboxCls}
                />
              </label>
            </div>
          </div>
        </aside>
      </main>

      <AppUpdater
        repo={validGithubRepo}
        currentVersion="2.0.0"
        appName="Snowfall"
        autoUpdate={config.autoUpdate}
      />
    </div>
  );
}
