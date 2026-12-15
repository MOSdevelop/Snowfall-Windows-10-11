export type AppTheme = 'winter' | 'autumn';

export type FlakeShape = 'circle' | 'star' | 'geometric' | 'crystal' | 'pixel' | 'bokeh';

export type PresetId = 'gentle' | 'alpine' | 'blizzard' | 'crystal';

export type CursorMode = 'wake' | 'broom';

export type PenguinTimerMinutes = 0 | 10 | 15 | 20 | 30 | 60;

export interface SnowConfig {
  theme: AppTheme;
  snowEnabled: boolean;
  flakeCount: number;
  fallSpeed: number;
  windSpeed: number;
  turbulence: number;
  flakeSize: number;
  flakeShape: FlakeShape;
  mixedShapes: boolean;
  enabledShapes: FlakeShape[];
  accumulate: boolean;
  cursorWake: boolean;
  cursorMode: CursorMode;
  penguinTimerMinutes: PenguinTimerMinutes;
  penguinDuo: boolean;
  showSnowman: boolean;
  paused: boolean;
  githubRepo: string;
  autoUpdate: boolean;
}

export interface DesktopWindowState {
  id: 'notes' | 'weather' | 'audio';
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  zIndex: number;
}

export interface WallpaperOption {
  id: string;
  name: string;
  src: string;
  fallbackGradient: string;
}

export interface SnowTelemetry {
  activeFlakes: number;
  accumulatedMm: number;
  fps: number;
}

export type ExportFormat = 'installer' | 'bat' | 'exe-builder' | 'ps1';
