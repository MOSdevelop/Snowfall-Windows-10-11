import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileArchive,
  Link2,
  MessageSquareText,
  Monitor,
  Share2,
  X,
} from 'lucide-react';
import { ExportFormat, SnowConfig } from '../types/snow';
import {
  buildShareMessage,
  buildShareUrl,
  downloadDirectBat,
  downloadWindowsZip,
} from '../utils/shareUtils';
import {
  generateCSharpBuildBatch,
  generatePowerShellScript,
  generateWindowsBatchApp,
} from '../utils/windowsGenerator';

interface WindowsExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: SnowConfig;
  onUpdateConfig: React.Dispatch<React.SetStateAction<SnowConfig>>;
}

const WIN_FORMAT_TABS: { id: ExportFormat; label: string; filename: string; summary: string }[] = [
  {
    id: 'bat',
    label: 'Direct Open (.bat)',
    filename: 'FrostScreen.bat',
    summary:
      'Opens FrostScreen immediately with snow and live Settings — no installation wizard required.',
  },
  {
    id: 'exe-builder',
    label: 'Portable .exe',
    filename: 'Build-FrostScreen-Exe.bat',
    summary:
      'Compiles a standalone portable FrostScreen.exe in the current folder and launches it immediately.',
  },
  {
    id: 'ps1',
    label: 'PowerShell (.ps1)',
    filename: 'FrostScreen.ps1',
    summary: 'Clean PowerShell + WPF source script for inspection or Windows Terminal.',
  },
];

