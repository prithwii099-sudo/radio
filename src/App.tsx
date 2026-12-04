import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { RainAudioEngine } from './audio/RainAudioEngine';
import {
  decodeMixHash,
  encodeMixHash,
  loadMixFromStorage,
  normalizeChannelSources,
  saveMixToStorage,
  type PresetSelection,
} from './audio/mixStorage';
import {
  MOOD_CROSSFADE_SECONDS,
  clampPercent,
  interpolateMixerLevels,
} from './audio/presets';
import { DhakaWeatherStrip } from './components/DhakaWeatherStrip';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { LinerNotesSection } from './components/LinerNotesSection';
import { ListenPage } from './components/ListenPage';
import { MoodsSection } from './components/MoodsSection';
import { NowPlayingBar } from './components/NowPlayingBar';
import { PageTransitionOverlay } from './components/PageTransitionOverlay';
import { exportMixPoster } from './poster/mixPoster';
import {
  clampStudyMinutes,
  computeStudyTick,
  loadStudySettings,
  pauseStudyRuntime,
  resumeStudyRuntime,
  saveStudySettings,
  startStudyBreak,
  startStudyFocus,
  type StudyPresetMode,
  type StudyRuntime,
  type StudySettings,
} from './study/studyTimer';
import {
  DEFAULT_FILTER_CONFIG,
  DEFAULT_MIXER_LEVELS,
  getListenPresetById,
  getMoodById,
  type ChannelSources,
  type MixerLayerId,
  type MixerLevels,
  type MoodId,
} from './data/moods';
import type { SoundId } from './data/soundLibrary';

gsap.registerPlugin(ScrollTrigger);

type AppRoute = 'home' | 'listen';

function readRouteFromPathname(): AppRoute {
  if (typeof window === 'undefined') return 'home';
  return window.location.pathname.replace(/\/+$/, '') === '/listen' ? 'listen' : 'home';
}

function readInitialMixState() {
  if (typeof window !== 'undefined') {
    const fromHash = decodeMixHash(window.location.hash);
    if (fromHash) {
      return {
        ...fromHash,
        sources: normalizeChannelSources(fromHash.sources, fromHash.preset),
      };
    }
    const fromStorage = loadMixFromStorage();
    if (fromStorage) {
      return {
        ...fromStorage,
        sources: normalizeChannelSources(fromStorage.sources, fromStorage.preset),
      };
    }
  }
  return {
    levels: { ...DEFAULT_MIXER_LEVELS },
    masterVolumePercent: 80,
    preset: 'nostalgic' as PresetSelection,
    sources: { ...getListenPresetById('nostalgic').sources },
  };
}

