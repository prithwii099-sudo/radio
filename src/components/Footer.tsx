import { SOUND_CREDITS } from '../data/moods';

export function Footer() {
  const soundsLine = SOUND_CREDITS.map((s) => `${s.creator} (${s.title})`).join(' · ');

  return (
    <footer className="bg-[#F5F0E6] text-[#2236E8] px-5 sm:px-8 pt-20 pb-16 border-t border-[#2236E8]/15">
      <div className="mx-auto max-w-6xl flex flex-col gap-10">
        <p className="font-display font-bold text-5xl sm:text-7xl md:text-8xl leading-[0.94] tracking-[-0.02em] text-[#2236E8] text-balance">
          Come and{' '}
          <span className="font-script font-normal text-[1.18em] text-[#EE6A2C]">
            listen.
          </span>
        </p>

        <div className="border-t border-[#2236E8]/20 pt-6 flex flex-col gap-3 font-mono text-[11px] uppercase tracking-[0.18em] text-[#2236E8]/80">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <span>RAIN RADIO · DHAKA MONSOON</span>
            <span>FIELD RECORDINGS · WEB AUDIO · 2026</span>
          </div>
          <p className="text-[10px] leading-relaxed tracking-[0.14em] text-[#2236E8]/70">
            SOUNDS: {soundsLine}
          </p>
        </div>
      </div>
    </footer>
  );
}