export function WindowsExportModal({
  isOpen,
  onClose,
  config,
  onUpdateConfig,
}: WindowsExportModalProps) {
  const [winFormat, setWinFormat] = useState<ExportFormat>('bat');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);
  const [copiedShareMode, setCopiedShareMode] = useState<'dl' | 'preview' | 'msg' | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const activeWinMeta = WIN_FORMAT_TABS.find((t) => t.id === winFormat) ?? WIN_FORMAT_TABS[0];

  const shareAutoUrl = useMemo(
    () => (isOpen ? buildShareUrl(config, true) : ''),
    [config, isOpen]
  );
  const sharePreviewUrl = useMemo(
    () => (isOpen ? buildShareUrl(config, false) : ''),
    [config, isOpen]
  );

  useEffect(() => {
    if (!isOpen || !shareAutoUrl) return;
    let cancelled = false;
    void QRCode.toDataURL(shareAutoUrl, {
      width: 148,
      margin: 1,
      color: {
        dark: '#0B0D12',
        light: '#F8FAFC',
      },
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
  }, [isOpen, shareAutoUrl]);

  const generatedCode = useMemo(() => {
    if (!isOpen || !showAdvanced) return '';
    if (winFormat === 'bat') return generateWindowsBatchApp(config);
    if (winFormat === 'exe-builder') return generateCSharpBuildBatch(config);
    return generatePowerShellScript(config);
  }, [config, isOpen, showAdvanced, winFormat]);

  if (!isOpen) return null;

  const handleDownloadSelectedSource = () => {
    if (winFormat === 'bat') {
      downloadDirectBat(config);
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
      setTimeout(() => setCopiedSource(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyShare = async (mode: 'dl' | 'preview' | 'msg') => {
    const text =
      mode === 'msg'
        ? buildShareMessage(config)
        : mode === 'dl'
          ? shareAutoUrl
          : sharePreviewUrl;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedShareMode(mode);
      setTimeout(() => setCopiedShareMode(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSystemShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'FrostScreen — Windows 10/11 Desktop Snow',
          text: 'Download FrostScreen with my Windows snow & penguin setup:',
          url: shareAutoUrl,
        });
        return;
      } catch {
        // Fall through to copy
      }
    }
    await handleCopyShare('dl');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#11141B] text-zinc-100 shadow-[0_28px_80px_rgba(0,0,0,0.7)]"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
          <div className="flex items-center gap-3">
            <img
              src="/frostscreen-icon.svg"
              alt="FrostScreen app icon"
              className="h-10 w-10 rounded-lg shrink-0"
            />
            <div>
              <h2 id="export-modal-title" className="font-display text-base font-semibold text-white">
                Download &amp; Share for Windows 10 / 11
              </h2>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-zinc-400 font-mono tabular-nums">
                <span>{config.theme === 'autumn' ? 'Autumn leaves' : 'Winter snow'}</span>
                <span aria-hidden="true">·</span>
                <span>{config.flakeCount} particles</span>
                <span aria-hidden="true">·</span>
                <span>
                  {config.penguinTimerMinutes === 0
                    ? 'manual sweep'
                    : `auto-sweep ${config.penguinTimerMinutes}m`}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close download and share modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Download & Share Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 frost-scroll">
          {/* Primary 1-Click Windows Downloads */}
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => downloadWindowsZip(config)}
              className="flex items-center justify-between gap-3 rounded-lg bg-zinc-100 px-4 py-3.5 text-left text-zinc-950 transition-colors hover:bg-white"
            >
              <div>
                <div className="text-sm font-semibold">Download Windows App (.zip)</div>
                <div className="text-[11px] text-zinc-600">
                  Recommended · Opens directly, no installer
                </div>
              </div>
              <FileArchive className="h-5 w-5 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => downloadDirectBat(config)}
              className="flex items-center justify-between gap-3 rounded-lg border border-sky-300/35 bg-sky-400/12 px-4 py-3.5 text-left text-sky-100 transition-colors hover:bg-sky-400/20"
            >
              <div>
                <div className="text-sm font-semibold">Direct Open (.bat)</div>
                <div className="text-[11px] text-sky-200/80">
                  Double-click FrostScreen.bat to launch right away
                </div>
              </div>
              <Download className="h-5 w-5 shrink-0 text-sky-300" />
            </button>
          </div>

          {/* Simple 3-Step Guide */}
          <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-xs text-zinc-300 space-y-1.5">
            <div className="font-medium text-white">3 quick steps on Windows 10 / 11</div>
            <p className="text-zinc-400 leading-relaxed">
              1. Extract <span className="text-zinc-200 font-medium">FrostScreen-Windows.zip</span>{' '}
              (Right-click → <span className="text-zinc-200 font-medium">Extract All</span>) and
              double-click <span className="text-zinc-200 font-medium">FrostScreen.bat</span>.
              <br />
              2. If Windows SmartScreen asks, click{' '}
              <span className="text-zinc-200 font-medium">More info</span> →{' '}
              <span className="text-zinc-200 font-medium">Run anyway</span>.
              <br />
              3. FrostScreen opens immediately with snow &amp; live Settings — no installer needed!
              Click the icon in your Windows System Tray (bottom-right) anytime.
            </p>
          </div>

          {/* GitHub Auto-Update Config for the Windows App */}
          <div className="rounded-lg border border-white/[0.08] bg-[#0D1016] px-4 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-white">
                  GitHub Auto-Updates (Windows App)
                </div>
                <div className="text-[11px] text-zinc-400">
                  When you publish a new Release or Tag on GitHub, FrostScreen updates itself on Windows.
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-zinc-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={config.autoUpdate}
                  onChange={(e) =>
                    onUpdateConfig((prev) => ({ ...prev, autoUpdate: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-white/20 bg-[#0B0D12] accent-sky-400"
                />
                <span>Auto-update</span>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-zinc-400 shrink-0">github.com/</span>
              <input
                type="text"
                value={config.githubRepo}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({ ...prev, githubRepo: e.target.value }))
                }
                placeholder="owner/repo (e.g. MOSdevelop/FrostScreen)"
                aria-label="GitHub repository for Windows auto-updates"
                className="flex-1 rounded-md border border-white/[0.1] bg-[#0B0D12] px-2.5 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-sky-400/60"
              />
            </div>
          </div>

          {/* App Icon Download Card */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#0D1016] px-4 py-3">
            <div className="flex items-center gap-3">
              <img
                src="/FrostScreen-Icon.png"
                alt="FrostScreen icon preview"
                className="h-10 w-10 rounded-lg shrink-0"
              />
              <div>
                <div className="text-xs font-semibold text-white">FrostScreen App Icon</div>
                <div className="text-[11px] text-zinc-400">
                  Windows .ico (16–256px), high-res .png &amp; vector .svg
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/FrostScreen.ico"
                download="FrostScreen.ico"
                className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>.ico</span>
              </a>
              <a
                href="/FrostScreen-Icon.png"
                download="FrostScreen-Icon.png"
                className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/12 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-sky-300" />
                <span>.png</span>
              </a>
              <a
                href="/frostscreen-icon.svg"
                download="FrostScreen-Icon.svg"
                className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/12 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-sky-300" />
                <span>.svg</span>
              </a>
            </div>
          </div>

          {/* Easy Sharing + QR Code */}
          <div className="rounded-lg border border-white/[0.08] bg-[#0D1016] p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              {/* QR Code */}
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-slate-50 p-1.5">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="QR code for direct Windows FrostScreen download"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <Monitor className="h-6 w-6 text-zinc-400" />
                  )}
                </div>
                <span className="text-[11px] text-zinc-400">Scan on PC / Phone</span>
              </div>

              {/* 1-Click Share Buttons */}
              <div className="flex-1 space-y-2.5 min-w-0">
                <div className="text-xs font-medium text-zinc-300">
                  Share your exact snow &amp; penguin setup
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyShare('dl')}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/10 whitespace-nowrap"
                  >
                    {copiedShareMode === 'dl' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Auto-Download Copied</span>
                      </>
                    ) : (
                      <>
                        <Link2 className="h-3.5 w-3.5 text-sky-300" />
                        <span>Copy Download Link</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyShare('msg')}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/10 whitespace-nowrap"
                  >
                    {copiedShareMode === 'msg' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Message Copied</span>
                      </>
                    ) : (
                      <>
                        <MessageSquareText className="h-3.5 w-3.5 text-sky-300" />
                        <span>Copy WhatsApp Message</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyShare('preview')}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10 whitespace-nowrap"
                  >
                    {copiedShareMode === 'preview' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span className="text-emerald-300">Preview Link Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Preview Link</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSystemShare()}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10 whitespace-nowrap"
                  >
                    <Share2 className="h-3.5 w-3.5 text-sky-300" />
                    <span>Share via Device</span>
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
          </div>

          {/* Collapsible Developer / Other Formats */}
          <div className="border-t border-white/[0.08] pt-3">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between text-xs font-medium text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              <span>Other Windows formats &amp; source code (Portable .exe, Instant Run, .ps1)</span>
              {showAdvanced ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            {showAdvanced && (
              <div className="mt-3 space-y-3">
                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.06] bg-[#0B0D12] p-1 w-fit">
                  {WIN_FORMAT_TABS.map((tab) => {
                    const active = winFormat === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setWinFormat(tab.id)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-zinc-100 text-zinc-950 shadow-sm'
                            : 'text-zinc-400 hover:bg-white/[0.05] hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs leading-relaxed text-zinc-400">{activeWinMeta.summary}</p>

                <div className="flex h-48 flex-col overflow-hidden rounded-lg border border-white/[0.08] bg-[#0B0D12]">
                  <div className="flex items-center justify-between border-b border-slate-800/80 px-3.5 py-2">
                    <span className="font-mono text-xs text-slate-400">{activeWinMeta.filename}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopySource()}
                        className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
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
                        className="inline-flex items-center gap-1.5 rounded bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white"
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
        </div>
      </div>
    </div>
  );
}
