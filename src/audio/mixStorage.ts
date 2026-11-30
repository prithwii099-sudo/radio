import type { MixerLevels, MoodId } from '../data/moods';
import { clampPercent } from './presets';

export type PresetSelection = MoodId | 'custom';

export interface SavedMixState {
  levels: MixerLevels;
  masterVolumePercent: number;
  preset: PresetSelection;
}

const STORAGE_KEY = 'rain_radio_last_mix_v1';

function isValidPreset(val: string | undefined): val is PresetSelection {
  return val === 'nostalgic' || val === 'lonely' || val === 'hopeful' || val === 'custom';
}

/**
 * Encodes current mixer sliders, master volume, and preset into a compact URL hash (#mix=...).
 */
export function encodeMixHash(state: SavedMixState): string {
  const parts = [
    clampPercent(state.levels.seamlessRain),
    clampPercent(state.levels.tinRoof),
    clampPercent(state.levels.nightDownpour),
    clampPercent(state.levels.metalRoof),
    clampPercent(state.levels.rickshawBell),
    clampPercent(state.masterVolumePercent),
    isValidPreset(state.preset) ? state.preset : 'custom',
  ];
  return `#mix=${parts.join('.')}`;
}

/**
 * Parses a URL hash produced by encodeMixHash. Returns null if absent or invalid.
 */
export function decodeMixHash(hash: string): SavedMixState | null {
  if (!hash || !hash.includes('mix=')) return null;
  const cleaned = hash.replace(/^#/, '');
  const pair = cleaned.split('&').find((p) => p.startsWith('mix='));
  if (!pair) return null;

  const raw = pair.slice(4);
  const segs = raw.split('.');
  if (segs.length < 6) return null;

  const nums = segs.slice(0, 6).map((s) => Number(s));
  if (nums.some((n) => !Number.isFinite(n))) return null;

  const presetRaw = segs[6];
  const preset: PresetSelection = isValidPreset(presetRaw) ? presetRaw : 'custom';

  return {
    levels: {
      seamlessRain: clampPercent(nums[0]),
      tinRoof: clampPercent(nums[1]),
      nightDownpour: clampPercent(nums[2]),
      metalRoof: clampPercent(nums[3]),
      rickshawBell: clampPercent(nums[4]),
    },
    masterVolumePercent: clampPercent(nums[5]),
    preset,
  };
}

export function loadMixFromStorage(): SavedMixState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedMixState>;
    if (!parsed || !parsed.levels) return null;
    return {
      levels: {
        seamlessRain: clampPercent(parsed.levels.seamlessRain),
        tinRoof: clampPercent(parsed.levels.tinRoof),
        nightDownpour: clampPercent(parsed.levels.nightDownpour),
        metalRoof: clampPercent(parsed.levels.metalRoof),
        rickshawBell: clampPercent(parsed.levels.rickshawBell),
      },
      masterVolumePercent: clampPercent(parsed.masterVolumePercent ?? 80),
      preset: isValidPreset(parsed.preset) ? parsed.preset : 'custom',
    };
  } catch {
    return null;
  }
}

export function saveMixToStorage(state: SavedMixState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
