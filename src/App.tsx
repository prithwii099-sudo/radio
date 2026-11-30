import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { RainAudioEngine } from './audio/RainAudioEngine';
import {
  MOOD_CROSSFADE_SECONDS,
  clampPercent,
  getMixForMood,
  interpolateMix,
  interpolateMixerLevels,
} from './audio/presets';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { ListenPage } from './components/ListenPage';
import { MoodsSection } from './components/MoodsSection';
import { PageTransitionOverlay } from './components/PageTransitionOverlay';
import { PlayerSection } from './components/PlayerSection';
import {
  DEFAULT_FILTER_CONFIG,
  DEFAULT_MIXER_LEVELS,
  getListenPresetById,
  getMoodById,
  type MixerLayerId,
  type MixerLevels,
  type MoodId,
  type RainMix,
} from './data/moods';

gsap.registerPlugin(ScrollTrigger);

type AppRoute = 'home' | 'listen';

function readRouteFromPathname(): AppRoute {
  if (typeof window === 'undefined') return 'home';
  return window.location.pathname.replace(/\/+$/, '') === '/listen' ? 'listen' : 'home';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => readRouteFromPathname());
  const [wipePhase, setWipePhase] = useState<'idle' | 'entering' | 'exiting'>('idle');

  const [activeMood, setActiveMood] = useState<MoodId>('nostalgic');
  const [isPlaying, setIsPlaying] = useState(false);
  const [masterVolumePercent, setMasterVolumePercent] = useState(80);
  const [mixerLevels, setMixerLevels] = useState<MixerLevels>(() => ({ ...DEFAULT_MIXER_LEVELS }));
  const [activeListenPreset, setActiveListenPreset] = useState<MoodId | null>(null);
  const [activeFilterLabel, setActiveFilterLabel] = useState<string>(DEFAULT_FILTER_CONFIG.label);
  const [currentMix, setCurrentMix] = useState<RainMix>(() => getMixForMood('nostalgic'));

  const rootRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RainAudioEngine | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const sliderRafRef = useRef<number | null>(null);
  const mixRafRef = useRef<number | null>(null);
  const transitionTimersRef = useRef<number[]>([]);

  const mixerLevelsRef = useRef<MixerLevels>(mixerLevels);
  const currentMixRef = useRef<RainMix>(currentMix);

  useEffect(() => {
    mixerLevelsRef.current = mixerLevels;
  }, [mixerLevels]);

  useEffect(() => {
    currentMixRef.current = currentMix;
  }, [currentMix]);

  // Persistent Web Audio lifecycle across / <-> /listen; stops cleanly when leaving site
  useEffect(() => {
    const engine = new RainAudioEngine();
    engineRef.current = engine;

    const handlePageHide = () => {
      engine.pause();
    };

    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      if (sliderRafRef.current !== null) window.cancelAnimationFrame(sliderRafRef.current);
      if (mixRafRef.current !== null) window.cancelAnimationFrame(mixRafRef.current);
      for (const t of transitionTimersRef.current) window.clearTimeout(t);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Browser back/forward button routing
  useEffect(() => {
    const onPopState = () => {
      setRoute(readRouteFromPathname());
      window.scrollTo(0, 0);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Lenis smooth scroll + GSAP ScrollTrigger choreography on page one (respects prefers-reduced-motion)
  useEffect(() => {
    if (route !== 'home') return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = motionQuery.matches;

    let lenis: Lenis | null = null;
    let tickerFn: ((time: number) => void) | null = null;

    if (!reduced) {
      lenis = new Lenis({
        duration: 1.15,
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
        yPercent: 110,
        duration: 1.15,
        stagger: 0.045,
        ease: 'power3.out',
        clearProps: 'transform',
      });

      gsap.to('.hero-title', {
        yPercent: -18,
        ease: 'none',
        scrollTrigger: {
          trigger: '#hero',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });

      gsap.to('.hero-radio-cutout', {
        yPercent: -6,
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
          y: 28,
          opacity: 0,
          duration: 0.85,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: el,
            start: 'top 88%',
            once: true,
          },
        });
      });

      gsap.from('.reveal-card', {
        y: 22,
        opacity: 0,
        duration: 0.65,
        stagger: 0.08,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '#moods',
          start: 'top 84%',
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

      const nextUrl = targetRoute === 'listen' ? '/listen' : '/';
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
    [route]
  );

  const scrollToSection = useCallback((selector: string) => {
    const target = document.querySelector<HTMLElement>(selector);
    if (!target) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target, { duration: 1.1 });
    } else {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  const applyPresetCrossfade = useCallback((moodId: MoodId) => {
    const preset = getListenPresetById(moodId);
    setActiveMood(moodId);
    setActiveListenPreset(moodId);
    setActiveFilterLabel(preset.filter.label);

    if (sliderRafRef.current !== null) {
      window.cancelAnimationFrame(sliderRafRef.current);
      sliderRafRef.current = null;
    }
    if (mixRafRef.current !== null) {
      window.cancelAnimationFrame(mixRafRef.current);
      mixRafRef.current = null;
    }

    const startLevels = { ...mixerLevelsRef.current };
    const endLevels = preset.levels;
    const startMix = { ...currentMixRef.current };
    const endMix = getMixForMood(moodId);

    const startTime = performance.now();
    const durationMs = MOOD_CROSSFADE_SECONDS * 1000;

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      setMixerLevels(interpolateMixerLevels(startLevels, endLevels, progress));
      setCurrentMix(interpolateMix(startMix, endMix, progress));
      if (progress < 1) {
        sliderRafRef.current = window.requestAnimationFrame(step);
      } else {
        sliderRafRef.current = null;
      }
    };

    sliderRafRef.current = window.requestAnimationFrame(step);
    engineRef.current?.crossfadeToPreset(endLevels, preset.filter, MOOD_CROSSFADE_SECONDS);
  }, []);

  const handleTogglePlay = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;

    if (isPlaying) {
      engine.pause();
      setIsPlaying(false);
    } else {
      engine.setMasterVolumePercent(masterVolumePercent);
      const ok = await engine.play();
      if (ok) setIsPlaying(true);
    }
  }, [isPlaying, masterVolumePercent]);

  const handleHeroTuneIn = useCallback(async () => {
    const engine = engineRef.current;
    if (engine && !isPlaying) {
      engine.setMasterVolumePercent(masterVolumePercent);
      const ok = await engine.play();
      if (ok) setIsPlaying(true);
    }
    navigateWithCobaltWipe('listen');
  }, [isPlaying, masterVolumePercent, navigateWithCobaltWipe]);

  const handleMasterVolumeNormalized = useCallback((valueNormalized: number) => {
    const pct = clampPercent(valueNormalized * 100);
    setMasterVolumePercent(pct);
    engineRef.current?.setMasterVolumePercent(pct);
  }, []);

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
    setActiveListenPreset(null);
    setMixerLevels((prev) => ({ ...prev, [layerId]: clean }));
    engineRef.current?.setLayerLevel(layerId, clean, 0.08);
  }, []);

  const handlePageOneMoodSelect = useCallback(
    (moodId: MoodId, shouldScroll: boolean) => {
      applyPresetCrossfade(moodId);
      if (shouldScroll) {
        scrollToSection('#player');
      }
    },
    [applyPresetCrossfade, scrollToSection]
  );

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
          masterVolumePercent={masterVolumePercent}
          levels={mixerLevels}
          activePreset={activeListenPreset}
          activeFilterLabel={activeFilterLabel}
          onTogglePlay={handleTogglePlay}
          onMasterVolumeChange={handleMasterVolumePercent}
          onLayerChange={handleLayerSliderChange}
          onSelectPreset={applyPresetCrossfade}
          onNavigateHome={() => navigateWithCobaltWipe('home')}
        />
      ) : (
        <>
          <main>
            <HeroSection
              rainDensity={activePreset.rainStreakDensity}
              rainSpeed={activePreset.rainStreakSpeed}
              onTuneInClick={handleHeroTuneIn}
            />

            <MoodsSection
              activeMood={activeMood}
              onSelectMood={(moodId) => handlePageOneMoodSelect(moodId, true)}
            />

            <PlayerSection
              activeMood={activeMood}
              isPlaying={isPlaying}
              masterVolume={masterVolumePercent / 100}
              currentMix={currentMix}
              onTogglePlay={handleTogglePlay}
              onSelectMood={(moodId) => handlePageOneMoodSelect(moodId, false)}
              onMasterVolumeChange={handleMasterVolumeNormalized}
            />
          </main>

          <Footer />
        </>
      )}
    </div>
  );
}
