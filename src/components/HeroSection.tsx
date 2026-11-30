import { RainCanvas } from './RainCanvas';

interface HeroSectionProps {
  rainDensity: number;
  rainSpeed: number;
  tuningState: 'idle' | 'tuning' | 'tuned';
  getAudioEnergy: () => number;
  onTuneInClick: () => void;
  onNavigateListen: () => void;
}

const TITLE_WORDS = ['RAIN', 'RADIO'];

export function HeroSection({
  rainDensity,
  rainSpeed,
  tuningState,
  getAudioEnergy,
  onTuneInClick,
  onNavigateListen,
}: HeroSectionProps) {
  const isTuned = tuningState === 'tuning' || tuningState === 'tuned';

  return (
    <section
      id="hero"
      data-tuning-state={tuningState}
      className="hero-section relative min-h-[92vh] sm:min-h-screen flex flex-col justify-between overflow-hidden bg-[#2236E8] text-[#F5F0E6] px-4 pt-5 pb-12 sm:px-8 sm:pt-7 sm:pb-16"
    >
      {/* Subtle wavy blue shapes */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-0" aria-hidden="true">
        <div
          className="absolute -bottom-[28%] -left-[15%] h-[78%] w-[130%] rounded-[48%] bg-[#FFFFFF]/[0.06]"
          style={{ transform: 'rotate(-4deg)' }}
        />
        <div
          className="absolute -bottom-[38%] -right-[10%] h-[74%] w-[122%] rounded-[46%] bg-[#FFFFFF]/[0.05]"
          style={{ transform: 'rotate(3deg)' }}
        />
      </div>

      {/* Audio-reactive + cursor-interactive falling rain over title & radio */}
      <RainCanvas
        density={rainDensity}
        speedMultiplier={rainSpeed}
        tuningIntensity={isTuned ? 1 : 0.3}
        getAudioEnergy={getAudioEnergy}
      />

      {/* Minimal Navigation Bar (>=44px touch targets, sentence case) */}
      <header className="relative z-30 mx-auto flex w-full max-w-7xl items-center justify-between gap-4 border-b border-[#F5F0E6]/22 pb-3">
        <a
          href="#hero"
          className="inline-flex min-h-[44px] items-center font-serif text-xl sm:text-2xl text-[#F5F0E6] whitespace-nowrap shrink-0"
        >
          Rain Radio
        </a>
        <nav aria-label="Primary navigation" className="flex items-center gap-2 sm:gap-5">
          <a
            href="#moods"
            className="inline-flex min-h-[44px] items-center px-3 font-serif text-lg text-[#F5F0E6]/90 hover:text-[#FFFFFF] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
          >
            Moods
          </a>
          <a
            href="#liner-notes"
            className="hidden sm:inline-flex min-h-[44px] items-center px-3 font-serif text-lg text-[#F5F0E6]/90 hover:text-[#FFFFFF] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
          >
            Liner notes
          </a>
          <a
            href="/listen"
            onClick={(e) => {
              e.preventDefault();
              onNavigateListen();
            }}
            className="inline-flex min-h-[44px] items-center px-3 font-serif text-lg text-[#F5F0E6] hover:text-[#EE6A2C] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
          >
            Mixer
          </a>
        </nav>
      </header>

      {/* Center Composition: Huge RAIN RADIO + Overlapping Cutout + Warm Dial Glow + Script & Bengali */}
      <div className="relative z-20 mx-auto my-auto flex w-full max-w-[1440px] flex-col items-center pt-6 pb-4 sm:pt-8">
        {/* Giant full-width Didone display title — starts slightly soft off-station, snaps crisp on Tune In */}
        <h1
          aria-label="Rain Radio"
          className={`hero-title relative z-10 flex w-full items-center justify-center gap-[0.22em] font-display font-black uppercase text-[#F5F0E6] text-[clamp(3.15rem,14.2vw,13.5rem)] leading-[0.95] tracking-[-0.03em] select-none transition-[filter,opacity] duration-700 ease-out motion-reduce:transition-none ${
            isTuned
              ? 'blur-0 opacity-100'
              : 'blur-[3px] opacity-80 motion-reduce:blur-0 motion-reduce:opacity-100'
          }`}
        >
          {TITLE_WORDS.map((word, wIdx) => (
            <span key={word} className="inline-flex">
              {Array.from(word).map((char, cIdx) => (
                <span key={`${wIdx}-${cIdx}`} className="inline-block overflow-hidden py-2 -my-2">
                  <span className="hero-letter-inner inline-block">{char}</span>
                </span>
              ))}
            </span>
          ))}
        </h1>

        {/* Real Photographic Cutout overlapping the letters + unlit-to-warm CSS dial glow */}
        <div className="hero-radio-cutout relative z-20 -mt-5 sm:-mt-12 md:-mt-20 lg:-mt-24 w-[240px] sm:w-[340px] md:w-[410px] lg:w-[450px]">
          <img
            src="/assets/radio-cutout.png"
            alt="Vintage wooden tube radio receiver"
            referrerPolicy="no-referrer"
            className="relative z-10 h-auto w-full object-contain drop-shadow-[0_32px_48px_rgba(8,14,96,0.75)] select-none"
          />
          {/* Unlit glass tint over dial window when off-station, clears smoothly on Tune In */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute left-[21.5%] top-[17%] w-[57%] h-[20.5%] z-15 rounded-[6px] bg-[#0B1240]/70 transition-opacity duration-700 ${
              isTuned ? 'opacity-0' : 'opacity-100'
            }`}
          />
          {/* Warm amber filament glow aligned over the real glass tuning dial */}
          <div
            aria-hidden="true"
            data-testid="hero-dial-glow"
            className={`pointer-events-none absolute left-[20%] top-[15.5%] w-[60%] h-[24%] z-20 rounded-xl transition-opacity duration-700 ${
              isTuned ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(238, 106, 44, 0.62) 0%, rgba(255, 192, 120, 0.28) 55%, rgba(238, 106, 44, 0) 100%)',
              mixBlendMode: 'screen',
            }}
          />
        </div>

        {/* Lower-left orange script + Bengali বর্ষা + warm first-person line, lower-right Tune in CTA */}
        <div className="relative z-30 mt-4 sm:-mt-2 flex w-full max-w-6xl flex-col lg:flex-row lg:items-end lg:justify-between gap-7 px-1 sm:px-4">
          <div className="self-start max-w-[54ch]">
            <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
              <p
                aria-label="Monsoon"
                className="-rotate-3 font-script text-[clamp(3.3rem,7.2vw,5.75rem)] leading-[0.86] text-[#EE6A2C] select-none"
              >
                Monsoon
              </p>
              <span
                lang="bn"
                className="font-bengali text-3xl sm:text-4xl md:text-5xl font-medium text-[#F5F0E6]/95 leading-none"
              >
                বর্ষা
              </span>
            </div>

            <p className="mt-4 font-serif text-xl sm:text-2xl leading-[1.45] text-[#F5F0E6]/92">
              I grew up in Dhaka listening to rain drum on corrugated tin roofs. Pick a mood, step
              into the storm, and tune the city’s rain.
            </p>
          </div>

          <button
            type="button"
            onClick={onTuneInClick}
            disabled={tuningState === 'tuning'}
            data-testid="hero-tune-in"
            className="group self-start lg:self-end inline-flex min-h-[52px] items-center gap-4 rounded-full bg-[#F5F0E6] pl-6 pr-2.5 py-2 font-serif text-xl text-[#2236E8] shadow-[0_14px_34px_rgba(12,20,104,0.34)] transition-opacity duration-200 hover:bg-[#FFFFFF] disabled:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{tuningState === 'tuning' ? 'Tuning in...' : 'Tune in'}</span>
            <span
              aria-hidden="true"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#EE6A2C] text-[#FFFFFF] text-base transition-transform duration-200 group-hover:translate-x-0.5"
            >
              →
            </span>
          </button>
        </div>
      </div>

      {/* Clean structural bottom spacing without filler micro-labels */}
      <div className="relative z-20 mx-auto w-full max-w-7xl border-t border-[#F5F0E6]/18 pt-4" />
    </section>
  );
}
