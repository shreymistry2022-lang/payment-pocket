import { UserSettings } from '../types/finance';

export interface ColorwayPreset {
  id: UserSettings['colorway'];
  label: string;
  primary: string;
  primaryStrong: string;
  bgLight: string;
  surfaceAltLight: string;
  lineLight: string;
}

export const COLORWAY_PRESETS: ColorwayPreset[] = [
  {
    id: 'seafoam',
    label: 'Seafoam & Sage',
    primary: '#3aa88e',
    primaryStrong: '#1e7e68',
    bgLight: '#e6f0ec',
    surfaceAltLight: '#d5eae1',
    lineLight: '#b3d4c6',
  },
  {
    id: 'sunset',
    label: 'Sunset Peach',
    primary: '#d97b54',
    primaryStrong: '#b55632',
    bgLight: '#f6ede8',
    surfaceAltLight: '#eddcd3',
    lineLight: '#d9bfb2',
  },
  {
    id: 'iris',
    label: 'Iris Blue',
    primary: '#4b7ec9',
    primaryStrong: '#2c5ba0',
    bgLight: '#e9eff6',
    surfaceAltLight: '#d7e2f0',
    lineLight: '#b5c7df',
  },
  {
    id: 'honey',
    label: 'Warm Honey',
    primary: '#c98e2b',
    primaryStrong: '#9b6a15',
    bgLight: '#f5f0e2',
    surfaceAltLight: '#ebe1c8',
    lineLight: '#d6c69f',
  },
  {
    id: 'berry',
    label: 'Berry Lilac',
    primary: '#8f5fa8',
    primaryStrong: '#6c4084',
    bgLight: '#f0ebf4',
    surfaceAltLight: '#e2d7ea',
    lineLight: '#c8b6d6',
  },
];

export function applyTheme(settings: UserSettings): void {
  const root = document.documentElement;
  const prefersDark =
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark =
    settings.themeMode === 'dark' ||
    (settings.themeMode === 'system' && prefersDark);

  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  if (settings.colorway === 'custom' && settings.customPrimaryColor) {
    root.style.setProperty('--primary', settings.customPrimaryColor);
    root.style.setProperty('--primary-strong', settings.customPrimaryColor);
    if (!isDark) {
      root.style.removeProperty('--bg');
      root.style.removeProperty('--surface-alt');
      root.style.removeProperty('--line');
    }
    return;
  }

  const preset =
    COLORWAY_PRESETS.find((c) => c.id === settings.colorway) ??
    COLORWAY_PRESETS[0];

  root.style.setProperty('--primary', preset.primary);
  root.style.setProperty('--primary-strong', preset.primaryStrong);

  if (!isDark) {
    root.style.setProperty('--bg', preset.bgLight);
    root.style.setProperty('--surface-alt', preset.surfaceAltLight);
    root.style.setProperty('--line', preset.lineLight);
  } else {
    root.style.removeProperty('--bg');
    root.style.removeProperty('--surface-alt');
    root.style.removeProperty('--line');
  }
}
