import {
  DEFAULT_CHANNEL_SOURCES,
  DEFAULT_FILTER_CONFIG,
  DEFAULT_MIXER_LEVELS,
  MIXER_LAYERS,
  type ChannelSources,
  type FilterConfig,
  type MixerLayerId,
  type MixerLevels,
} from '../data/moods';
import { getSoundById, type SoundEntry, type SoundId } from '../data/soundLibrary';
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

const CHANNEL_ORDER: MixerLayerId[] = [
  'seamlessRain',
  'tinRoof',
  'nightDownpour',
  'metalRoof',
  'rickshawBell',
];

interface DecodedClip {
  url: string;
  buffer: AudioBuffer;
  trimGain: number;
}

interface ChannelDeckState {
  id: MixerLayerId;
  soundId: SoundId;
  sound: SoundEntry;
  clip: DecodedClip | null;
  layerGain: GainNode;
  swapGain: GainNode;
  driftGain: GainNode;
  bodyPeak: BiquadFilterNode;
  dampLp: BiquadFilterNode;
  lfos: OscillatorNode[];
  nextStartCtxTime: number;
  initialized: boolean;
  activeSources: Set<AudioBufferSourceNode>;
  activeOneShotGains: Set<GainNode>;
  oneShotTimer: number | null;
  loadToken: number;
  loading: boolean;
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
 * - Zero sound synthesis: loads real local field recordings (.m4a / .mp3 / .wav / .aiff) on demand.
 * - All 5 channels support dynamic sound swapping with per-channel smooth crossfades,
 *   loop vs. spaced one-shot playback driven by the loaded recording, and optional resonance EQ.
 * - Single shared AudioContext handles both the 5-channel mixer and archival library previews,
 *   routed through a DynamicsCompressor limiter and AnalyserNode for live oscilloscope reactivity.
 */
export class RainAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private previewGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private lowpassFilter: BiquadFilterNode | null = null;
  private highShelfFilter: BiquadFilterNode | null = null;
  private energyScratch: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));

  private channels: Partial<Record<MixerLayerId, ChannelDeckState>> = {};
  private decodedUrlCache = new Map<string, Promise<DecodedClip | null>>();
  private activeLoadingCount = 0;
  private channelLoadingState: Partial<Record<MixerLayerId, boolean>> = {};
  private abortController: AbortController | null = null;
  private warnedKeys = new Set<string>();
  private audioErrorMessage: string | null = null;

  private previewSoundId: SoundId | null = null;
  private previewLoadingSoundId: SoundId | null = null;
  private previewSource: AudioBufferSourceNode | null = null;
  private previewToken = 0;

  private loadingListeners = new Set<(loading: boolean) => void>();
  private channelLoadingListeners = new Set<
    (channels: Partial<Record<MixerLayerId, boolean>>) => void
  >();
  private previewListeners = new Set<
    (state: { playingId: SoundId | null; loadingId: SoundId | null }) => void
  >();
  private errorListeners = new Set<(error: string | null) => void>();
  private rickshawListeners = new Set<(durationMs: number) => void>();

  private lookaheadTimer: number | null = null;
  private stopCleanupTimer: number | null = null;

  private isPlaying = false;
  private masterVolumePercent = 80;
  private levels: MixerLevels = { ...DEFAULT_MIXER_LEVELS };
  private sources: ChannelSources = { ...DEFAULT_CHANNEL_SOURCES };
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

    this.previewGain = ctx.createGain();
    this.previewGain.gain.setValueAtTime(0.75, now);
    this.previewGain.connect(compressor);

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

    const baseFreqs: [number, number][] = [
      [0.027, 0.043],
      [0.031, 0.053],
      [0.023, 0.039],
      [0.037, 0.059],
      [0.029, 0.047],
    ];

    CHANNEL_ORDER.forEach((id, idx) => {
      const sound = getSoundById(this.sources[id]);

      const layerGain = ctx.createGain();
      layerGain.gain.setValueAtTime(sliderPercentToLogGain(this.levels[id]), now);

      const swapGain = ctx.createGain();
      swapGain.gain.setValueAtTime(1.0, now);

      const driftGain = ctx.createGain();
      driftGain.gain.setValueAtTime(1.0, now);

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

      // Per-channel optional warm metal-roof resonance filter (bypassed smoothly when inactive)
      const bodyPeak = ctx.createBiquadFilter();
      bodyPeak.type = 'peaking';
      bodyPeak.frequency.setValueAtTime(480, now);
      bodyPeak.Q.setValueAtTime(1.2, now);
      bodyPeak.gain.setValueAtTime(sound.applyMetalResonance ? 5.5 : 0, now);

      const dampLp = ctx.createBiquadFilter();
      dampLp.type = 'lowpass';
      dampLp.frequency.setValueAtTime(sound.applyMetalResonance ? 2200 : 20000, now);
      dampLp.Q.setValueAtTime(0.65, now);

      layerGain.connect(swapGain);
      swapGain.connect(driftGain);
      driftGain.connect(bodyPeak);
      bodyPeak.connect(dampLp);
      dampLp.connect(this.lowpassFilter!);

      this.channels[id] = {
        id,
        soundId: sound.id,
        sound,
        clip: null,
        layerGain,
        swapGain,
        driftGain,
        bodyPeak,
        dampLp,
        lfos: [lfoA, lfoB],
        nextStartCtxTime: now,
        initialized: false,
        activeSources: new Set(),
        activeOneShotGains: new Set(),
        oneShotTimer: null,
        loadToken: 0,
        loading: false,
      };
    });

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
    label: string,
    url: string,
    signal: AbortSignal
  ): Promise<DecodedClip | null> {
    const isAiff = url.toLowerCase().endsWith('.aiff') || url.toLowerCase().endsWith('.aif');

    try {
      const res = await fetch(url, { signal });
      const contentType = res.headers.get('content-type') ?? '';
      if (!res.ok || contentType.includes('text/html')) {
        throw new Error(`HTTP ${res.status} for ${url}`);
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
      if (!signal.aborted) {
        this.warnMissingOnce(
          `${label}:${url}`,
          `[RainRadio] Audio file missing or unreadable for "${label}": ${url}`
        );
      }
      return null;
    }
  }

  private getOrFetchClip(
    ctx: AudioContext,
    label: string,
    url: string,
    signal: AbortSignal
  ): Promise<DecodedClip | null> {
    const existing = this.decodedUrlCache.get(url);
    if (existing) {
      return existing;
    }

    const promise = this.fetchAndDecodeClip(ctx, label, url, signal).then((clip) => {
      if (!clip && !signal.aborted) {
        this.decodedUrlCache.delete(url);
      }
      return clip;
    });
    this.decodedUrlCache.set(url, promise);
    return promise;
  }

  private emitLoading(loading: boolean): void {
    for (const cb of this.loadingListeners) cb(loading);
  }

  private setChannelLoading(id: MixerLayerId, loading: boolean): void {
    if (this.channelLoadingState[id] === loading) return;
    this.channelLoadingState = { ...this.channelLoadingState, [id]: loading };
    for (const cb of this.channelLoadingListeners) cb(this.channelLoadingState);
  }

  private emitPreviewState(): void {
    const snapshot = {
      playingId: this.previewSoundId,
      loadingId: this.previewLoadingSoundId,
    };
    for (const cb of this.previewListeners) cb(snapshot);
  }

  private emitError(error: string | null): void {
    this.audioErrorMessage = error;
    for (const cb of this.errorListeners) cb(error);
  }

  private async ensureChannelLoaded(
    ctx: AudioContext,
    layerId: MixerLayerId,
    immediateOneshotCue = false
  ): Promise<void> {
    const channel = this.channels[layerId];
    if (!channel) return;

    // Already decoded for the currently assigned sound
    if (channel.clip && channel.clip.url === channel.sound.url) {
      if (this.isPlaying && this.levels[layerId] > 0) {
        if (channel.sound.playMode === 'oneshot') {
          if (channel.oneShotTimer === null) {
            this.scheduleNextOneShot(ctx, channel, true, immediateOneshotCue);
          }
        } else {
          this.pumpLoopChannel(ctx, channel);
        }
      }
      return;
    }

    if (!this.abortController) {
      this.abortController = new AbortController();
    }
    const signal = this.abortController.signal;
    const token = channel.loadToken;
    const targetSound = channel.sound;

    channel.loading = true;
    this.setChannelLoading(layerId, true);
    this.activeLoadingCount += 1;
    this.emitLoading(true);

    try {
      const clip = await this.getOrFetchClip(ctx, layerId, targetSound.url, signal);
      if (signal.aborted || this.ctx !== ctx || channel.loadToken !== token) {
        return;
      }

      if (!clip) {
        this.emitError(`Could not load "${targetSound.shortTitle}". Select another sound or retry.`);
        return;
      }

      channel.clip = clip;
      if (this.audioErrorMessage !== null) {
        this.emitError(null);
      }

      // Smooth fade-in on swapGain after swap load
      const now = ctx.currentTime;
      channel.swapGain.gain.cancelScheduledValues(now);
      channel.swapGain.gain.setValueAtTime(channel.swapGain.gain.value, now);
      channel.swapGain.gain.linearRampToValueAtTime(1.0, now + 0.35);

      if (this.isPlaying && this.levels[layerId] > 0) {
        if (targetSound.playMode === 'oneshot') {
          this.scheduleNextOneShot(ctx, channel, true, immediateOneshotCue);
        } else {
          this.pumpLoopChannel(ctx, channel);
        }
      }
    } finally {
      if (channel.loadToken === token) {
        channel.loading = false;
        this.setChannelLoading(layerId, false);
      }
      this.activeLoadingCount = Math.max(0, this.activeLoadingCount - 1);
      this.emitLoading(this.activeLoadingCount > 0);
    }
  }

  private async loadActiveChannels(ctx: AudioContext): Promise<void> {
    const activeIds = CHANNEL_ORDER.filter((id) => this.levels[id] > 0);
    const targets = activeIds.length > 0 ? activeIds : [MIXER_LAYERS[0].id];
    await Promise.all(targets.map((id) => this.ensureChannelLoaded(ctx, id)));
  }

  /**
   * Schedules overlapping AudioBufferSourceNodes for seamless 2-second loop crossfades
   * with no audio gaps, no clicks, and a randomized initial offset.
   */
  private pumpLoopChannel(ctx: AudioContext, channel: ChannelDeckState): void {
    if (
      !this.isPlaying ||
      channel.sound.playMode !== 'loop' ||
      !channel.clip ||
      this.levels[channel.id] <= 0
    ) {
      return;
    }

    const clip = channel.clip;
    const dur = clip.buffer.duration;
    const fade = Math.min(LOOP_CROSSFADE_SECONDS, dur * 0.25);
    const lookaheadUntil = ctx.currentTime + 4.0;

    if (!channel.initialized) {
      channel.initialized = true;
      const maxOffset = Math.max(0, dur - fade - 3.0);
      const randomOffset = pickRandomStartOffset(maxOffset);
      const firstPlayDur = Math.max(fade + 0.5, dur - randomOffset);
      const startTime = ctx.currentTime + 0.04;

      this.scheduleSingleLoopDeck(
        ctx,
        channel,
        clip,
        startTime,
        randomOffset,
        firstPlayDur,
        fade,
        0.18
      );
      channel.nextStartCtxTime = startTime + firstPlayDur - fade;
    }

    while (channel.nextStartCtxTime < lookaheadUntil) {
      const startTime = Math.max(ctx.currentTime + 0.02, channel.nextStartCtxTime);
      this.scheduleSingleLoopDeck(ctx, channel, clip, startTime, 0, dur, fade, fade);
      channel.nextStartCtxTime = startTime + dur - fade;
    }
  }

  private scheduleSingleLoopDeck(
    ctx: AudioContext,
    channel: ChannelDeckState,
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
    deckGain.connect(channel.layerGain);

    channel.activeSources.add(src);
    src.onended = () => {
      channel.activeSources.delete(src);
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
      for (const channel of Object.values(this.channels)) {
        if (channel && channel.sound.playMode === 'loop') {
          this.pumpLoopChannel(ctx, channel);
        }
      }
    };

    tick();
    this.lookaheadTimer = window.setInterval(tick, 250);
  }

  private stopChannelPlayback(channel: ChannelDeckState, stopOneShotTimer = true): void {
    if (stopOneShotTimer && channel.oneShotTimer !== null) {
      window.clearTimeout(channel.oneShotTimer);
      channel.oneShotTimer = null;
    }

    for (const src of channel.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped
      }
    }
    channel.activeSources.clear();
    channel.activeOneShotGains.clear();
    channel.initialized = false;
  }

  private stopAllChannelPlayback(): void {
    if (this.lookaheadTimer !== null) {
      window.clearInterval(this.lookaheadTimer);
      this.lookaheadTimer = null;
    }
    for (const channel of Object.values(this.channels)) {
      if (channel) this.stopChannelPlayback(channel, true);
    }
  }

  private scheduleNextOneShot(
    ctx: AudioContext,
    channel: ChannelDeckState,
    initialCue = false,
    fastSwapCue = false
  ): void {
    if (channel.oneShotTimer !== null) {
      window.clearTimeout(channel.oneShotTimer);
      channel.oneShotTimer = null;
    }
    if (
      !this.isPlaying ||
      channel.sound.playMode !== 'oneshot' ||
      this.levels[channel.id] <= 0 ||
      !channel.clip
    ) {
      return;
    }

    const baseDelay = pickRickshawIntervalMs(this.levels[channel.id]);
    if (baseDelay === null) return;

    const delayMs = fastSwapCue
      ? 260
      : initialCue
        ? Math.round(Math.min(7000, baseDelay * 0.4))
        : baseDelay;

    channel.oneShotTimer = window.setTimeout(() => {
      channel.oneShotTimer = null;
      if (
        !this.isPlaying ||
        this.ctx !== ctx ||
        channel.sound.playMode !== 'oneshot' ||
        this.levels[channel.id] <= 0
      ) {
        return;
      }
      this.triggerChannelOneShot(ctx, channel);
      this.scheduleNextOneShot(ctx, channel, false, false);
    }, delayMs);
  }

  private triggerChannelOneShot(ctx: AudioContext, channel: ChannelDeckState): void {
    const clip = channel.clip;
    if (!clip) return;

    const isThunder = channel.sound.category === 'thunder';
    const isFootsteps = channel.sound.id === 'puddle-footsteps-inspectorj';
    const pitchRate =
      isThunder || isFootsteps ? 0.96 + Math.random() * 0.08 : pickRickshawPitchRate();
    const volVariation = pickRickshawVolumeMultiplier();
    const sweep = pickRickshawPanSweep();

    const clipDur = clip.buffer.duration;
    const targetSlice = isThunder
      ? Math.min(clipDur, 9.5 + Math.random() * 3.5)
      : isFootsteps
        ? Math.min(clipDur, 6.0 + Math.random() * 2.5)
        : Math.min(clipDur, Math.max(sweep.durationSeconds + 1.4, 4.5 + Math.random() * 2.0));
    const maxStart = Math.max(0, clipDur - targetSlice);
    const startOffset = isThunder ? Math.random() * Math.min(2.5, maxStart) : Math.random() * maxStart;
    const realDuration = targetSlice / pitchRate;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = clip.buffer;
    src.playbackRate.setValueAtTime(pitchRate, now);

    const oneShotEnv = ctx.createGain();
    const peakGain = clip.trimGain * volVariation * (isThunder ? 0.85 : isFootsteps ? 0.78 : 0.72);
    const fadeInSec = Math.min(isThunder ? 1.4 : isFootsteps ? 0.65 : 0.85, realDuration * 0.25);
    const fadeOutSec = Math.min(isThunder ? 2.2 : isFootsteps ? 1.05 : 1.15, realDuration * 0.35);

    oneShotEnv.gain.setValueAtTime(0, now);
    oneShotEnv.gain.linearRampToValueAtTime(peakGain, now + fadeInSec);
    oneShotEnv.gain.setValueAtTime(
      peakGain,
      Math.max(now + fadeInSec, now + realDuration - fadeOutSec)
    );
    oneShotEnv.gain.linearRampToValueAtTime(0, now + realDuration);

    const panner = ctx.createStereoPanner();
    const panScale = isThunder ? 0.45 : isFootsteps ? 0.6 : 1;
    const startPan = sweep.startPan * panScale;
    const endPan = sweep.endPan * panScale;
    panner.pan.setValueAtTime(startPan, now);
    panner.pan.linearRampToValueAtTime(endPan, now + Math.min(realDuration, sweep.durationSeconds));

    src.connect(oneShotEnv);
    oneShotEnv.connect(panner);
    panner.connect(channel.layerGain);

    channel.activeSources.add(src);
    channel.activeOneShotGains.add(oneShotEnv);
    src.onended = () => {
      channel.activeSources.delete(src);
      channel.activeOneShotGains.delete(oneShotEnv);
    };

    src.start(now, startOffset, targetSlice);
    src.stop(now + realDuration + 0.05);

    if (
      channel.sound.id === 'rickshaw-bell' ||
      channel.sound.id === 'traditional-bicycle-bell-trpete'
    ) {
      const flashMs = Math.round(sweep.durationSeconds * 1000);
      for (const cb of this.rickshawListeners) cb(flashMs);
    }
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
    if (!ctx || !this.masterGain) {
      this.emitError('Web Audio playback is unavailable in this browser.');
      return false;
    }

    if (this.stopCleanupTimer !== null) {
      window.clearTimeout(this.stopCleanupTimer);
      this.stopCleanupTimer = null;
    }

    try {
      if (ctx.state === 'suspended') {
        this.unlockMobileAudio(ctx);
        await ctx.resume();
      }
    } catch {
      this.emitError('Tap Play again to enable browser audio playback.');
      return false;
    }

    this.emitError(null);
    this.isPlaying = true;

    void this.loadActiveChannels(ctx);
    this.startLoopScheduler(ctx);

    for (const channel of Object.values(this.channels)) {
      if (
        channel &&
        channel.sound.playMode === 'oneshot' &&
        channel.clip &&
        this.levels[channel.id] > 0 &&
        channel.oneShotTimer === null
      ) {
        this.scheduleNextOneShot(ctx, channel, true, false);
      }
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
    this.stopPreview();

    for (const channel of Object.values(this.channels)) {
      if (channel?.oneShotTimer !== null && channel?.oneShotTimer !== undefined) {
        window.clearTimeout(channel.oneShotTimer);
        channel.oneShotTimer = null;
      }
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
        this.stopAllChannelPlayback();
        if (this.ctx.state === 'running' && this.previewSoundId === null) {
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

    const channel = this.channels[layerId];
    if (!channel) return;

    if (cleanPercent > 0 && this.isPlaying) {
      void this.ensureChannelLoaded(this.ctx, layerId);
    }

    const now = this.ctx.currentTime;
    const end = now + Math.max(0.03, rampSeconds);
    const targetGain = sliderPercentToLogGain(cleanPercent);

    channel.layerGain.gain.cancelScheduledValues(now);
    channel.layerGain.gain.setValueAtTime(channel.layerGain.gain.value, now);
    channel.layerGain.gain.linearRampToValueAtTime(targetGain, end);

    if (channel.sound.playMode === 'oneshot') {
      if (cleanPercent === 0) {
        if (channel.oneShotTimer !== null) {
          window.clearTimeout(channel.oneShotTimer);
          channel.oneShotTimer = null;
        }
        for (const g of channel.activeOneShotGains) {
          g.gain.cancelScheduledValues(now);
          g.gain.setValueAtTime(g.gain.value, now);
          g.gain.linearRampToValueAtTime(0, now + 0.2);
        }
      } else if (prevPercent === 0 && this.isPlaying && channel.oneShotTimer === null) {
        this.scheduleNextOneShot(this.ctx, channel, true, false);
      }
    } else if (cleanPercent > 0 && prevPercent === 0 && this.isPlaying && channel.clip) {
      this.pumpLoopChannel(this.ctx, channel);
    }
  }

  /**
   * Swaps the recording assigned to a single channel without interrupting other channels or master gain.
   */
  public setLayerSound(layerId: MixerLayerId, soundId: SoundId, immediateCue = true): void {
    const sound = getSoundById(soundId);
    const prevId = this.sources[layerId];
    this.sources[layerId] = sound.id;

    const channel = this.channels[layerId];
    if (!channel) return;
    if (prevId === sound.id && channel.clip?.url === sound.url) {
      return;
    }

    channel.loadToken += 1;
    const token = channel.loadToken;
    channel.soundId = sound.id;
    channel.sound = sound;
    channel.clip = null;
    channel.initialized = false;

    if (channel.oneShotTimer !== null) {
      window.clearTimeout(channel.oneShotTimer);
      channel.oneShotTimer = null;
    }

    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    // Update optional metal resonance filter cleanly
    channel.bodyPeak.gain.cancelScheduledValues(now);
    channel.bodyPeak.gain.setValueAtTime(channel.bodyPeak.gain.value, now);
    channel.bodyPeak.gain.linearRampToValueAtTime(sound.applyMetalResonance ? 5.5 : 0, now + 0.25);

    const targetLp = sound.applyMetalResonance ? 2200 : 20000;
    channel.dampLp.frequency.cancelScheduledValues(now);
    channel.dampLp.frequency.setValueAtTime(Math.max(120, channel.dampLp.frequency.value), now);
    channel.dampLp.frequency.exponentialRampToValueAtTime(targetLp, now + 0.25);

    // Smoothly fade out old audio on ONLY this channel
    const hadActiveSources = channel.activeSources.size > 0;
    if (hadActiveSources) {
      channel.swapGain.gain.cancelScheduledValues(now);
      channel.swapGain.gain.setValueAtTime(channel.swapGain.gain.value, now);
      channel.swapGain.gain.linearRampToValueAtTime(0, now + 0.24);
      const staleSources = Array.from(channel.activeSources);
      window.setTimeout(() => {
        for (const src of staleSources) {
          try {
            src.stop();
          } catch {
            // Ignore
          }
          channel.activeSources.delete(src);
        }
        channel.activeOneShotGains.clear();
        if (channel.loadToken === token && this.ctx === ctx && !this.isPlaying) {
          channel.swapGain.gain.setValueAtTime(1.0, ctx.currentTime);
        }
      }, 260);
    } else {
      channel.swapGain.gain.cancelScheduledValues(now);
      channel.swapGain.gain.setValueAtTime(0, now);
    }

    if (this.isPlaying && this.levels[layerId] > 0) {
      window.setTimeout(() => {
        if (this.ctx === ctx && channel.loadToken === token && this.isPlaying) {
          void this.ensureChannelLoaded(ctx, layerId, immediateCue);
        }
      }, hadActiveSources ? 270 : 0);
    } else {
      channel.swapGain.gain.setValueAtTime(1.0, now);
    }
  }

  public crossfadeToPreset(
    targetLevels: MixerLevels,
    targetFilter: FilterConfig,
    durationSeconds = MOOD_CROSSFADE_SECONDS,
    targetSources?: ChannelSources
  ): void {
    if (targetSources) {
      for (const id of CHANNEL_ORDER) {
        if (this.sources[id] !== targetSources[id]) {
          this.setLayerSound(id, targetSources[id], false);
        }
      }
    }

    for (const id of CHANNEL_ORDER) {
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

  /**
   * Auditions a single archival sound inside the shared AudioContext so the user can preview
   * library entries cleanly without spawning secondary audio contexts.
   */
  public async previewSound(soundId: SoundId): Promise<void> {
    if (this.previewSoundId === soundId || this.previewLoadingSoundId === soundId) {
      this.stopPreview();
      return;
    }

    this.stopPreview();
    const ctx = this.ensureContext();
    if (!ctx || !this.previewGain) {
      this.emitError('Web Audio playback is unavailable in this browser.');
      return;
    }

    try {
      if (ctx.state === 'suspended') {
        this.unlockMobileAudio(ctx);
        await ctx.resume();
      }
    } catch {
      this.emitError('Tap Preview again to enable browser audio playback.');
      return;
    }

    if (!this.abortController) {
      this.abortController = new AbortController();
    }

    const sound = getSoundById(soundId);
    const token = ++this.previewToken;
    this.previewLoadingSoundId = sound.id;
    this.emitPreviewState();

    const clip = await this.getOrFetchClip(
      ctx,
      `preview:${sound.id}`,
      sound.url,
      this.abortController.signal
    );

    if (token !== this.previewToken || this.ctx !== ctx) {
      return;
    }

    this.previewLoadingSoundId = null;

    if (!clip) {
      this.emitPreviewState();
      this.emitError(`Could not preview "${sound.shortTitle}".`);
      return;
    }

    const now = ctx.currentTime;
    const excerptDur = Math.min(clip.buffer.duration, 14);
    const startOffset =
      clip.buffer.duration > 18 ? Math.min(clip.buffer.duration - excerptDur, clip.buffer.duration * 0.15) : 0;

    const src = ctx.createBufferSource();
    src.buffer = clip.buffer;

    const env = ctx.createGain();
    const peak = Math.min(0.85, clip.trimGain * 0.85);
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.15);
    env.gain.setValueAtTime(peak, Math.max(now + 0.15, now + excerptDur - 0.5));
    env.gain.linearRampToValueAtTime(0, now + excerptDur);

    src.connect(env);
    env.connect(this.previewGain);

    this.previewSource = src;
    this.previewSoundId = sound.id;
    this.emitPreviewState();

    src.onended = () => {
      if (this.previewSource === src) {
        this.previewSource = null;
        this.previewSoundId = null;
        this.emitPreviewState();
        if (!this.isPlaying && this.ctx?.state === 'running') {
          void this.ctx.suspend().catch(() => undefined);
        }
      }
    };

    src.start(now, startOffset, excerptDur);
    src.stop(now + excerptDur + 0.04);
  }

  public stopPreview(): void {
    this.previewToken += 1;
    this.previewLoadingSoundId = null;
    if (this.previewSource) {
      const src = this.previewSource;
      this.previewSource = null;
      try {
        src.stop();
      } catch {
        // Ignore already stopped
      }
    }
    if (this.previewSoundId !== null) {
      this.previewSoundId = null;
    }
    this.emitPreviewState();
  }

  public onLoadingChange(cb: (loading: boolean) => void): () => void {
    this.loadingListeners.add(cb);
    cb(this.activeLoadingCount > 0);
    return () => {
      this.loadingListeners.delete(cb);
    };
  }

  public onChannelLoadingChange(
    cb: (channels: Partial<Record<MixerLayerId, boolean>>) => void
  ): () => void {
    this.channelLoadingListeners.add(cb);
    cb(this.channelLoadingState);
    return () => {
      this.channelLoadingListeners.delete(cb);
    };
  }

  public onPreviewChange(
    cb: (state: { playingId: SoundId | null; loadingId: SoundId | null }) => void
  ): () => void {
    this.previewListeners.add(cb);
    cb({ playingId: this.previewSoundId, loadingId: this.previewLoadingSoundId });
    return () => {
      this.previewListeners.delete(cb);
    };
  }

  public onErrorChange(cb: (error: string | null) => void): () => void {
    this.errorListeners.add(cb);
    cb(this.audioErrorMessage);
    return () => {
      this.errorListeners.delete(cb);
    };
  }

  public onRickshawPass(cb: (durationMs: number) => void): () => void {
    this.rickshawListeners.add(cb);
    return () => {
      this.rickshawListeners.delete(cb);
    };
  }

  public getTimeDomainData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || (!this.isPlaying && this.previewSoundId === null)) return false;
    this.analyser.getByteTimeDomainData(target);
    return true;
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || (!this.isPlaying && this.previewSoundId === null)) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  /**
   * Computes normalized live RMS energy [0..1] from AnalyserNode for rain reactivity.
   */
  public getAudioEnergy(): number {
    if (!this.analyser || (!this.isPlaying && this.previewSoundId === null)) return 0;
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
    for (const channel of Object.values(this.channels)) {
      if (channel?.oneShotTimer !== null && channel?.oneShotTimer !== undefined) {
        window.clearTimeout(channel.oneShotTimer);
        channel.oneShotTimer = null;
      }
    }
    this.stopCleanupTimer = window.setTimeout(() => {
      if (!this.isPlaying && this.ctx) {
        this.stopAllChannelPlayback();
        if (this.ctx.state === 'running' && this.previewSoundId === null) {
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

    for (const channel of Object.values(this.channels)) {
      if (channel?.oneShotTimer !== null && channel?.oneShotTimer !== undefined) {
        window.clearTimeout(channel.oneShotTimer);
        channel.oneShotTimer = null;
      }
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

    for (const channel of Object.values(this.channels)) {
      if (
        channel &&
        channel.sound.playMode === 'oneshot' &&
        channel.clip &&
        this.levels[channel.id] > 0 &&
        channel.oneShotTimer === null
      ) {
        this.scheduleNextOneShot(this.ctx, channel, true, false);
      }
    }
  }

  /**
   * Softly plays a real recorded bell chime to mark Study focus/break transitions.
   */
  public playTransitionBell(): void {
    if (!this.ctx || !this.compressor) return;
    const ctx = this.ctx;
    const compressor = this.compressor;

    const triggerClip = (clip: DecodedClip) => {
      if (this.ctx !== ctx) return;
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
      bellEnv.connect(compressor);

      src.start(now, startOffset, excerptDur);
      src.stop(now + excerptDur + 0.05);
    };

    // Prefer an already-decoded bell clip from channel 05 or decodedUrlCache, else fetch rickshaw-bell lazily
    const ch5 = this.channels.rickshawBell;
    if (ch5?.clip && ch5.sound.playMode === 'oneshot') {
      triggerClip(ch5.clip);
      return;
    }

    const bellEntry = getSoundById('rickshaw-bell');
    if (!this.abortController) {
      this.abortController = new AbortController();
    }
    void this.getOrFetchClip(ctx, 'transitionBell', bellEntry.url, this.abortController.signal).then(
      (clip) => {
        if (clip) triggerClip(clip);
      }
    );
  }

  public dispose(): void {
    this.isPlaying = false;
    this.stopPreview();
    this.loadingListeners.clear();
    this.channelLoadingListeners.clear();
    this.previewListeners.clear();
    this.errorListeners.clear();
    this.rickshawListeners.clear();
    this.decodedUrlCache.clear();
    if (this.stopCleanupTimer !== null) {
      window.clearTimeout(this.stopCleanupTimer);
      this.stopCleanupTimer = null;
    }
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    this.stopAllChannelPlayback();

    for (const channel of Object.values(this.channels)) {
      if (!channel) continue;
      for (const lfo of channel.lfos) {
        try {
          lfo.stop();
        } catch {
          // Ignore
        }
      }
    }
    this.channels = {};

    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}
