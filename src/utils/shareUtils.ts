import { FlakeShape, PenguinTimerMinutes, SnowConfig } from '../types/snow';
import { generateWindowsBatchApp } from './windowsGenerator';

const VALID_SHAPES: FlakeShape[] = ['circle', 'star', 'geometric', 'crystal', 'pixel', 'bokeh'];
const VALID_TIMERS: PenguinTimerMinutes[] = [0, 10, 15, 20, 30, 60];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function createZipBlob(entries: { name: string; content: string }[]): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0x20, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, dataBytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const cp of centralParts) {
    centralSize += cp.length;
  }

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [...localParts, ...centralParts, eocd].map(
    (u8) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer
  );
  return new Blob(blobParts, { type: 'application/zip' });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadDirectBat(config: SnowConfig): void {
  const code = generateWindowsBatchApp(config).replace(/\r?\n/g, '\r\n');
  const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, 'Snowfall.bat');
}

export function downloadWindowsZip(config: SnowConfig): void {
  const batCode = generateWindowsBatchApp(config).replace(/\r?\n/g, '\r\n');
  const readme = [
    'Snowfall - Windows 10 / 11 Desktop Snow',
    '=======================================',
    '',
    'Nederlands (meteen openen, zonder installatie):',
    '1. Pak dit .zip-bestand uit (rechtermuisknop -> Alles uitpakken).',
    '2. Dubbelklik op "Snowfall.bat".',
    '   (Krijg je "Windows heeft uw pc beschermd"? Klik op Meer informatie -> Toch uitvoeren.)',
    '3. Snowfall opent meteen met sneeuw op je scherm en het instellingenvenster!',
    '   Klik op het icoontje rechtsonder in je taakbalk (systeemvak) om instellingen te openen.',
    '',
    'English (opens directly, no installer):',
    '1. Extract this .zip archive (Right-click -> Extract All).',
    '2. Double-click "Snowfall.bat".',
    '   (If Windows SmartScreen appears, click "More info" -> "Run anyway".)',
    '3. Snowfall launches right away with desktop snow and Settings!',
    '   Click the snowflake icon in your Windows System Tray anytime for Settings.',
    '',
  ].join('\r\n');

  const zipBlob = createZipBlob([
    { name: 'Snowfall.bat', content: batCode },
    { name: 'README.txt', content: readme },
  ]);
  triggerBlobDownload(zipBlob, 'Snowfall-Windows.zip');
}

export function encodeSnowConfig(config: SnowConfig): string {
  const compact = {
    e: config.snowEnabled ? 1 : 0,
    n: Math.round(config.flakeCount),
    f: Number(config.fallSpeed.toFixed(1)),
    w: Number(config.windSpeed.toFixed(1)),
    t: Math.round(config.turbulence),
    z: Math.round(config.flakeSize),
    sh: config.flakeShape,
    mx: config.mixedShapes ? 1 : 0,
    es: config.enabledShapes,
    ac: config.accumulate ? 1 : 0,
    cw: config.cursorWake ? 1 : 0,
    cm: config.cursorMode,
    pt: config.penguinTimerMinutes,
    pd: config.penguinDuo ? 1 : 0,
    sm: config.showSnowman ? 1 : 0,
    th: config.theme,
    gr: config.githubRepo,
    au: config.autoUpdate ? 1 : 0,
  };
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSnowConfig(token: string, fallback: SnowConfig): SnowConfig {
  try {
    const b64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const bin = atob(b64 + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;

    const clamp = (val: unknown, min: number, max: number, def: number) =>
      typeof val === 'number' && Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : def;

    const flakeShape = VALID_SHAPES.includes(parsed.sh as FlakeShape)
      ? (parsed.sh as FlakeShape)
      : fallback.flakeShape;

    const enabledShapes = Array.isArray(parsed.es)
      ? (parsed.es.filter((s) => VALID_SHAPES.includes(s as FlakeShape)) as FlakeShape[])
      : fallback.enabledShapes;

    const timerVal = VALID_TIMERS.includes(parsed.pt as PenguinTimerMinutes)
      ? (parsed.pt as PenguinTimerMinutes)
      : fallback.penguinTimerMinutes;

    return {
      snowEnabled: parsed.e === undefined ? fallback.snowEnabled : Boolean(parsed.e),
      flakeCount: Math.round(clamp(parsed.n, 50, 800, fallback.flakeCount)),
      fallSpeed: Number(clamp(parsed.f, 0.4, 4.0, fallback.fallSpeed).toFixed(1)),
      windSpeed: Number(clamp(parsed.w, -10, 10, fallback.windSpeed).toFixed(1)),
      turbulence: Math.round(clamp(parsed.t, 0, 100, fallback.turbulence)),
      flakeSize: Math.round(clamp(parsed.z, 3, 14, fallback.flakeSize)),
      flakeShape,
      mixedShapes: parsed.mx === undefined ? fallback.mixedShapes : Boolean(parsed.mx),
      enabledShapes: enabledShapes.length > 0 ? enabledShapes : [flakeShape],
      accumulate: parsed.ac === undefined ? fallback.accumulate : Boolean(parsed.ac),
      cursorWake: parsed.cw === undefined ? fallback.cursorWake : Boolean(parsed.cw),
      cursorMode: parsed.cm === 'broom' ? 'broom' : 'wake',
      penguinTimerMinutes: timerVal,
      penguinDuo: parsed.pd === undefined ? fallback.penguinDuo : Boolean(parsed.pd),
      showSnowman: parsed.sm === undefined ? fallback.showSnowman : Boolean(parsed.sm),
      theme: parsed.th === 'autumn' ? 'autumn' : parsed.th === 'winter' ? 'winter' : fallback.theme,
      paused: false,
      githubRepo:
        typeof parsed.gr === 'string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(parsed.gr.trim())
          ? parsed.gr.trim()
          : fallback.githubRepo,
      autoUpdate: parsed.au === undefined ? fallback.autoUpdate : Boolean(parsed.au),
    };
  } catch {
    return fallback;
  }
}

export function buildShareUrl(config: SnowConfig, autoDownload: boolean): string {
  const token = encodeSnowConfig(config);
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('s', token);
  if (autoDownload) {
    url.searchParams.set('dl', '1');
  }
  return url.toString();
}

export function buildShareMessage(config: SnowConfig): string {
  const downloadUrl = buildShareUrl(config, true);
  return `Snowfall voor Windows 10/11 (sneeuw, pinguïns & sneeuwpop op je scherm):\n${downloadUrl}\n\nPak Snowfall-Windows.zip uit en open Snowfall.bat — hij start meteen op je scherm!`;
}
