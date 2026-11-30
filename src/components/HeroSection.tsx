import { RainCanvas } from './RainCanvas';

interface HeroSectionProps {
  rainDensity: number;
  rainSpeed: number;
  onTuneInClick: () => void;
}

const TITLE_WORDS = ['RAIN', 'RADIO'];

function SparkleAccent({ className, delay = '0s' }: { className?: string; delay?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ animationDelay: delay }}
      className={`pointer-events-none sparkle-four-point animate-sparkle block ${className ?? ''}`}
    />
  );
}

export function HeroSection({ rainDensity, rainSpeed, onTuneInClick }: HeroSectionProps) {
  return (
    <section
      id="hero"
      className="hero-section relative min-h-[92vh] sm:min-h-screen flex flex-col justify-between overflow-hidden bg-[#2236E8] text-[#F5F0E6] px-4 pt-6 pb-14 sm:px-8 sm:pt-8 sm:pb-16"
    >
      {/* Subtle wavy blue shapes (strict cobalt palette, solid contour waves) */}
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

      {/* Falling canvas rain across the whole hero with mouse parallax */}
      <RainCanvas density={rainDensity} speedMultiplier={rainSpeed} />

      {/* Four-point CSS sparkle accents */}
      <SparkleAccent
        delay="0s"
        className="hidden sm:block absolute left-[5%] top-[14%] z-10 h-4 w-4 bg-[#F5F0E6]"
      />
      <SparkleAccent
        delay="1.5s"
        className="hidden sm:block absolute right-[6%] top-[16%] z-10 h-5 w-5 bg-[#FFFFFF]"
      />
      <SparkleAccent
        delay="2.7s"
        className="absolute left-[11%] bottom-[28%] z-10 h-3.5 w-3.5 bg-[#EE6A2C]"
      />
      <SparkleAccent
        delay="0.8s"
        className="absolute right-[9%] bottom-[24%] z-10 h-4 w-4 bg-[#F5F0E6]"
      />

      {/* Minimal Top Exhibition Bar */}
      <header className="relative z-30 mx-auto flex w-full max-w-7xl items-center justify-between gap-6 border-b border-[#F5F0E6]/20 pb-4">
        <a
          href="#hero"
          className="font-mono text-xs uppercase tracking-[0.24em] text-[#F5F0E6] whitespace-nowrap shrink-0"
        >
          RAIN RADIO
        </a>
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-6 sm:gap-8 font-mono text-[11px] uppercase tracking-[0.22em] text-[#F5F0E6]/85"
        >
          <a
            href="#moods"
            className="hover:text-[#FFFFFF] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
          >
            MOODS
          </a>
          <a
            href="/listen"
            onClick={(e) => {
              e.preventDefault();
              onTuneInClick();
            }}
            className="hover:text-[#FFFFFF] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
          >
            PLAYER
          </a>
        </nav>
      </header>

      {/* Center Exhibition Composition: Huge RAIN RADIO + Overlapping Photo Cutout + Lower-Left Script */}
      <div className="relative z-20 mx-auto my-auto flex w-full max-w-[1440px] flex-col items-center pt-8 pb-4 sm:pt-10">
        {/* Giant full-width Didone display title */}
        <h1
          aria-label="RAIN RADIO"
          className="hero-title relative z-10 flex w-full items-center justify-center gap-[0.22em] font-display font-black uppercase text-[#F5F0E6] text-[clamp(3.2rem,14.4vw,13.5rem)] leading-[0.95] tracking-[-0.03em] select-none"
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

        {/* Real Photographic Cutout overlapping the letters from the front, color-harmonized to the cobalt blue scene */}
        <div className="hero-radio-cutout relative z-20 -mt-5 sm:-mt-12 md:-mt-20 lg:-mt-24 w-[240px] sm:w-[340px] md:w-[410px] lg:w-[450px]">
          <img
            src="/assets/radio-cutout.png"
            alt="Vintage wooden tube radio receiver cutout"
            referrerPolicy="no-referrer"
            className="h-auto w-full object-contain drop-shadow-[0_32px_48px_rgba(8,14,96,0.75)] select-none"
          />
        </div>

        {/* Lower-left orange script word + lower-right pill CTA */}
        <div className="relative z-30 mt-3 sm:-mt-4 flex w-full max-w-6xl flex-col sm:flex-row sm:items-end sm:justify-between gap-6 px-2 sm:px-4">
          <div className="self-start">
            <p
              aria-label="Monsoon"
              className="-rotate-4 font-script text-[clamp(3.5rem,8vw,6.25rem)] leading-[0.85] text-[#EE6A2C] select-none"
            >
              Monsoon
            </p>
            <p className="mt-2 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.15em] sm:tracking-[0.22em] text-[#F5F0E6]/80">
              DHAKA SOUND ARCHIVE · LIVE WEB AUDIO
            </p>
          </div>

          <button
            type="button"
            onClick={onTuneInClick}
            className="group self-start sm:self-end inline-flex items-center gap-4 rounded-full bg-[#F5F0E6] pl-6 pr-2 py-2 font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#2236E8] shadow-[0_14px_34px_rgba(12,20,104,0.34)] transition-transform duration-200 hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>TUNE IN</span>
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#EE6A2C] text-[#FFFFFF] text-sm transition-transform duration-200 group-hover:translate-x-0.5"
            >
              →
            </span>
          </button>
        </div>
      </div>

      {/* Bottom hairline spacer */}
      <div className="relative z-20 mx-auto w-full max-w-7xl border-t border-[#F5F0E6]/18 pt-3 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.22em] text-[#F5F0E6]/65">
        <span>EXHIBITION NO. 04</span>
        <span>SCROLL TO EXPLORE</span>
      </div>
    </section>
  );
}
