import {
  getMoodById,
  type FilterConfig,
  type MixerLayerId,
  type MixerLevels,
  type MoodAudioProfile,
  type MoodId,
  type RainLayerKey,
  type RainMix,
} from '../data/moods';

export const CROSSFADE_SECONDS = 1.5;
export const MOOD_CROSSFADE_SECONDS = 2.0;
export const LOOP_CROSSFADE_SECONDS = 2.0;
export const DRIFT_AMPLITUDE = 0.06; // +/- 6% organic drift on rain loops
export const PLAY_FADE_IN_SECONDS = 1.5;
export const PAUSE_FADE_OUT_SECONDS = 0.65;

export const RICKSHAW_MIN_INTERVAL_MS = 10_000;
export const RICKSHAW_MAX_INTERVAL_MS = 30_000;

export function clampGain(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/**
 * Logarithmic fader gain curve (-30 dB taper) mapped smoothly to [0, 1].
 * 0% returns exact 0 (silent); 100% returns 1.0; middle levels feel natural & balanced.
 */
export function sliderPercentToLogGain(percent: number): number {
  const norm = clampGain(percent / 100);
  if (norm <= 0) return 0;
  const minDb = -30;
  const db = (1 - norm) * minDb;
  const minLinear = Math.pow(10, minDb / 20);
  const rawLinear = Math.pow(10, db / 20);
  const adjusted = (rawLinear - minLinear) / (1 - minLinear);
  return clampGain(Number(adjusted.toFixed(4)));
}

/**
 * Computes interval in [10,000 ms, 30,000 ms] based on rickshaw frequency slider (1..100%).
 * Returns null when slider is 0% (silent).
 */
export function pickRickshawIntervalMs(percent: number, rng = Math.random): number | null {
  const level = clampPercent(percent);
  if (level <= 0) return null;

  const norm = level / 100; // 0.01..1.0
  // Higher percentage = shorter interval (more frequent passing rickshaws)
  const center = RICKSHAW_MAX_INTERVAL_MS - norm * (RICKSHAW_MAX_INTERVAL_MS - RICKSHAW_MIN_INTERVAL_MS);
  const jitter = (rng() * 2 - 1) * 3500;
  return Math.round(
    Math.min(RICKSHAW_MAX_INTERVAL_MS, Math.max(RICKSHAW_MIN_INTERVAL_MS, center + jitter))
  );
}

/**
 * +/- 1.5 semitone pitch variation around natural playbackRate 1.0.
 */
export function pickRickshawPitchRate(rng = Math.random): number {
  const r = Math.min(1, Math.max(0, rng()));
  const semitones = (r * 2 - 1) * 1.5;
  return Number(Math.pow(2, semitones / 12).toFixed(4));
}

/**
 * +/- 15% organic level variation around 1.0.
 */
export function pickRickshawVolumeMultiplier(rng = Math.random): number {
  const r = Math.min(1, Math.max(0, rng()));
  return Number((1 + (r * 2 - 1) * 0.15).toFixed(4));
}

export interface PanSweepSpec {
  startPan: number;
  endPan: number;
  durationSeconds: number;
}

/**
 * Sweeps stereo pan left-to-right or right-to-left over 2 to 3 seconds.
 */
export function pickRickshawPanSweep(rng = Math.random): PanSweepSpec {
  const leftToRight = rng() < 0.5;
  const durationSeconds = Number((2.0 + Math.min(1, Math.max(0, rng())) * 1.0).toFixed(3));
  return {
    startPan: leftToRight ? -0.85 : 0.85,
    endPan: leftToRight ? 0.85 : -0.85,
    durationSeconds,
  };
}

export function interpolateMixerLevels(
  from: MixerLevels,
  to: MixerLevels,
  progress: number
): MixerLevels {
  const t = clampGain(progress);
  const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const keys: MixerLayerId[] = [
    'seamlessRain',
    'tinRoof',
    'nightDownpour',
    'metalRoof',
    'rickshawBell',
  ];

  const out = {} as MixerLevels;
  for (const key of keys) {
    const startVal = clampPercent(from[key]);
    const endVal = clampPercent(to[key]);
    if (t <= 0) {
      out[key] = startVal;
    } else if (t >= 1) {
      out[key] = endVal;
    } else {
      out[key] = clampPercent(startVal + (endVal - startVal) * eased);
    }
  }
  return out;
}

export function getMixForMood(moodId: MoodId): RainMix {
  return { ...getMoodById(moodId).mix };
}

export function getAudioProfileForMood(moodId: MoodId): MoodAudioProfile {
  return { ...getMoodById(moodId).audioProfile };
}

export function formatFilterReadout(profile: MoodAudioProfile | FilterConfig): string {
  if ('label' in profile) {
    return profile.label;
  }
  const hz = profile.filterCutoffHz;
  const freq = hz >= 1000 ? `${(hz / 1000).toFixed(1)} KHZ` : `${Math.round(hz)} HZ`;
  return `${profile.filterTone} LPF ${freq}`;
}

export function interpolateMix(from: RainMix, to: RainMix, progress: number): RainMix {
  const t = clampGain(progress);
  const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const keys: RainLayerKey[] = ['softRain', 'heavyRain', 'distantThunder'];

  const out = {} as RainMix;
  for (const key of keys) {
    const startVal = clampGain(from[key]);
    const endVal = clampGain(to[key]);
    if (t <= 0) {
      out[key] = startVal;
    } else if (t >= 1) {
      out[key] = endVal;
    } else {
      out[key] = clampGain(Number((startVal + (endVal - startVal) * eased).toFixed(4)));
    }
  }
  return out;
}

export function formatMixSummary(mix: RainMix): string {
  const soft = Math.round(clampGain(mix.softRain) * 100);
  const heavy = Math.round(clampGain(mix.heavyRain) * 100);
  const thunder = Math.round(clampGain(mix.distantThunder) * 100);
  return `SOFT ${soft}% / HEAVY ${heavy}% / THUNDER ${thunder}%`;
}

export function computeWaveformBars(
  barCount: number,
  phase: number,
  mix: RainMix,
  isPlaying: boolean
): number[] {
  const count = Math.max(8, Math.floor(barCount));
  const energy = clampGain(mix.softRain * 0.4 + mix.heavyRain * 0.55 + mix.distantThunder * 0.35);
  const activeScale = isPlaying ? 0.35 + energy * 0.65 : 0.22;

  return Array.from({ length: count }, (_, idx) => {
    const x = idx / count;
    const harmonicA = Math.sin(x * Math.PI * 5 + phase * 1.4);
    const harmonicB = Math.cos(x * Math.PI * 11 - phase * 0.9);
    const envelope = Math.sin(x * Math.PI);
    const raw = (0.45 + 0.32 * harmonicA + 0.23 * harmonicB) * (0.35 + 0.65 * envelope);
    return Number(Math.min(1, Math.max(0.12, raw * activeScale)).toFixed(3));
  });
}
