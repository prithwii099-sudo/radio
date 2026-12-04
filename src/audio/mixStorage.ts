import {
  DEFAULT_CHANNEL_SOURCES,
  getListenPresetById,
  type ChannelSources,
  type MixerLayerId,
  type MixerLevels,
  type MoodId,
} from '../data/moods';
import { findSoundById, findSoundByShareCode, getSoundById } from '../data/soundLibrary';
import { clampPercent } from './presets';

export type PresetSelection = MoodId | 'custom';

export interface SavedMixState {
  levels: MixerLevels;
  masterVolumePercent: number;
  preset: PresetSelection;
  sources?: ChannelSources;
}

const STORAGE_KEY_V2 = 'rain_radio_last_mix_v2';
const STORAGE_KEY_V1 = 'rain_radio_last_mix_v1';

const CHANNEL_ORDER: MixerLayerId[] = [
  'seamlessRain',
  'tinRoof',
  'nightDownpour',
  'metalRoof',
  'rickshawBell',
];

function isValidPreset(val: string | undefined): val is PresetSelection {
  return val === 'nostalgic' || val === 'lonely' || val === 'hopeful' || val === 'custom';
}

export function normalizeChannelSources(
  raw?: Partial<Record<MixerLayerId, string>> | null,
  fallbackPreset: PresetSelection = 'custom'
): ChannelSources {
  const base =
    fallbackPreset !== 'custom'
      ? getListenPresetById(fallbackPreset).sources
      : DEFAULT_CHANNEL_SOURCES;

  return {
    seamlessRain: findSoundById(raw?.seamlessRain ?? '')?.id ?? base.seamlessRain,
    tinRoof: findSoundById(raw?.tinRoof ?? '')?.id ?? base.tinRoof,
    nightDownpour: findSoundById(raw?.nightDownpour ?? '')?.id ?? base.nightDownpour,
    metalRoof: findSoundById(raw?.metalRoof ?? '')?.id ?? base.metalRoof,
    rickshawBell: findSoundById(raw?.rickshawBell ?? '')?.id ?? base.rickshawBell,
  };
}

function sourcesMatchDefaults(sources: ChannelSources): boolean {
  return CHANNEL_ORDER.every((id) => sources[id] === DEFAULT_CHANNEL_SOURCES[id]);
}

/**
 * Encodes current mixer sliders, master volume, preset, and optional custom channel sounds
 * into a compact URL hash (#mix=...).
 * Backwards-compatible: omits `~sources` if all 5 channels match legacy defaults.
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

  const baseHash = `#mix=${parts.join('.')}`;
  if (!state.sources) return baseHash;

  const normalized = normalizeChannelSources(state.sources, state.preset);
  if (sourcesMatchDefaults(normalized)) {
    return baseHash;
  }

  const codes = CHANNEL_ORDER.map((id) => getSoundById(normalized[id]).shareCode);
  return `${baseHash}~${codes.join('.')}`;
}

/**
 * Parses a URL hash produced by encodeMixHash (supports both v1 and v2 ~codes suffix).
 * Returns null if absent or invalid.
 */
export function decodeMixHash(hash: string): SavedMixState | null {
  if (!hash || !hash.includes('mix=')) return null;
  const cleaned = hash.replace(/^#/, '');
  const pair = cleaned.split('&').find((p) => p.startsWith('mix='));
  if (!pair) return null;

  const raw = pair.slice(4);
  const [levelsRaw, sourcesRaw] = raw.split('~');
  const segs = (levelsRaw ?? '').split('.');
  if (segs.length < 6) return null;

  const nums = segs.slice(0, 6).map((s) => Number(s));
  if (nums.some((n) => !Number.isFinite(n))) return null;

  const presetRaw = segs[6];
  const preset: PresetSelection = isValidPreset(presetRaw) ? presetRaw : 'custom';

  const result: SavedMixState = {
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

  if (sourcesRaw) {
    const codeSegs = sourcesRaw.split('.');
    if (codeSegs.length === 5) {
      const base =
        preset !== 'custom' ? getListenPresetById(preset).sources : DEFAULT_CHANNEL_SOURCES;
      result.sources = {
        seamlessRain: findSoundByShareCode(codeSegs[0])?.id ?? base.seamlessRain,
        tinRoof: findSoundByShareCode(codeSegs[1])?.id ?? base.tinRoof,
        nightDownpour: findSoundByShareCode(codeSegs[2])?.id ?? base.nightDownpour,
        metalRoof: findSoundByShareCode(codeSegs[3])?.id ?? base.metalRoof,
        rickshawBell: findSoundByShareCode(codeSegs[4])?.id ?? base.rickshawBell,
      };
    }
  }

  return result;
}

export function loadMixFromStorage(): SavedMixState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY_V2) ??
      window.localStorage.getItem(STORAGE_KEY_V1);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedMixState>;
    if (!parsed || !parsed.levels) return null;
    const preset: PresetSelection = isValidPreset(parsed.preset) ? parsed.preset : 'custom';
    return {
      levels: {
        seamlessRain: clampPercent(parsed.levels.seamlessRain),
        tinRoof: clampPercent(parsed.levels.tinRoof),
        nightDownpour: clampPercent(parsed.levels.nightDownpour),
        metalRoof: clampPercent(parsed.levels.metalRoof),
        rickshawBell: clampPercent(parsed.levels.rickshawBell),
      },
      masterVolumePercent: clampPercent(parsed.masterVolumePercent ?? 80),
      preset,
      sources: parsed.sources ? normalizeChannelSources(parsed.sources, preset) : undefined,
    };
  } catch {
    return null;
  }
}

export function saveMixToStorage(state: SavedMixState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
