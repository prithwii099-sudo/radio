import {
  DEFAULT_FILTER_CONFIG,
  DEFAULT_MIXER_LEVELS,
  MIXER_LAYERS,
  type FilterConfig,
  type MixerLayerId,
  type MixerLevels,
} from '../data/moods';
import { parseAiffPcm } from './aiffDecoder';
import { computeRmsTrimGain, pickRandomStartOffset } from './loopProcessor';
import {
  DRIFT_AMPLITUDE,
  LOOP_CROSSFADE_SECONDS,
  MOOD_CROSSFADE_SECONDS,
  PAUSE_FADE_OUT_SECONDS,
  PLAY_FADE_IN_SECONDS,
  clampPercent,
  pickRickshawIntervalMs,
  pickRickshawPanSweep,
  pickRickshawPitchRate,
  pickRickshawVolumeMultiplier,
  sliderPercentToLogGain,
} from './presets';

type RainLoopId = Exclude<MixerLayerId, 'rickshawBell'>;

interface DecodedClip {
  url: string;
  buffer: AudioBuffer;
  trimGain: number;
}

interface LoopDeckState {
  clips: DecodedClip[];
  layerGain: GainNode;
  driftGain: GainNode;
  lfos: OscillatorNode[];
  nextStartCtxTime: number;
  initialized: boolean;
  activeSources: Set<AudioBufferSourceNode>;
}

const CURVE_SAMPLES = 64;

function buildEqualPowerFadeInCurve(): Float32Array<ArrayBuffer> {
  const arr = new Float32Array(new ArrayBuffer(CURVE_SAMPLES * 4));
  for (let i = 0; i < CURVE_SAMPLES; i++) {
    arr[i] = Math.sin((i / (CURVE_SAMPLES - 1)) * Math.PI * 0.5);
  }
  return arr;
}

function buildEqualPowerFadeOutCurve(): Float32Array<ArrayBuffer> {
  const arr = new Float32Array(new ArrayBuffer(CURVE_SAMPLES * 4));
  for (let i = 0; i < CURVE_SAMPLES; i++) {
    arr[i] = Math.cos((i / (CURVE_SAMPLES - 1)) * Math.PI * 0.5);
  }
  return arr;
}

const FADE_IN_CURVE = buildEqualPowerFadeInCurve();
const FADE_OUT_CURVE = buildEqualPowerFadeOutCurve();

/**
 * Pure field-recording Web Audio engine:
 * - Zero sound synthesis: loads real .wav and .aiff field recordings only.
 * - Crossfades rain loop boundaries over 2s using two overlapping AudioBufferSourceNodes
 *   plus slow +/-6% organic volume drift.
 * - Triggers rickshaw bell as a random non-looped one-shot every 10-30s with
 *   +/-1.5 semitone pitch variation, +/-15% level variation, and a 2-3s stereo pan sweep.
 * - Logarithmic fader gain curves, per-mood low-pass/high-shelf filter chain,
 *   and gentle DynamicsCompressor limiter on the master output.
 */
