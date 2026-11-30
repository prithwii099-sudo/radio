/**
 * Audio buffer loop-crossfading and RMS normalization utilities.
 */

export const DRIFT_DEPTH = 0.08; // +/- 8% organic volume drift
export const THUNDER_MIN_INTERVAL_MS = 40_000;
export const THUNDER_MAX_INTERVAL_MS = 90_000;

/**
 * Equal-power crossfade of the trailing `crossfadeSeconds` into the opening frames,
 * returning trimmed channels whose end wraps seamlessly to frame 0 without clicks.
 */
export function buildSeamlessLoopChannels(
  channels: Float32Array[],
  sampleRate: number,
  crossfadeSeconds = 2.5
): Float32Array[] {
  if (channels.length === 0) return [];
  const totalFrames = channels[0].length;
  const requestedFade = Math.round(Math.max(0, crossfadeSeconds) * sampleRate);
  const fadeFrames = Math.min(requestedFade, Math.floor(totalFrames / 3));

  if (fadeFrames < 16) {
    return channels.map((ch) => new Float32Array(ch));
  }

  const outLength = totalFrames - fadeFrames;
  return channels.map((src) => {
    const out = new Float32Array(outLength);
    out.set(src.subarray(0, outLength));

    for (let i = 0; i < fadeFrames; i++) {
      const progress = i / fadeFrames; // 0 -> 1
      const fadeInGain = Math.sin(progress * Math.PI * 0.5);
      const fadeOutGain = Math.cos(progress * Math.PI * 0.5);
      const headSample = src[i];
      const tailSample = src[outLength + i];
      out[i] = headSample * fadeInGain + tailSample * fadeOutGain;
    }

    return out;
  });
}

/**
 * Computes a safe RMS trim multiplier so quiet and hot field recordings sit evenly in the mix.
 */
export function computeRmsTrimGain(
  channels: Float32Array[],
  targetRms = 0.075,
  maxBoost = 4.2
): number {
  if (channels.length === 0 || channels[0].length === 0) return 1;

  const stride = Math.max(1, Math.floor(channels[0].length / 16_000));
  let sumSq = 0;
  let count = 0;

  for (const ch of channels) {
    for (let i = 0; i < ch.length; i += stride) {
      const s = ch[i];
      sumSq += s * s;
      count++;
    }
  }

  const rms = Math.sqrt(sumSq / Math.max(1, count));
  if (!Number.isFinite(rms) || rms < 1e-5) return 1;

  return Math.min(maxBoost, Math.max(0.25, targetRms / rms));
}

export function pickRandomStartOffset(durationSeconds: number, rng = Math.random): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0.5) return 0;
  const r = Math.min(0.999999, Math.max(0, rng()));
  return r * durationSeconds;
}

export function pickNextThunderDelayMs(rng = Math.random): number {
  const r = Math.min(1, Math.max(0, rng()));
  return Math.round(
    THUNDER_MIN_INTERVAL_MS + r * (THUNDER_MAX_INTERVAL_MS - THUNDER_MIN_INTERVAL_MS)
  );
}