export default function App() {
  const initialMixRef = useRef(readInitialMixState());
  const initialPreset = initialMixRef.current.preset;
  const initialMoodId: MoodId =
    initialPreset === 'custom' ? 'nostalgic' : initialPreset;

  const [route, setRoute] = useState<AppRoute>(() => readRouteFromPathname());
  const [wipePhase, setWipePhase] = useState<'idle' | 'entering' | 'exiting'>('idle');
  const [tuningState, setTuningState] = useState<'idle' | 'tuning' | 'tuned'>('idle');

  const [activeMood, setActiveMood] = useState<MoodId>(initialMoodId);
  const [activeListenPreset, setActiveListenPreset] = useState<PresetSelection>(initialPreset);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStartedAudio, setHasStartedAudio] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [channelLoading, setChannelLoading] = useState<Partial<Record<MixerLayerId, boolean>>>({});
  const [previewPlayingId, setPreviewPlayingId] = useState<SoundId | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<SoundId | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [rickshawPassing, setRickshawPassing] = useState(false);

  const [masterVolumePercent, setMasterVolumePercent] = useState(
    initialMixRef.current.masterVolumePercent
  );
  const [mixerLevels, setMixerLevels] = useState<MixerLevels>(
    () => ({ ...initialMixRef.current.levels })
  );
  const [channelSources, setChannelSources] = useState<ChannelSources>(
    () => ({ ...initialMixRef.current.sources })
  );
  const [activeFilterLabel, setActiveFilterLabel] = useState<string>(() =>
    initialPreset === 'custom'
      ? DEFAULT_FILTER_CONFIG.label
      : getListenPresetById(initialMoodId).filter.label
  );

  const [sleepMinutesSelected, setSleepMinutesSelected] = useState<number | null>(null);
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number | null>(null);

  const [studySettings, setStudySettings] = useState<StudySettings>(() => loadStudySettings());
  const [studyRuntime, setStudyRuntime] = useState<StudyRuntime>({
    phase: 'idle',
    phaseEndAtMs: null,
    phaseDurationMs: 0,
    pausedRemainingMs: null,
  });
  const [studyRemainingMs, setStudyRemainingMs] = useState(0);
  const [studyProgress, setStudyProgress] = useState(0);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RainAudioEngine | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const sliderRafRef = useRef<number | null>(null);
  const transitionTimersRef = useRef<number[]>([]);
  const rickshawFlashTimerRef = useRef<number | null>(null);
  const mixerLevelsRef = useRef<MixerLevels>(mixerLevels);
  const channelSourcesRef = useRef<ChannelSources>(channelSources);
  const studySettingsRef = useRef<StudySettings>(studySettings);
  const studyRuntimeRef = useRef<StudyRuntime>(studyRuntime);

  useEffect(() => {
    mixerLevelsRef.current = mixerLevels;
  }, [mixerLevels]);

  useEffect(() => {
    channelSourcesRef.current = channelSources;
  }, [channelSources]);

  useEffect(() => {
    studySettingsRef.current = studySettings;
    saveStudySettings(studySettings);
  }, [studySettings]);

  useEffect(() => {
    studyRuntimeRef.current = studyRuntime;
  }, [studyRuntime]);

  // Persist current mix whenever sliders, channel sources, master volume, or preset change
  useEffect(() => {
    saveMixToStorage({
      levels: mixerLevels,
      masterVolumePercent,
      preset: activeListenPreset,
      sources: channelSources,
    });
  }, [mixerLevels, channelSources, masterVolumePercent, activeListenPreset]);

  // Persistent Web Audio lifecycle across / <-> /listen
  useEffect(() => {
    const engine = new RainAudioEngine();
    engineRef.current = engine;

    // Seed engine with initial restored mix, channel sources, & filter
    const init = initialMixRef.current;
    engine.setMasterVolumePercent(init.masterVolumePercent);
    const initFilter =
      init.preset === 'custom'
        ? DEFAULT_FILTER_CONFIG
        : getListenPresetById(init.preset).filter;
    engine.crossfadeToPreset(init.levels, initFilter, 0.03, init.sources);

    const unsubLoading = engine.onLoadingChange((loading) => {
      setIsLoadingAudio(loading);
    });

    const unsubChannelLoading = engine.onChannelLoadingChange((channels) => {
      setChannelLoading(channels);
    });

    const unsubPreview = engine.onPreviewChange((state) => {
      setPreviewPlayingId(state.playingId);
      setPreviewLoadingId(state.loadingId);
    });

    const unsubError = engine.onErrorChange((errMsg) => {
      setAudioError(errMsg);
    });

    const unsubRickshaw = engine.onRickshawPass((durationMs) => {
      setRickshawPassing(true);
      if (rickshawFlashTimerRef.current !== null) {
        window.clearTimeout(rickshawFlashTimerRef.current);
      }
      rickshawFlashTimerRef.current = window.setTimeout(() => {
        setRickshawPassing(false);
        rickshawFlashTimerRef.current = null;
      }, Math.max(1800, durationMs));
    });

    const handlePageHide = () => {
      engine.pause();
    };

    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    return () => {
      unsubLoading();
      unsubChannelLoading();
      unsubPreview();
      unsubError();
      unsubRickshaw();
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      if (sliderRafRef.current !== null) window.cancelAnimationFrame(sliderRafRef.current);
      if (rickshawFlashTimerRef.current !== null) {
        window.clearTimeout(rickshawFlashTimerRef.current);
      }
      for (const t of transitionTimersRef.current) window.clearTimeout(t);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sleep timer 1s countdown & gentle fade out
  useEffect(() => {
    if (sleepSecondsLeft === null) return;
    if (sleepSecondsLeft <= 0) {
      engineRef.current?.fadeOutForSleepTimer(4.0);
      setIsPlaying(false);
      setSleepSecondsLeft(null);
      setSleepMinutesSelected(null);
      return;
    }

    const timer = window.setTimeout(() => {
      setSleepSecondsLeft((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [sleepSecondsLeft]);

  // Timestamp-driven Study timer sync (resilient across background tab throttling)
  useEffect(() => {
    if (!studySettings.enabled) {
      setStudyRemainingMs(0);
      setStudyProgress(0);
      return;
    }

    const syncStudy = () => {
      const now = Date.now();
      const result = computeStudyTick(
        studyRuntimeRef.current,
        studySettingsRef.current,
        now
      );

      setStudyRemainingMs(result.remainingMs);
      setStudyProgress(result.progress);

      if (
        result.nextRuntime.phase !== studyRuntimeRef.current.phase ||
        result.nextRuntime.phaseEndAtMs !== studyRuntimeRef.current.phaseEndAtMs
      ) {
        studyRuntimeRef.current = result.nextRuntime;
        setStudyRuntime(result.nextRuntime);
      }

      if (result.transitionedTo === 'break') {
        engineRef.current?.playTransitionBell();
        engineRef.current?.fadeToQuietForBreak(5.0);
      } else if (result.transitionedTo === 'focus') {
        engineRef.current?.playTransitionBell();
        engineRef.current?.fadeBackFromBreak(3.5);
      }
    };

    syncStudy();
    const interval = window.setInterval(syncStudy, 500);
    const onVisibility = () => {
      if (!document.hidden) syncStudy();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [studySettings.enabled, studySettings.mode, studySettings.focusMinutes, studySettings.breakMinutes]);

  // Browser back/forward & #mix= hash navigation
  useEffect(() => {
    const onPopState = () => {
      setRoute(readRouteFromPathname());
      window.scrollTo(0, 0);
    };

    const onHashChange = () => {
      const parsed = decodeMixHash(window.location.hash);
      if (!parsed) return;
      const nextSources = normalizeChannelSources(parsed.sources, parsed.preset);
      setMixerLevels(parsed.levels);
      setChannelSources(nextSources);
      setMasterVolumePercent(parsed.masterVolumePercent);
      setActiveListenPreset(parsed.preset);
      if (parsed.preset !== 'custom') {
        setActiveMood(parsed.preset);
        setActiveFilterLabel(getListenPresetById(parsed.preset).filter.label);
      } else {
        setActiveFilterLabel(DEFAULT_FILTER_CONFIG.label);
      }
      const engine = engineRef.current;
      if (engine) {
        engine.setMasterVolumePercent(parsed.masterVolumePercent);
        engine.crossfadeToPreset(
          parsed.levels,
          parsed.preset === 'custom'
            ? DEFAULT_FILTER_CONFIG
            : getListenPresetById(parsed.preset).filter,
          0.4,
          nextSources
        );
      }
    };

    window.addEventListener('popstate', onPopState);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  // Lenis smooth scroll + GSAP ScrollTrigger on landing page (respects prefers-reduced-motion)
  useEffect(() => {
    if (route !== 'home') return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = motionQuery.matches;

    let lenis: Lenis | null = null;
    let tickerFn: ((time: number) => void) | null = null;

    if (!reduced) {
      lenis = new Lenis({
        duration: 1.1,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });
      lenisRef.current = lenis;
      lenis.on('scroll', ScrollTrigger.update);

      tickerFn = (time: number) => {
        lenis?.raf(time * 1000);
      };
      gsap.ticker.add(tickerFn);
      gsap.ticker.lagSmoothing(0);
    }

    const ctx = gsap.context(() => {
      if (reduced) {
        gsap.set('.hero-letter-inner', { yPercent: 0, opacity: 1 });
        gsap.set('.hero-radio-cutout, .hero-lower-copy, .reveal-block, .reveal-card', {
          y: 0,
          scale: 1,
          opacity: 1,
        });
        return;
      }

      gsap.from('.hero-letter-inner', {
        yPercent: 105,
        duration: 1.0,
        stagger: 0.038,
        ease: 'power3.out',
        clearProps: 'transform',
      });

      gsap.from('.hero-radio-cutout', {
        y: 16,
        scale: 0.985,
        duration: 0.95,
        delay: 0.14,
        ease: 'power3.out',
        clearProps: 'transform',
      });

      gsap.from('.hero-lower-copy', {
        y: 12,
        duration: 0.85,
        delay: 0.24,
        ease: 'power2.out',
        clearProps: 'transform',
      });

      gsap.to('.hero-title', {
        yPercent: -12,
        ease: 'none',
        scrollTrigger: {
          trigger: '#hero',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });

      gsap.to('.hero-radio-cutout', {
        yPercent: -4,
        ease: 'none',
        scrollTrigger: {
          trigger: '#hero',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });

      gsap.utils.toArray<HTMLElement>('.reveal-block').forEach((el) => {
        gsap.from(el, {
          y: 14,
          duration: 0.65,
          ease: 'power2.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: el,
            start: 'top 95%',
            once: true,
          },
        });
      });

      gsap.from('.reveal-card', {
        y: 14,
        duration: 0.55,
        stagger: 0.06,
        ease: 'power2.out',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: '#moods',
          start: 'top 94%',
          once: true,
        },
      });

      window.requestAnimationFrame(() => ScrollTrigger.refresh());
    }, rootRef);

    return () => {
      ctx.revert();
      if (tickerFn) gsap.ticker.remove(tickerFn);
      if (lenis) {
        lenis.destroy();
        lenisRef.current = null;
      }
    };
  }, [route]);

  const navigateWithCobaltWipe = useCallback(
    (targetRoute: AppRoute) => {
      if (targetRoute === route) return;

      for (const t of transitionTimersRef.current) window.clearTimeout(t);
      transitionTimersRef.current = [];

      const hashSuffix =
        targetRoute === 'listen'
          ? encodeMixHash({
              levels: mixerLevelsRef.current,
              masterVolumePercent,
              preset: activeListenPreset,
              sources: channelSourcesRef.current,
            })
          : '';
      const nextUrl = targetRoute === 'listen' ? `/listen${hashSuffix}` : '/';
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (reduced) {
        window.history.pushState({}, '', nextUrl);
        setRoute(targetRoute);
        window.scrollTo(0, 0);
        return;
      }

      // 0.6s cobalt wipe (300ms enter + 300ms exit)
      setWipePhase('entering');

      const tSwap = window.setTimeout(() => {
        window.history.pushState({}, '', nextUrl);
        setRoute(targetRoute);
        window.scrollTo(0, 0);
        setWipePhase('exiting');
      }, 300);

      const tDone = window.setTimeout(() => {
        setWipePhase('idle');
      }, 600);

      transitionTimersRef.current.push(tSwap, tDone);
    },
    [route, masterVolumePercent, activeListenPreset]
  );

  const applyPresetCrossfade = useCallback((moodId: MoodId) => {
    const preset = getListenPresetById(moodId);
    setActiveMood(moodId);
    setActiveListenPreset(moodId);
    setActiveFilterLabel(preset.filter.label);
    setChannelSources({ ...preset.sources });

    if (sliderRafRef.current !== null) {
      window.cancelAnimationFrame(sliderRafRef.current);
      sliderRafRef.current = null;
    }

    const startLevels = { ...mixerLevelsRef.current };
    const endLevels = preset.levels;
    const startTime = performance.now();
    const durationMs = MOOD_CROSSFADE_SECONDS * 1000;

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      setMixerLevels(interpolateMixerLevels(startLevels, endLevels, progress));
      if (progress < 1) {
        sliderRafRef.current = window.requestAnimationFrame(step);
      } else {
        sliderRafRef.current = null;
      }
    };

    sliderRafRef.current = window.requestAnimationFrame(step);
    engineRef.current?.crossfadeToPreset(
      endLevels,
      preset.filter,
      MOOD_CROSSFADE_SECONDS,
      preset.sources
    );
  }, []);

  const handleSelectListenPreset = useCallback(
    (preset: PresetSelection) => {
      if (preset === 'custom') {
        setActiveListenPreset('custom');
        setActiveFilterLabel('Custom mix');
        return;
      }
      applyPresetCrossfade(preset);
    },
    [applyPresetCrossfade]
  );

  const handleTogglePlay = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;

    const now = Date.now();
    if (isPlaying) {
      engine.pause();
      setIsPlaying(false);
      if (studySettingsRef.current.enabled) {
        setStudyRuntime((prev) => pauseStudyRuntime(prev, now));
      }
    } else {
      setTuningState('tuned');
      setHasStartedAudio(true);
      engine.setMasterVolumePercent(masterVolumePercent);
      const ok = await engine.play();
      if (ok) {
        setIsPlaying(true);
        if (studySettingsRef.current.enabled) {
          setStudyRuntime((prev) =>
            prev.phase === 'idle'
              ? startStudyFocus(studySettingsRef.current, now)
              : resumeStudyRuntime(prev, now)
          );
        }
      }
    }
  }, [isPlaying, masterVolumePercent]);

  // Signature "Tuning In" moment on Hero: snap sharp -> clear grain -> amber dial glow -> intensify rain -> 0.6s cobalt wipe to /listen
  const handleHeroTuneIn = useCallback(async () => {
    if (tuningState === 'tuning') return;

    const engine = engineRef.current;
    setTuningState('tuning');
    setHasStartedAudio(true);

    if (engine && !isPlaying) {
      engine.setMasterVolumePercent(masterVolumePercent);
      const ok = await engine.play();
      if (ok) setIsPlaying(true);
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tuneDelayMs = reduced ? 120 : 1750;

    const timer = window.setTimeout(() => {
      setTuningState('tuned');
      navigateWithCobaltWipe('listen');
    }, tuneDelayMs);
    transitionTimersRef.current.push(timer);
  }, [tuningState, isPlaying, masterVolumePercent, navigateWithCobaltWipe]);

  const handleMasterVolumePercent = useCallback((pct: number) => {
    const clean = clampPercent(pct);
    setMasterVolumePercent(clean);
    engineRef.current?.setMasterVolumePercent(clean);
  }, []);

  const handleLayerSliderChange = useCallback((layerId: MixerLayerId, pct: number) => {
    const clean = clampPercent(pct);
    if (sliderRafRef.current !== null) {
      window.cancelAnimationFrame(sliderRafRef.current);
      sliderRafRef.current = null;
    }
    setActiveListenPreset('custom');
    setActiveFilterLabel('Custom mix');
    setMixerLevels((prev) => ({ ...prev, [layerId]: clean }));
    engineRef.current?.setLayerLevel(layerId, clean, 0.08);
  }, []);

  const handleChannelSoundChange = useCallback((layerId: MixerLayerId, soundId: SoundId) => {
    setActiveListenPreset('custom');
    setActiveFilterLabel('Custom mix');
    setChannelSources((prev) => ({ ...prev, [layerId]: soundId }));
    engineRef.current?.setLayerSound(layerId, soundId, true);
  }, []);

  const handleTogglePreview = useCallback((soundId: SoundId) => {
    void engineRef.current?.previewSound(soundId);
  }, []);

  const handlePageOneMoodSelect = useCallback(
    async (moodId: MoodId) => {
      setTuningState('tuned');
      applyPresetCrossfade(moodId);
      const engine = engineRef.current;
      if (engine && !isPlaying) {
        setHasStartedAudio(true);
        engine.setMasterVolumePercent(masterVolumePercent);
        const ok = await engine.play();
        if (ok) setIsPlaying(true);
      }
    },
    [applyPresetCrossfade, isPlaying, masterVolumePercent]
  );

  const handleSelectSleepTimer = useCallback((minutes: number | null) => {
    setSleepMinutesSelected(minutes);
    setSleepSecondsLeft(minutes === null ? null : minutes * 60);
  }, []);

  const handleToggleStudyEnabled = useCallback(async () => {
    const now = Date.now();
    const nextEnabled = !studySettingsRef.current.enabled;
    const nextSettings = { ...studySettingsRef.current, enabled: nextEnabled };
    studySettingsRef.current = nextSettings;
    setStudySettings(nextSettings);

    if (!nextEnabled) {
      if (studyRuntimeRef.current.phase === 'break' && isPlaying) {
        engineRef.current?.fadeBackFromBreak(1.5);
      }
      setStudyRuntime({
        phase: 'idle',
        phaseEndAtMs: null,
        phaseDurationMs: 0,
        pausedRemainingMs: null,
      });
      return;
    }

    // Starting Study mode immediately begins Focus if already playing (or starts playback smoothly on tap)
    const engine = engineRef.current;
    if (engine && !isPlaying) {
      setHasStartedAudio(true);
      engine.setMasterVolumePercent(masterVolumePercent);
      const ok = await engine.play();
      if (ok) {
        setIsPlaying(true);
        setStudyRuntime(startStudyFocus(nextSettings, now));
      }
    } else if (isPlaying) {
      setStudyRuntime(startStudyFocus(nextSettings, now));
    }
  }, [isPlaying, masterVolumePercent]);

  const handleSelectStudyMode = useCallback(
    (mode: StudyPresetMode) => {
      const next: StudySettings = {
        ...studySettingsRef.current,
        mode,
        focusMinutes:
          mode === '25/5' ? 25 : mode === '50/10' ? 50 : studySettingsRef.current.focusMinutes,
        breakMinutes:
          mode === '25/5' ? 5 : mode === '50/10' ? 10 : studySettingsRef.current.breakMinutes,
      };
      studySettingsRef.current = next;
      setStudySettings(next);
      if (next.enabled && isPlaying) {
        if (studyRuntimeRef.current.phase === 'break') {
          engineRef.current?.fadeBackFromBreak(1.5);
        }
        setStudyRuntime(startStudyFocus(next, Date.now()));
      }
    },
    [isPlaying]
  );

  const handleChangeStudyMinutes = useCallback(
    (field: 'focusMinutes' | 'breakMinutes', val: number) => {
      const clean =
        field === 'focusMinutes'
          ? clampStudyMinutes(val, 1, 180)
          : clampStudyMinutes(val, 1, 60);
      const next: StudySettings = { ...studySettingsRef.current, mode: 'custom', [field]: clean };
      studySettingsRef.current = next;
      setStudySettings(next);
      if (next.enabled && isPlaying && studyRuntimeRef.current.phase !== 'idle') {
        const now = Date.now();
        setStudyRuntime(
          studyRuntimeRef.current.phase === 'break'
            ? startStudyBreak(next, now)
            : startStudyFocus(next, now)
        );
      }
    },
    [isPlaying]
  );

  const handleSkipStudyPhase = useCallback(() => {
    if (!studySettingsRef.current.enabled) return;
    const now = Date.now();
    if (studyRuntimeRef.current.phase === 'focus') {
      const nextRt = startStudyBreak(studySettingsRef.current, now);
      studyRuntimeRef.current = nextRt;
      setStudyRuntime(nextRt);
      engineRef.current?.playTransitionBell();
      engineRef.current?.fadeToQuietForBreak(5.0);
    } else {
      const nextRt = startStudyFocus(studySettingsRef.current, now);
      studyRuntimeRef.current = nextRt;
      setStudyRuntime(nextRt);
      engineRef.current?.playTransitionBell();
      engineRef.current?.fadeBackFromBreak(3.5);
    }
  }, []);

  const handleShareMix = useCallback(async () => {
    const hash = encodeMixHash({
      levels: mixerLevelsRef.current,
      masterVolumePercent,
      preset: activeListenPreset,
      sources: channelSourcesRef.current,
    });
    const shareUrl = `${window.location.origin}/listen${hash}`;
    window.history.replaceState({}, '', `/listen${hash}`);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        return true;
      }
    } catch {
      // Clipboard blocked in non-HTTPS contexts; URL hash is still updated cleanly
    }
    return false;
  }, [masterVolumePercent, activeListenPreset]);

  const handleSavePoster = useCallback(async () => {
    const cleanHost = window.location.host || 'rain-radio';
    return exportMixPoster({
      activePhotoMood: activeMood,
      activePreset: activeListenPreset,
      levels: mixerLevelsRef.current,
      sources: channelSourcesRef.current,
      siteUrl: `${cleanHost}/listen`,
    });
  }, [activeMood, activeListenPreset]);

  const getAudioEnergy = useCallback(() => {
    return engineRef.current?.getAudioEnergy() ?? 0;
  }, []);

  const getTimeDomainData = useCallback((target: Uint8Array<ArrayBuffer>) => {
    return engineRef.current?.getTimeDomainData(target) ?? false;
  }, []);

  const activePreset = getMoodById(activeMood);

  return (
    <div
      ref={rootRef}
      data-route={route}
      data-playing={isPlaying ? 'true' : 'false'}
      data-mood={activeMood}
      className="min-h-screen bg-[#2236E8] text-[#F5F0E6]"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-[#F5F0E6] focus:px-5 focus:py-2.5 focus:font-serif focus:text-lg focus:text-[#2236E8] focus:shadow-lg"
      >
        Skip to main content
      </a>

      <PageTransitionOverlay phase={wipePhase} />

      {route === 'listen' ? (
        <ListenPage
          isPlaying={isPlaying}
          isLoadingAudio={isLoadingAudio}
          channelLoading={channelLoading}
          audioError={audioError}
          rickshawPassing={rickshawPassing}
          masterVolumePercent={masterVolumePercent}
          levels={mixerLevels}
          channelSources={channelSources}
          previewPlayingId={previewPlayingId}
          previewLoadingId={previewLoadingId}
          activePreset={activeListenPreset}
          activePhotoMood={activeMood}
          activeFilterLabel={activeFilterLabel}
          sleepSecondsLeft={sleepSecondsLeft}
          sleepMinutesSelected={sleepMinutesSelected}
          studySettings={studySettings}
          studyPhase={studyRuntime.phase}
          studyRemainingMs={studyRemainingMs}
          studyProgress={studyProgress}
          getTimeDomainData={getTimeDomainData}
          getAudioEnergy={getAudioEnergy}
          onTogglePlay={handleTogglePlay}
          onMasterVolumeChange={handleMasterVolumePercent}
          onLayerChange={handleLayerSliderChange}
          onChannelSoundChange={handleChannelSoundChange}
          onTogglePreview={handleTogglePreview}
          onSelectPreset={handleSelectListenPreset}
          onSelectSleepTimer={handleSelectSleepTimer}
          onToggleStudyEnabled={handleToggleStudyEnabled}
          onSelectStudyMode={handleSelectStudyMode}
          onChangeStudyMinutes={handleChangeStudyMinutes}
          onSkipStudyPhase={handleSkipStudyPhase}
          onShareMix={handleShareMix}
          onSavePoster={handleSavePoster}
          onNavigateHome={() => navigateWithCobaltWipe('home')}
        />
      ) : (
        <>
          <main id="main-content">
            <HeroSection
              activeMoodId={activeMood}
              rainDensity={activePreset.rainStreakDensity}
              rainSpeed={activePreset.rainStreakSpeed}
              tuningState={tuningState}
              getAudioEnergy={getAudioEnergy}
              onTuneInClick={handleHeroTuneIn}
              onNavigateListen={() => navigateWithCobaltWipe('listen')}
            />

            <MoodsSection
              activeMood={activeMood}
              onSelectMood={handlePageOneMoodSelect}
            />

            <DhakaWeatherStrip
              activeMood={activeMood}
              onMatchMood={handlePageOneMoodSelect}
            />

            <LinerNotesSection />
          </main>

          <Footer
            hasNowPlayingBar={hasStartedAudio || isPlaying}
            onNavigateListen={() => navigateWithCobaltWipe('listen')}
          />

          <NowPlayingBar
            visible={hasStartedAudio || isPlaying}
            isPlaying={isPlaying}
            isLoadingAudio={isLoadingAudio}
            audioError={audioError}
            activeMood={activeMood}
            onTogglePlay={handleTogglePlay}
            onOpenMixer={() => navigateWithCobaltWipe('listen')}
          />
        </>
      )}
    </div>
  );
}