export class RainAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private lowpassFilter: BiquadFilterNode | null = null;
  private highShelfFilter: BiquadFilterNode | null = null;
  private energyScratch: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));

  private loopTracks: Partial<Record<RainLoopId, LoopDeckState>> = {};
  private rickshawClips: DecodedClip[] = [];
  private rickshawGain: GainNode | null = null;
  private activeOneShots = new Set<AudioBufferSourceNode>();
  private activeOneShotGains = new Set<GainNode>();

  private loadingPromise: Promise<void> | null = null;
  private assetsLoaded = false;
  private abortController: AbortController | null = null;
  private warnedKeys = new Set<string>();

  private loadingListeners = new Set<(loading: boolean) => void>();
  private rickshawListeners = new Set<(durationMs: number) => void>();

  private lookaheadTimer: number | null = null;
  private rickshawTimer: number | null = null;
  private stopCleanupTimer: number | null = null;

  private isPlaying = false;
  private masterVolumePercent = 80;
  private levels: MixerLevels = { ...DEFAULT_MIXER_LEVELS };
  private filterConfig: FilterConfig = { ...DEFAULT_FILTER_CONFIG };

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    this.ctx = ctx;
    const now = ctx.currentTime;

    // Gentle compressor + post-compressor AnalyserNode for live UI waveform & rain reactivity
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-8, now);
    compressor.knee.setValueAtTime(14, now);
    compressor.ratio.setValueAtTime(4, now);
    compressor.attack.setValueAtTime(0.008, now);
    compressor.release.setValueAtTime(0.25, now);
    this.compressor = compressor;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.82;
    this.energyScratch = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));

    compressor.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(0, now);
    this.masterGain.connect(compressor);

    this.highShelfFilter = ctx.createBiquadFilter();
    this.highShelfFilter.type = 'highshelf';
    this.highShelfFilter.frequency.setValueAtTime(this.filterConfig.highShelfFreqHz, now);
    this.highShelfFilter.gain.setValueAtTime(this.filterConfig.highShelfGainDb, now);
    this.highShelfFilter.connect(this.masterGain);

    this.lowpassFilter = ctx.createBiquadFilter();
    this.lowpassFilter.type = 'lowpass';
    this.lowpassFilter.frequency.setValueAtTime(this.filterConfig.lowpassHz, now);
    this.lowpassFilter.Q.setValueAtTime(0.7, now);
    this.lowpassFilter.connect(this.highShelfFilter);

    // Build rain loop gain/drift buses
    const loopIds: RainLoopId[] = ['seamlessRain', 'tinRoof', 'nightDownpour', 'metalRoof'];
    loopIds.forEach((id, idx) => {
      const layerGain = ctx.createGain();
      layerGain.gain.setValueAtTime(sliderPercentToLogGain(this.levels[id]), now);

      const driftGain = ctx.createGain();
      driftGain.gain.setValueAtTime(1.0, now);

      // Slow organic +/-6% volume drift with slightly randomized coprime LFO frequencies
      const baseFreqs: [number, number][] = [
        [0.027, 0.043],
        [0.031, 0.053],
        [0.023, 0.039],
        [0.037, 0.059],
      ];
      const [fA, fB] = baseFreqs[idx];
      const lfoA = ctx.createOscillator();
      lfoA.type = 'sine';
      lfoA.frequency.setValueAtTime(fA * (0.9 + Math.random() * 0.2), now);
      const depthA = ctx.createGain();
      depthA.gain.setValueAtTime(DRIFT_AMPLITUDE * 0.6, now);
      lfoA.connect(depthA);
      depthA.connect(driftGain.gain);

      const lfoB = ctx.createOscillator();
      lfoB.type = 'sine';
      lfoB.frequency.setValueAtTime(fB * (0.9 + Math.random() * 0.2), now);
      const depthB = ctx.createGain();
      depthB.gain.setValueAtTime(DRIFT_AMPLITUDE * 0.4, now);
      lfoB.connect(depthB);
      depthB.connect(driftGain.gain);

      lfoA.start(now);
      lfoB.start(now);

      layerGain.connect(driftGain);
      if (id === 'metalRoof') {
        // Shape metalRoof with a warm low-mid drumming resonance distinct from bright tinRoof
        const bodyPeak = ctx.createBiquadFilter();
        bodyPeak.type = 'peaking';
        bodyPeak.frequency.setValueAtTime(480, now);
        bodyPeak.Q.setValueAtTime(1.2, now);
        bodyPeak.gain.setValueAtTime(5.5, now);

        const dampLp = ctx.createBiquadFilter();
        dampLp.type = 'lowpass';
        dampLp.frequency.setValueAtTime(2200, now);
        dampLp.Q.setValueAtTime(0.65, now);

        driftGain.connect(bodyPeak);
        bodyPeak.connect(dampLp);
        dampLp.connect(this.lowpassFilter!);
      } else {
        driftGain.connect(this.lowpassFilter!);
      }

      this.loopTracks[id] = {
        clips: [],
        layerGain,
        driftGain,
        lfos: [lfoA, lfoB],
        nextStartCtxTime: now,
        initialized: false,
        activeSources: new Set(),
      };
    });

    this.rickshawGain = ctx.createGain();
    this.rickshawGain.gain.setValueAtTime(sliderPercentToLogGain(this.levels.rickshawBell), now);
    this.rickshawGain.connect(this.lowpassFilter);

    return ctx;
  }

  private warnMissingOnce(key: string, message: string): void {
    if (this.warnedKeys.has(key)) return;
    this.warnedKeys.add(key);
    console.warn(message);
  }

  private pcmToAudioBuffer(
    ctx: AudioContext,
    channelData: Float32Array[],
    sampleRate: number
  ): AudioBuffer {
    try {
      const buf = ctx.createBuffer(channelData.length, channelData[0].length, sampleRate);
      channelData.forEach((ch, idx) => {
        buf.getChannelData(idx).set(ch);
      });
      return buf;
    } catch {
      const ratio = sampleRate > 48000 ? 2 : 1;
      const targetRate = Math.round(sampleRate / ratio);
      const targetLen = Math.floor(channelData[0].length / ratio);
      const buf = ctx.createBuffer(channelData.length, targetLen, targetRate);
      channelData.forEach((ch, idx) => {
        const dest = buf.getChannelData(idx);
        for (let i = 0; i < targetLen; i++) {
          dest[i] = ch[i * ratio];
        }
      });
      return buf;
    }
  }

  private async fetchAndDecodeClip(
    ctx: AudioContext,
    layerId: MixerLayerId,
    url: string,
    signal: AbortSignal
  ): Promise<DecodedClip | null> {
    const isAiff = url.toLowerCase().endsWith('.aiff') || url.toLowerCase().endsWith('.aif');
    const candidates = isAiff ? [url, '/api/audio/rickshaw'] : [url];

    for (const targetUrl of candidates) {
      try {
        const res = await fetch(targetUrl, { signal });
        const contentType = res.headers.get('content-type') ?? '';
        if (!res.ok || contentType.includes('text/html')) {
          continue;
        }

        const arrayBuf = await res.arrayBuffer();
        if (signal.aborted || this.ctx !== ctx) return null;

        let buffer: AudioBuffer;
        if (isAiff || res.headers.get('x-audio-format') === 'aiff') {
          const decoded = parseAiffPcm(arrayBuf);
          buffer = this.pcmToAudioBuffer(ctx, decoded.channelData, decoded.sampleRate);
        } else {
          buffer = await ctx.decodeAudioData(arrayBuf.slice(0));
        }

        const channels: Float32Array[] = [];
        for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
          channels.push(buffer.getChannelData(ch));
        }
        const trimGain = computeRmsTrimGain(channels, 0.085, 4.2);

        return { url, buffer, trimGain };
      } catch {
        if (signal.aborted) return null;
      }
    }

    if (!signal.aborted) {
      this.warnMissingOnce(
        `${layerId}:${url}`,
        `[RainRadio] Audio file missing or unreadable for "${layerId}": ${url}`
      );
    }
    return null;
  }

  private emitLoading(loading: boolean): void {
    for (const cb of this.loadingListeners) cb(loading);
  }

  private async loadRealAudioAssets(ctx: AudioContext): Promise<void> {
    if (this.loadingPromise) return this.loadingPromise;

    this.abortController = new AbortController();
    const signal = this.abortController.signal;
    this.emitLoading(true);

    this.loadingPromise = (async () => {
      try {
        // Check server manifest so absent optional files emit clean console.warn without HTTP 404 errors
        let manifestLayers: Record<string, string[]> | null = null;
        let manifestMissing: Record<string, string[]> | null = null;

        try {
          const mRes = await fetch('/api/audio-manifest', { signal });
          if (mRes.ok && (mRes.headers.get('content-type') ?? '').includes('application/json')) {
            const data = (await mRes.json()) as {
              layers?: Record<string, string[]>;
              missing?: Record<string, string[]>;
            };
            manifestLayers = data.layers ?? null;
            manifestMissing = data.missing ?? null;
          }
        } catch {
          // Static-host fallback: probe configured layer URLs directly
        }

        if (signal.aborted || this.ctx !== ctx) return;

        if (manifestMissing) {
          for (const [layerId, missingUrls] of Object.entries(manifestMissing)) {
            for (const url of missingUrls) {
              this.warnMissingOnce(
                `${layerId}:${url}`,
                `[RainRadio] Optional audio file missing for "${layerId}": ${url}`
              );
            }
          }
        }

        const loadJobs = MIXER_LAYERS.map(async (layer) => {
          const urlsToLoad = manifestLayers ? (manifestLayers[layer.id] ?? []) : layer.urls;
          if (urlsToLoad.length === 0) return;

          for (const url of urlsToLoad) {
            const clip = await this.fetchAndDecodeClip(ctx, layer.id, url, signal);
            if (!clip || signal.aborted || this.ctx !== ctx) continue;

            if (layer.kind === 'oneshot') {
              this.rickshawClips.push(clip);
              if (this.isPlaying && this.levels.rickshawBell > 0 && this.rickshawTimer === null) {
                this.scheduleNextRickshaw(ctx, true);
              }
            } else {
              const track = this.loopTracks[layer.id as RainLoopId];
              if (track) {
                track.clips.push(clip);
                if (this.isPlaying) {
                  this.pumpLoopTrack(ctx, track);
                }
              }
            }
          }
        });

        await Promise.all(loadJobs);
        if (!signal.aborted && this.ctx === ctx) {
          this.assetsLoaded = true;
        }
      } finally {
        this.emitLoading(false);
      }
    })();

    return this.loadingPromise;
  }

  /**
   * Schedules overlapping AudioBufferSourceNodes for seamless 2-second loop crossfades
   * with no audio gaps, no clicks, and a randomized initial offset.
   */
  private pumpLoopTrack(ctx: AudioContext, track: LoopDeckState): void {
    if (!this.isPlaying || track.clips.length === 0) return;

    const clip = track.clips[0];
    const dur = clip.buffer.duration;
    const fade = Math.min(LOOP_CROSSFADE_SECONDS, dur * 0.25);
    const lookaheadUntil = ctx.currentTime + 4.0;

    if (!track.initialized) {
      track.initialized = true;
      // Start at a random position in the recording (leaving enough headroom for the 2s crossfade)
      const maxOffset = Math.max(0, dur - fade - 3.0);
      const randomOffset = pickRandomStartOffset(maxOffset);
      const firstPlayDur = Math.max(fade + 0.5, dur - randomOffset);
      const startTime = ctx.currentTime + 0.04;

      this.scheduleSingleDeck(ctx, track, clip, startTime, randomOffset, firstPlayDur, fade, 0.12);
      track.nextStartCtxTime = startTime + firstPlayDur - fade;
    }

    while (track.nextStartCtxTime < lookaheadUntil) {
      const startTime = Math.max(ctx.currentTime + 0.02, track.nextStartCtxTime);
      this.scheduleSingleDeck(ctx, track, clip, startTime, 0, dur, fade, fade);
      track.nextStartCtxTime = startTime + dur - fade;
    }
  }

  private scheduleSingleDeck(
    ctx: AudioContext,
    track: LoopDeckState,
    clip: DecodedClip,
    startTime: number,
    offset: number,
    duration: number,
    fadeOutDuration: number,
    fadeInDuration: number
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = clip.buffer;

    const deckGain = ctx.createGain();
    const peak = clip.trimGain;

    // Schedule equal-power fade-in and fade-out curves separated by flat hold
    const fadeInEnd = startTime + Math.min(fadeInDuration, duration * 0.45);
    const fadeOutStart = Math.max(fadeInEnd + 0.02, startTime + duration - fadeOutDuration);
    const stopTime = startTime + duration;

    deckGain.gain.setValueAtTime(0, startTime);
    if (fadeInDuration > 0.2) {
      deckGain.gain.setValueCurveAtTime(
        FADE_IN_CURVE.map((v) => v * peak),
        startTime,
        Math.max(0.05, fadeInEnd - startTime)
      );
    } else {
      deckGain.gain.linearRampToValueAtTime(peak, fadeInEnd);
    }

    deckGain.gain.setValueAtTime(peak, fadeOutStart);
    deckGain.gain.setValueCurveAtTime(
      FADE_OUT_CURVE.map((v) => v * peak),
      fadeOutStart,
      Math.max(0.05, stopTime - fadeOutStart)
    );

    src.connect(deckGain);
    deckGain.connect(track.layerGain);

    track.activeSources.add(src);
    src.onended = () => {
      track.activeSources.delete(src);
    };

    src.start(startTime, offset, duration);
    src.stop(stopTime + 0.05);
  }

  private startLoopScheduler(ctx: AudioContext): void {
    if (this.lookaheadTimer !== null) {
      window.clearInterval(this.lookaheadTimer);
    }

    const tick = () => {
      if (!this.isPlaying || this.ctx !== ctx) return;
      for (const track of Object.values(this.loopTracks)) {
        if (track) this.pumpLoopTrack(ctx, track);
      }
    };

    tick();
    this.lookaheadTimer = window.setInterval(tick, 250);
  }

  private stopActiveLoopSources(): void {
    if (this.lookaheadTimer !== null) {
      window.clearInterval(this.lookaheadTimer);
      this.lookaheadTimer = null;
    }

    for (const track of Object.values(this.loopTracks)) {
      if (!track) continue;
      for (const src of track.activeSources) {
        try {
          src.stop();
        } catch {
          // Ignore already stopped
        }
      }
      track.activeSources.clear();
      track.initialized = false;
    }
  }

  private scheduleNextRickshaw(ctx: AudioContext, initialCue = false): void {
    if (this.rickshawTimer !== null) {
      window.clearTimeout(this.rickshawTimer);
      this.rickshawTimer = null;
    }
    if (!this.isPlaying || this.levels.rickshawBell <= 0 || this.rickshawClips.length === 0) {
      return;
    }

    const baseDelay = pickRickshawIntervalMs(this.levels.rickshawBell);
    if (baseDelay === null) return;

    const delayMs = initialCue ? Math.round(Math.min(9500, baseDelay * 0.45)) : baseDelay;

    this.rickshawTimer = window.setTimeout(() => {
      this.rickshawTimer = null;
      if (!this.isPlaying || this.ctx !== ctx || this.levels.rickshawBell <= 0) return;
      this.triggerRickshawOneShot(ctx);
      this.scheduleNextRickshaw(ctx, false);
    }, delayMs);
  }

  private triggerRickshawOneShot(ctx: AudioContext): void {
    if (!this.rickshawGain || this.rickshawClips.length === 0) return;

    const clip = this.rickshawClips[Math.floor(Math.random() * this.rickshawClips.length)];
    const pitchRate = pickRickshawPitchRate();
    const volVariation = pickRickshawVolumeMultiplier();
    const sweep = pickRickshawPanSweep();

    const clipDur = clip.buffer.duration;
    // Play a natural 4.2s-6.5s passing slice centered on random offset
    const excerptDur = Math.min(clipDur, Math.max(sweep.durationSeconds + 1.4, 4.5 + Math.random() * 2.0));
    const maxStart = Math.max(0, clipDur - excerptDur);
    const startOffset = Math.random() * maxStart;
    const realDuration = excerptDur / pitchRate;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = clip.buffer;
    src.playbackRate.setValueAtTime(pitchRate, now);

    const oneShotEnv = ctx.createGain();
    const peakGain = clip.trimGain * volVariation * 0.72;
    const fadeInSec = Math.min(0.85, realDuration * 0.25);
    const fadeOutSec = Math.min(1.15, realDuration * 0.3);

    oneShotEnv.gain.setValueAtTime(0, now);
    oneShotEnv.gain.linearRampToValueAtTime(peakGain, now + fadeInSec);
    oneShotEnv.gain.setValueAtTime(peakGain, Math.max(now + fadeInSec, now + realDuration - fadeOutSec));
    oneShotEnv.gain.linearRampToValueAtTime(0, now + realDuration);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(sweep.startPan, now);
    panner.pan.linearRampToValueAtTime(sweep.endPan, now + Math.min(realDuration, sweep.durationSeconds));

    src.connect(oneShotEnv);
    oneShotEnv.connect(panner);
    panner.connect(this.rickshawGain);

    this.activeOneShots.add(src);
    this.activeOneShotGains.add(oneShotEnv);
    src.onended = () => {
      this.activeOneShots.delete(src);
      this.activeOneShotGains.delete(oneShotEnv);
    };

    src.start(now, startOffset, excerptDur);
    src.stop(now + realDuration + 0.05);

    const flashMs = Math.round(sweep.durationSeconds * 1000);
    for (const cb of this.rickshawListeners) cb(flashMs);
  }

  private unlockMobileAudio(ctx: AudioContext): void {
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Already unlocked
    }
  }

  public async play(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;

    if (this.stopCleanupTimer !== null) {
      window.clearTimeout(this.stopCleanupTimer);
      this.stopCleanupTimer = null;
    }

    if (ctx.state === 'suspended') {
      this.unlockMobileAudio(ctx);
      await ctx.resume();
    }

    this.isPlaying = true;

    void this.loadRealAudioAssets(ctx);
    this.startLoopScheduler(ctx);

    if (this.levels.rickshawBell > 0 && this.rickshawClips.length > 0 && this.rickshawTimer === null) {
      this.scheduleNextRickshaw(ctx, true);
    }

    const now = ctx.currentTime;
    const targetMaster = sliderPercentToLogGain(this.masterVolumePercent);
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(targetMaster, now + PLAY_FADE_IN_SECONDS);

    return true;
  }

  public pause(): void {
    this.isPlaying = false;
    if (this.rickshawTimer !== null) {
      window.clearTimeout(this.rickshawTimer);
      this.rickshawTimer = null;
    }

    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(0, now + PAUSE_FADE_OUT_SECONDS);

    if (this.stopCleanupTimer !== null) {
      window.clearTimeout(this.stopCleanupTimer);
    }
    this.stopCleanupTimer = window.setTimeout(() => {
      if (!this.isPlaying && this.ctx) {
        this.stopActiveLoopSources();
        for (const src of this.activeOneShots) {
          try {
            src.stop();
          } catch {
            // Ignore
          }
        }
        this.activeOneShots.clear();
        this.activeOneShotGains.clear();
        if (this.ctx.state === 'running') {
          void this.ctx.suspend().catch(() => undefined);
        }
      }
    }, Math.round(PAUSE_FADE_OUT_SECONDS * 1000) + 60);
  }

  public setMasterVolumePercent(percent: number): void {
    this.masterVolumePercent = clampPercent(percent);
    if (!this.ctx || !this.masterGain || !this.isPlaying) return;

    const now = this.ctx.currentTime;
    const target = sliderPercentToLogGain(this.masterVolumePercent);
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(target, now + 0.08);
  }

  public setLayerLevel(layerId: MixerLayerId, percent: number, rampSeconds = 0.08): void {
    const cleanPercent = clampPercent(percent);
    const prevPercent = this.levels[layerId];
    this.levels[layerId] = cleanPercent;

    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const end = now + Math.max(0.03, rampSeconds);
    const targetGain = sliderPercentToLogGain(cleanPercent);

    if (layerId === 'rickshawBell') {
      if (this.rickshawGain) {
        this.rickshawGain.gain.cancelScheduledValues(now);
        this.rickshawGain.gain.setValueAtTime(this.rickshawGain.gain.value, now);
        this.rickshawGain.gain.linearRampToValueAtTime(targetGain, end);
      }

      if (cleanPercent === 0) {
        if (this.rickshawTimer !== null) {
          window.clearTimeout(this.rickshawTimer);
          this.rickshawTimer = null;
        }
        for (const g of this.activeOneShotGains) {
          g.gain.cancelScheduledValues(now);
          g.gain.setValueAtTime(g.gain.value, now);
          g.gain.linearRampToValueAtTime(0, now + 0.2);
        }
      } else if (prevPercent === 0 && this.isPlaying && this.rickshawTimer === null) {
        this.scheduleNextRickshaw(this.ctx, true);
      }
      return;
    }

    const track = this.loopTracks[layerId];
    if (track) {
      track.layerGain.gain.cancelScheduledValues(now);
      track.layerGain.gain.setValueAtTime(track.layerGain.gain.value, now);
      track.layerGain.gain.linearRampToValueAtTime(targetGain, end);
    }
  }

  public crossfadeToPreset(
    targetLevels: MixerLevels,
    targetFilter: FilterConfig,
    durationSeconds = MOOD_CROSSFADE_SECONDS
  ): void {
    const ids: MixerLayerId[] = [
      'seamlessRain',
      'tinRoof',
      'nightDownpour',
      'metalRoof',
      'rickshawBell',
    ];
    for (const id of ids) {
      this.setLayerLevel(id, targetLevels[id], durationSeconds);
    }

    this.filterConfig = { ...targetFilter };
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const end = now + Math.max(0.1, durationSeconds);

    if (this.lowpassFilter) {
      const currFreq = Math.max(80, this.lowpassFilter.frequency.value);
      const targetFreq = Math.max(80, targetFilter.lowpassHz);
      this.lowpassFilter.frequency.cancelScheduledValues(now);
      this.lowpassFilter.frequency.setValueAtTime(currFreq, now);
      this.lowpassFilter.frequency.exponentialRampToValueAtTime(targetFreq, end);
    }

    if (this.highShelfFilter) {
      this.highShelfFilter.frequency.cancelScheduledValues(now);
      this.highShelfFilter.frequency.setValueAtTime(this.highShelfFilter.frequency.value, now);
      this.highShelfFilter.frequency.exponentialRampToValueAtTime(
        Math.max(120, targetFilter.highShelfFreqHz),
        end
      );

      this.highShelfFilter.gain.cancelScheduledValues(now);
      this.highShelfFilter.gain.setValueAtTime(this.highShelfFilter.gain.value, now);
      this.highShelfFilter.gain.linearRampToValueAtTime(targetFilter.highShelfGainDb, end);
    }
  }

  public onLoadingChange(cb: (loading: boolean) => void): () => void {
    this.loadingListeners.add(cb);
    cb(!this.assetsLoaded && this.loadingPromise !== null);
    return () => {
      this.loadingListeners.delete(cb);
    };
  }

  public onRickshawPass(cb: (durationMs: number) => void): () => void {
    this.rickshawListeners.add(cb);
    return () => {
      this.rickshawListeners.delete(cb);
    };
  }

  public getTimeDomainData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPlaying) return false;
    this.analyser.getByteTimeDomainData(target);
    return true;
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPlaying) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  /**
   * Computes normalized live RMS energy [0..1] from AnalyserNode for rain reactivity.
   */
  public getAudioEnergy(): number {
    if (!this.analyser || !this.isPlaying) return 0;
    this.analyser.getByteTimeDomainData(this.energyScratch);
    let sumSq = 0;
    for (let i = 0; i < this.energyScratch.length; i++) {
      const centered = (this.energyScratch[i] - 128) / 128;
      sumSq += centered * centered;
    }
    const rms = Math.sqrt(sumSq / this.energyScratch.length);
    return Math.min(1, Math.max(0, rms * 4.5));
  }

  public fadeOutForSleepTimer(fadeSeconds = 4.0): void {
    if (!this.isPlaying) return;
    if (!this.ctx || !this.masterGain) {
      this.pause();
      return;
    }
    const now = this.ctx.currentTime;
    const dur = Math.max(0.5, fadeSeconds);
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(0, now + dur);

    if (this.stopCleanupTimer !== null) {
      window.clearTimeout(this.stopCleanupTimer);
    }
    this.isPlaying = false;
    if (this.rickshawTimer !== null) {
      window.clearTimeout(this.rickshawTimer);
      this.rickshawTimer = null;
    }
    this.stopCleanupTimer = window.setTimeout(() => {
      if (!this.isPlaying && this.ctx) {
        this.stopActiveLoopSources();
        if (this.ctx.state === 'running') {
          void this.ctx.suspend().catch(() => undefined);
        }
      }
    }, Math.round(dur * 1000) + 80);
  }

  /**
   * Study break fade: ramps rain smoothly down to quiet over 5s while keeping loops intact
   * so returning to focus fades back seamlessly.
   */
  public fadeToQuietForBreak(fadeSeconds = 5.0): void {
    if (!this.ctx || !this.masterGain || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    const dur = Math.max(0.5, fadeSeconds);
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(0, now + dur);

    if (this.rickshawTimer !== null) {
      window.clearTimeout(this.rickshawTimer);
      this.rickshawTimer = null;
    }
  }

  /**
   * Study focus resume: fades rain gently back up from quiet break to active master volume.
   */
  public fadeBackFromBreak(fadeSeconds = 3.5): void {
    if (!this.ctx || !this.masterGain || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    const dur = Math.max(0.5, fadeSeconds);
    const target = sliderPercentToLogGain(this.masterVolumePercent);
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(target, now + dur);

    if (this.levels.rickshawBell > 0 && this.rickshawClips.length > 0 && this.rickshawTimer === null) {
      this.scheduleNextRickshaw(this.ctx, true);
    }
  }

  /**
   * Softly plays a real recorded rickshaw bell chime to mark Study focus/break transitions.
   */
  public playTransitionBell(): void {
    if (!this.ctx || !this.compressor || this.rickshawClips.length === 0) return;
    const ctx = this.ctx;
    const clip = this.rickshawClips[0];
    const clipDur = clip.buffer.duration;
    const excerptDur = Math.min(clipDur, 3.2);
    const startOffset = Math.min(Math.max(0, clipDur - excerptDur), clipDur * 0.25);

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = clip.buffer;

    const bellEnv = ctx.createGain();
    const peak = Math.min(0.42, clip.trimGain * 0.45);
    bellEnv.gain.setValueAtTime(0, now);
    bellEnv.gain.linearRampToValueAtTime(peak, now + 0.35);
    bellEnv.gain.setValueAtTime(peak, Math.max(now + 0.35, now + excerptDur - 1.1));
    bellEnv.gain.linearRampToValueAtTime(0, now + excerptDur);

    src.connect(bellEnv);
    bellEnv.connect(this.compressor);

    this.activeOneShots.add(src);
    this.activeOneShotGains.add(bellEnv);
    src.onended = () => {
      this.activeOneShots.delete(src);
      this.activeOneShotGains.delete(bellEnv);
    };

    src.start(now, startOffset, excerptDur);
    src.stop(now + excerptDur + 0.05);
  }

  public dispose(): void {
    this.isPlaying = false;
    this.loadingListeners.clear();
    this.rickshawListeners.clear();
    if (this.stopCleanupTimer !== null) {
      window.clearTimeout(this.stopCleanupTimer);
      this.stopCleanupTimer = null;
    }
    if (this.rickshawTimer !== null) {
      window.clearTimeout(this.rickshawTimer);
      this.rickshawTimer = null;
    }
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    this.stopActiveLoopSources();

    for (const track of Object.values(this.loopTracks)) {
      if (!track) continue;
      for (const lfo of track.lfos) {
        try {
          lfo.stop();
        } catch {
          // Ignore
        }
      }
    }
    this.loopTracks = {};

    for (const src of this.activeOneShots) {
      try {
        src.stop();
      } catch {
        // Ignore
      }
    }
    this.activeOneShots.clear();
    this.activeOneShotGains.clear();

    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}
