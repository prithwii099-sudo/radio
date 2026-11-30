import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { RainAudioEngine } from './audio/RainAudioEngine';
import {
  decodeMixHash,
  encodeMixHash,
  loadMixFromStorage,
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
  type MixerLayerId,
  type MixerLevels,
  type MoodId,
} from './data/moods';

gsap.registerPlugin(ScrollTrigger);

type AppRoute = 'home' | 'listen';

function readRouteFromPathname(): AppRoute {
  if (typeof window === 'undefined') return 'home';
  return window.location.pathname.replace(/\/+$/, '') === '/listen' ? 'listen' : 'home';
}

function readInitialMixState() {
  if (typeof window !== 'undefined') {
    const fromHash = decodeMixHash(window.location.hash);
    if (fromHash) return fromHash;
    const fromStorage = loadMixFromStorage();
    if (fromStorage) return fromStorage;
  }
  return {
    levels: { ...DEFAULT_MIXER_LEVELS },
    masterVolumePercent: 80,
    preset: 'nostalgic' as PresetSelection,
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
  const [rickshawPassing, setRickshawPassing] = useState(false);

  const [masterVolumePercent, setMasterVolumePercent] = useState(
    initialMixRef.current.masterVolumePercent
  );
  const [mixerLevels, setMixerLevels] = useState<MixerLevels>(
    () => ({ ...initialMixRef.current.levels })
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
  const studySettingsRef = useRef<StudySettings>(studySettings);
  const studyRuntimeRef = useRef<StudyRuntime>(studyRuntime);

  useEffect(() => {
    mixerLevelsRef.current = mixerLevels;
  }, [mixerLevels]);

  useEffect(() => {
    studySettingsRef.current = studySettings;
    saveStudySettings(studySettings);
  }, [studySettings]);

  useEffect(() => {
    studyRuntimeRef.current = studyRuntime;
  }, [studyRuntime]);

  // Persist current mix whenever sliders, master volume, or preset change
  useEffect(() => {
    saveMixToStorage({
      levels: mixerLevels,
      masterVolumePercent,
      preset: activeListenPreset,
    });
  }, [mixerLevels, masterVolumePercent, activeListenPreset]);

  // Persistent Web Audio lifecycle across / <-> /listen
  useEffect(() => {
    const engine = new RainAudioEngine();
    engineRef.current = engine;

    // Seed engine with initial restored mix & filter
    const init = initialMixRef.current;
    engine.setMasterVolumePercent(init.masterVolumePercent);
    const layerIds: MixerLayerId[] = [
      'seamlessRain',
      'tinRoof',
      'nightDownpour',
      'metalRoof',
      'rickshawBell',
    ];
    for (const id of layerIds) {
      engine.setLayerLevel(id, init.levels[id], 0.03);
    }

    const unsubLoading = engine.onLoadingChange((loading) => {
      setIsLoadingAudio(loading);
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
      setMixerLevels(parsed.levels);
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
          0.4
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
        gsap.set('.reveal-block, .reveal-card', { y: 0, opacity: 1 });
        return;
      }

      gsap.from('.hero-letter-inner', {
        yPercent: 105,
        duration: 1.05,
        stagger: 0.04,
        ease: 'power3.out',
        clearProps: 'transform',
      });

      gsap.to('.hero-title', {
        yPercent: -14,
        ease: 'none',
        scrollTrigger: {
          trigger: '#hero',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });

      gsap.to('.hero-radio-cutout', {
        yPercent: -5,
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
          y: 20,
          opacity: 0,
          duration: 0.75,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: el,
            start: 'top 90%',
            once: true,
          },
        });
      });

      gsap.from('.reveal-card', {
        y: 18,
        opacity: 0,
        duration: 0.6,
        stagger: 0.07,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '#moods',
          start: 'top 86%',
          once: true,
        },
      });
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
    engineRef.current?.crossfadeToPreset(endLevels, preset.filter, MOOD_CROSSFADE_SECONDS);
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
      <PageTransitionOverlay phase={wipePhase} />

      {route === 'listen' ? (
        <ListenPage
          isPlaying={isPlaying}
          isLoadingAudio={isLoadingAudio}
          rickshawPassing={rickshawPassing}
          masterVolumePercent={masterVolumePercent}
          levels={mixerLevels}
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
          <main>
            <HeroSection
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

          <Footer onNavigateListen={() => navigateWithCobaltWipe('listen')} />

          <NowPlayingBar
            visible={hasStartedAudio || isPlaying}
            isPlaying={isPlaying}
            isLoadingAudio={isLoadingAudio}
            activeMood={activeMood}
            onTogglePlay={handleTogglePlay}
            onOpenMixer={() => navigateWithCobaltWipe('listen')}
          />
        </>
      )}
    </div>
  );
}
