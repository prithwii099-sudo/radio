import { getMoodById, type MoodId } from '../data/moods';
import { RainCanvas } from './RainCanvas';

interface HeroSectionProps {
  activeMoodId: MoodId;
  rainDensity: number;
  rainSpeed: number;
  tuningState: 'idle' | 'tuning' | 'tuned';
  getAudioEnergy: () => number;
  onTuneInClick: () => void;
  onNavigateListen: () => void;
}

const TITLE_WORDS = ['RAIN', 'RADIO'];

export function HeroSection({
  activeMoodId,
  rainDensity,
  rainSpeed,
  tuningState,
  getAudioEnergy,
  onTuneInClick,
  onNavigateListen,
}: HeroSectionProps) {
  const isTuned = tuningState === 'tuning' || tuningState === 'tuned';
  const activeMood = getMoodById(activeMoodId);

  return (
    <section
      id="hero"
      data-tuning-state={tuningState}
      className="hero-section relative min-h-[94vh] sm:min-h-screen flex flex-col justify-between overflow-hidden bg-[#2236E8] text-[#F5F0E6] px-4 pt-5 pb-8 sm:px-8 sm:pt-7 sm:pb-10"
    >
      {/* Subtle architectural monsoon curves & deep depth gradient behind receiver */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-0" aria-hidden="true">
        <div
          className="absolute left-1/2 top-[34%] -translate-x-1/2 -translate-y-1/2 h-[540px] w-[540px] sm:h-[680px] sm:w-[680px] rounded-full"
          style={{
            background:
              'radial-gradient(circle at center, rgba(14, 26, 128, 0.56) 0%, rgba(14, 26, 128, 0.18) 46%, rgba(34, 54, 232, 0) 74%)',
          }}
        />
        <div
          className="absolute -bottom-[28%] -left-[15%] h-[78%] w-[130%] rounded-[48%] bg-[#FFFFFF]/[0.055]"
          style={{ transform: 'rotate(-4deg)' }}
        />
        <div
          className="absolute -bottom-[38%] -right-[10%] h-[74%] w-[122%] rounded-[46%] bg-[#FFFFFF]/[0.045]"
          style={{ transform: 'rotate(3deg)' }}
        />
      </div>

      {/* Audio-reactive + cursor-interactive falling rain over title & radio */}
      <RainCanvas
        density={rainDensity}
        speedMultiplier={rainSpeed}
        tuningIntensity={isTuned ? 1 : 0.34}
        getAudioEnergy={getAudioEnergy}
      />

      {/* Minimal 3-zone Top Navigation Bar (>=44px touch targets, single-line links) */}
      <header className="relative z-30 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 sm:gap-6 border-b border-[#F5F0E6]/22 pb-3">
        <a
          href="#hero"
          className="inline-flex min-h-[44px] items-center font-serif text-xl sm:text-2xl text-[#F5F0E6] whitespace-nowrap shrink-0"
        >
          Rain Radio
        </a>
        <nav aria-label="Primary navigation" className="flex items-center gap-1 sm:gap-6">
          <a
            href="#moods"
            className="inline-flex min-h-[44px] items-center px-2 sm:px-2.5 font-serif text-base sm:text-lg text-[#F5F0E6]/92 hover:text-[#FFFFFF] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
          >
            Moods
          </a>
          <a
            href="#dhaka-weather"
            className="hidden md:inline-flex min-h-[44px] items-center px-2.5 font-serif text-lg text-[#F5F0E6]/92 hover:text-[#FFFFFF] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
          >
            Dhaka sky
          </a>
          <a
            href="#liner-notes"
            className="hidden sm:inline-flex min-h-[44px] items-center px-2.5 font-serif text-lg text-[#F5F0E6]/92 hover:text-[#FFFFFF] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
          >
            Liner notes
          </a>
          <a
            href="/listen"
            onClick={(e) => {
              e.preventDefault();
              onNavigateListen();
            }}
            className="inline-flex min-h-[44px] items-center px-2 sm:px-2.5 font-serif text-base sm:text-lg text-[#F5F0E6] hover:text-[#EE6A2C] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
          >
            Mixer
          </a>
        </nav>
      </header>

      {/* Centerpiece: Monumental RAIN RADIO + Overlapping Tube Radio + Station Dial Stamp */}
      <div className="relative z-20 mx-auto my-auto flex w-full max-w-6xl flex-col items-center py-6 sm:py-8">
        {/* Giant full-width Didone display title — starts softly off-station, snaps crisp on Tune In */}
        <h1
          aria-label="Rain Radio"
          className={`hero-title relative z-10 flex w-full items-center justify-center gap-[0.22em] font-display font-black uppercase text-[#F5F0E6] text-[clamp(3.1rem,13.5vw,12.25rem)] leading-[0.94] tracking-[-0.03em] select-none transition-[filter,opacity] duration-700 ease-out motion-reduce:transition-none ${
            isTuned
              ? 'blur-0 opacity-100'
              : 'blur-[2.5px] opacity-85 motion-reduce:blur-0 motion-reduce:opacity-100'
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

        {/* Real Photographic Cutout overlapping the letters + warm dial glow */}
        <div className="hero-radio-cutout relative z-20 -mt-5 sm:-mt-12 md:-mt-18 lg:-mt-22 flex flex-col items-center">
          <button
            type="button"
            onClick={onTuneInClick}
            disabled={tuningState === 'tuning'}
            aria-label={`Tune in to ${activeMood.frequencyKc} ${activeMood.name} on vintage radio receiver`}
            className="group relative w-[236px] sm:w-[330px] md:w-[396px] lg:w-[440px] rounded-2xl cursor-pointer focus-visible:outline-2 focus-visible:outline-[#EE6A2C] focus-visible:outline-offset-4 disabled:cursor-wait"
          >
            <img
              src="/assets/images/radio-cutout.webp"
              srcSet="/assets/images/radio-cutout-480.webp 480w, /assets/images/radio-cutout.webp 805w"
              sizes="(max-width: 639px) 236px, (max-width: 767px) 330px, (max-width: 1023px) 396px, 440px"
              width={805}
              height={595}
              decoding="async"
              fetchPriority="high"
              alt="Vintage wooden RCA Victor tube radio receiver"
              referrerPolicy="no-referrer"
              className="relative z-10 h-auto w-full object-contain drop-shadow-[0_34px_52px_rgba(8,14,96,0.8)] transition-transform duration-500 ease-out group-hover:scale-[1.018] motion-reduce:transition-none motion-reduce:group-hover:scale-100 select-none"
            />
            {/* Unlit glass tint over dial window when off-station, clears smoothly on hover/focus or Tune In */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute left-[21.5%] top-[17%] w-[57%] h-[20.5%] z-15 rounded-[6px] bg-[#0B1240]/65 transition-opacity duration-500 ${
                isTuned ? 'opacity-0' : 'opacity-100 group-hover:opacity-20 group-focus-visible:opacity-20'
              }`}
            />
            {/* Warm amber filament glow aligned over the real glass tuning dial */}
            <div
              aria-hidden="true"
              data-testid="hero-dial-glow"
              className={`pointer-events-none absolute left-[20%] top-[15.5%] w-[60%] h-[24%] z-20 rounded-xl transition-opacity duration-500 ${
                isTuned ? 'opacity-100' : 'opacity-0 group-hover:opacity-75 group-focus-visible:opacity-75'
              }`}
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(238, 106, 44, 0.68) 0%, rgba(255, 192, 120, 0.32) 55%, rgba(238, 106, 44, 0) 100%)',
                mixBlendMode: 'screen',
              }}
            />
          </button>

          {/* Shortwave broadcast stamp beneath receiver */}
          <div className="mt-2.5 inline-flex flex-wrap items-baseline justify-center gap-x-2.5 sm:gap-x-3 gap-y-1 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.12em] sm:tracking-[0.18em] text-[#F5F0E6]/82">
            <span className="tabular-nums text-[#FFFFFF]">{activeMood.frequencyKc}</span>
            <span className="text-[#EE6A2C]" aria-hidden="true">/</span>
            <span>{activeMood.dhakaPlace}, Dhaka</span>
            <span className="text-[#EE6A2C]" aria-hidden="true">/</span>
            <span>{activeMood.name}</span>
          </div>
        </div>

        {/* Lower editorial spread aligned to max-w-6xl grid */}
        <div className="hero-lower-copy relative z-30 mt-6 sm:mt-4 flex w-full flex-col lg:flex-row lg:items-end lg:justify-between gap-7">
          <div className="self-start max-w-[52ch]">
            <p
              aria-label="Monsoon"
              className="-rotate-2 font-script text-[clamp(3.2rem,6.8vw,5.4rem)] leading-[0.86] text-[#EE6A2C] select-none"
            >
              Monsoon
            </p>

            <p className="mt-3.5 font-serif text-xl sm:text-2xl leading-[1.45] text-[#F5F0E6]/92">
              I grew up in Dhaka listening to rain drum on corrugated tin roofs. Pick a mood, step
              into the storm, and tune the city’s rain.
            </p>
          </div>

          <button
            type="button"
            onClick={onTuneInClick}
            disabled={tuningState === 'tuning'}
            data-testid="hero-tune-in"
            className="group self-start lg:self-end inline-flex min-h-[52px] items-center gap-4 rounded-full bg-[#F5F0E6] pl-6 pr-2.5 py-2 font-serif text-xl text-[#2236E8] shadow-[0_14px_34px_rgba(12,20,104,0.34)] transition-all duration-200 hover:bg-[#FFFFFF] hover:shadow-[0_18px_40px_rgba(12,20,104,0.42)] disabled:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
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

      {/* Bottom broadcast coordinate baseline & quiet scroll prompt */}
      <div className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between border-t border-[#F5F0E6]/20 pt-3 font-mono text-[11px] uppercase tracking-[0.14em] sm:tracking-[0.16em] text-[#F5F0E6]/85">
        <span>Dhaka 23.81°N 90.41°E</span>
        <a
          href="#moods"
          className="inline-flex min-h-[44px] items-center gap-2 text-[#F5F0E6]/92 hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0"
        >
          <span>Three moods</span>
          <span aria-hidden="true">↓</span>
        </a>
      </div>
    </section>
  );
}


