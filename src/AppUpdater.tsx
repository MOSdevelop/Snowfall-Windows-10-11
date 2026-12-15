import { useCallback, useEffect, useState } from 'react';

export interface AppUpdaterProps {
  repo?: string;
  currentVersion?: string;
  appName?: string;
  autoUpdate?: boolean;
  checkIntervalMinutes?: number;
  includePrereleases?: boolean;
  showStatusBar?: boolean;
}

interface GitHubRelease {
  version: string;
  tagName: string;
  name: string;
  notes: string;
  publishedAt: string;
  htmlUrl: string;
  downloadUrl?: string;
}

function compareSemver(latest: string, current: string): number {
  const parse = (v: string) =>
    v.replace(/^v/i, '').split('-')[0].split('.').map((n) => Number.parseInt(n, 10) || 0);
  const [a1 = 0, a2 = 0, a3 = 0] = parse(latest);
  const [b1 = 0, b2 = 0, b3 = 0] = parse(current);
  if (a1 !== b1) return a1 > b1 ? 1 : -1;
  if (a2 !== b2) return a2 > b2 ? 1 : -1;
  if (a3 !== b3) return a3 > b3 ? 1 : -1;
  return 0;
}

export function AppUpdater({
  repo = 'MOSdevelop/Flitskaarten',
  currentVersion = '3.0.0-alpha.7',
  appName = 'Flitskaarten',
  autoUpdate = false,
  checkIntervalMinutes = 60,
  includePrereleases = false,
  showStatusBar = true,
}: AppUpdaterProps) {
  const [available, setAvailable] = useState<GitHubRelease | null>(null);
  const [status, setStatus] = useState<'idle' | 'checking' | 'up-to-date' | 'update' | 'error'>('idle');
  const [lastChecked, setLastChecked] = useState<string>('');
  const [latestSeenTag, setLatestSeenTag] = useState<string>('');
  const [phase, setPhase] = useState<'prompt' | 'updating' | 'done'>('prompt');
  const [barHidden, setBarHidden] = useState(false);
  const [dismissedTag, setDismissedTag] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem('appupdater_dismissed_tag');
    } catch {
      return null;
    }
  });

  const installedVersion = (() => {
    try {
      return localStorage.getItem('appupdater_installed_version') || currentVersion;
    } catch {
      return currentVersion;
    }
  })();

  const applyUpdate = useCallback(async (targetVersion: string) => {
    setPhase('updating');
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      localStorage.setItem('appupdater_installed_version', targetVersion);
    } catch {
      // Ignore cache API restrictions
    }
    setPhase('done');
    window.setTimeout(() => {
      const url = new URL(window.location.href);
      url.searchParams.set('_updated', targetVersion);
      window.location.replace(url.toString());
    }, 600);
  }, []);

  const checkGitHub = useCallback(async () => {
    if (!repo || !repo.includes('/')) {
      setStatus('error');
      return;
    }
    setStatus('checking');
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=5`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!res.ok) {
        setStatus('error');
        return;
      }

      const raw = (await res.json()) as Array<{
        tag_name: string;
        name: string | null;
        body: string | null;
        draft: boolean;
        prerelease: boolean;
        published_at: string;
        html_url: string;
        zipball_url?: string;
        assets?: Array<{ browser_download_url: string }>;
      }>;

      let candidate = raw.find(
        (r) => !r.draft && (includePrereleases || !r.prerelease)
      );

      // Fallback naar Git tags als de repo alleen tags gebruikt
      if (!candidate) {
        const tagRes = await fetch(`https://api.github.com/repos/${repo}/tags?per_page=3`);
        if (tagRes.ok) {
          const tags = (await tagRes.json()) as Array<{ name: string; zipball_url: string }>;
          if (tags[0]) {
            candidate = {
              tag_name: tags[0].name,
              name: `Versie ${tags[0].name}`,
              body: 'Nieuwe versie beschikbaar via GitHub Tag.',
              draft: false,
              prerelease: false,
              published_at: '',
              html_url: `https://github.com/${repo}/releases/tag/${encodeURIComponent(tags[0].name)}`,
              zipball_url: tags[0].zipball_url,
              assets: [],
            };
          }
        }
      }

      setLastChecked(new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }));
      if (!candidate) {
        setStatus('up-to-date');
        return;
      }

      setLatestSeenTag(candidate.tag_name);
      const latestVersion = candidate.tag_name.replace(/^v/i, '');

      if (compareSemver(latestVersion, installedVersion) > 0) {
        const info: GitHubRelease = {
          version: latestVersion,
          tagName: candidate.tag_name,
          name: candidate.name || candidate.tag_name,
          notes: candidate.body || 'Er is een nieuwe versie gepubliceerd op GitHub.',
          publishedAt: candidate.published_at,
          htmlUrl: candidate.html_url,
          downloadUrl:
            candidate.assets?.[0]?.browser_download_url || candidate.zipball_url,
        };
        setAvailable(info);
        setStatus('update');

        if (autoUpdate) {
          await applyUpdate(latestVersion);
        }
      } else {
        setStatus('up-to-date');
      }
    } catch {
      setStatus('error');
    }
  }, [repo, installedVersion, includePrereleases, autoUpdate, applyUpdate]);

  useEffect(() => {
    checkGitHub();
    const timer = window.setInterval(
      checkGitHub,
      Math.max(1, checkIntervalMinutes) * 60 * 1000
    );
    return () => window.clearInterval(timer);
  }, [checkGitHub, checkIntervalMinutes]);

  const openTestUpdate = () => {
    setDismissedTag(null);
    setPhase('prompt');
    setAvailable({
      version: installedVersion,
      tagName: latestSeenTag || `v${installedVersion}`,
      name: `Test-update voor ${appName}`,
      notes: 'Dit is een live test van het App-updater venster. Klik op "Nu bijwerken" om caches te wissen en de app opnieuw te laden.',
      publishedAt: new Date().toISOString(),
      htmlUrl: `https://github.com/${repo}/releases`,
    });
  };

  const showModal = available && dismissedTag !== available.tagName;

  return (
    <>
      {showStatusBar && !barHidden && (
        <div
          style={{
            position: 'fixed',
            bottom: 14,
            right: 14,
            zIndex: 9998,
            backgroundColor: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: 8,
            boxShadow: '0 6px 20px rgba(15, 23, 42, 0.12)',
            padding: '7px 11px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 12,
            color: '#0f172a',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          <span style={{ fontWeight: 600 }}>
            {status === 'checking'
              ? 'GitHub controleren...'
              : status === 'update' && available
                ? `Update ${available.tagName} klaar`
                : status === 'error'
                  ? 'GitHub niet bereikbaar'
                  : `Actueel (v${installedVersion.replace(/^v/i, '')})`}
          </span>
          {lastChecked && (
            <span style={{ color: '#64748b', fontSize: 11 }}>{lastChecked}</span>
          )}
          <button
            type="button"
            onClick={checkGitHub}
            style={{
              padding: '3px 8px',
              fontSize: 11,
              fontWeight: 600,
              color: '#334155',
              backgroundColor: '#f1f5f9',
              border: '1px solid #cbd5e1',
              borderRadius: 5,
              cursor: 'pointer',
            }}
          >
            Check
          </button>
          <button
            type="button"
            onClick={openTestUpdate}
            style={{
              padding: '3px 8px',
              fontSize: 11,
              fontWeight: 600,
              color: '#1d4ed8',
              backgroundColor: '#eff6ff',
              border: '1px solid #bfdbfe',
              borderRadius: 5,
              cursor: 'pointer',
            }}
          >
            Test
          </button>
          <button
            type="button"
            aria-label="Verbergen"
            onClick={() => setBarHidden(true)}
            style={{
              padding: '2px 5px',
              fontSize: 11,
              color: '#94a3b8',
              backgroundColor: 'transparent',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            ×
          </button>
        </div>
      )}

      {showModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 460,
              backgroundColor: '#ffffff',
              borderRadius: 10,
              border: '1px solid #e2e8f0',
              boxShadow: '0 20px 45px rgba(15, 23, 42, 0.22)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '10px 16px',
                backgroundColor: '#f1f5f9',
                borderBottom: '1px solid #e2e8f0',
                fontSize: 12,
                fontWeight: 600,
                color: '#334155',
              }}
            >
              App-updater — {appName}
            </div>

            <div style={{ padding: 20 }}>
              <div style={{ fontSize: 17, fontWeight: 700, color: '#0f172a' }}>
                Nieuwe versie beschikbaar ({available.tagName})
              </div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                Huidige versie: v{installedVersion.replace(/^v/i, '')} · GitHub: {repo}
              </div>

              <div
                style={{
                  marginTop: 14,
                  padding: 12,
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 6,
                  fontSize: 12,
                  color: '#334155',
                  maxHeight: 130,
                  overflowY: 'auto',
                  whiteSpace: 'pre-wrap',
                  lineHeight: 1.5,
                }}
              >
                {available.notes}
              </div>

              <div
                style={{
                  marginTop: 18,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 8,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    sessionStorage.setItem('appupdater_dismissed_tag', available.tagName);
                    setDismissedTag(available.tagName);
                  }}
                  style={{
                    padding: '8px 14px',
                    fontSize: 12,
                    fontWeight: 500,
                    color: '#475569',
                    backgroundColor: '#ffffff',
                    border: '1px solid #cbd5e1',
                    borderRadius: 6,
                    cursor: 'pointer',
                  }}
                >
                  Later
                </button>
                <button
                  type="button"
                  disabled={phase !== 'prompt'}
                  onClick={() => applyUpdate(available.version)}
                  style={{
                    padding: '8px 16px',
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#ffffff',
                    backgroundColor: '#2563eb',
                    border: 'none',
                    borderRadius: 6,
                    cursor: 'pointer',
                  }}
                >
                  {phase === 'updating'
                    ? 'Bijwerken...'
                    : phase === 'done'
                      ? 'Herladen...'
                      : 'Nu bijwerken'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
