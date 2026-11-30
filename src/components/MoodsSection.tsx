import { MOODS, type MoodId } from '../data/moods';

interface MoodsSectionProps {
  activeMood: MoodId;
  onSelectMood: (moodId: MoodId) => void;
}

export function MoodsSection({ activeMood, onSelectMood }: MoodsSectionProps) {
  return (
    <section
      id="moods"
      className="bg-[#F5F0E6] text-[#2236E8] py-20 sm:py-28 px-5 sm:px-8"
    >
      <div className="mx-auto max-w-6xl">
        {/* Heading: "Three moods, one monsoon." (last two words in orange script) */}
        <div className="reveal-block flex flex-col md:flex-row md:items-end md:justify-between gap-6 pb-10 border-b border-[#2236E8]/20">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#2236E8]/75">
              THE MOODS
            </p>
            <h2 className="mt-3 font-display font-bold text-4xl sm:text-5xl md:text-6xl leading-[1.04] text-[#2236E8] text-balance">
              Three moods,{' '}
              <span className="font-script font-normal text-[1.28em] text-[#EE6A2C]">
                one monsoon.
              </span>
            </h2>
          </div>

          <p className="max-w-xs font-mono text-[11px] uppercase tracking-[0.18em] leading-relaxed text-[#2236E8]/80">
            SELECT A FIELD RECORDING PROFILE TO CROSSFADE THE RAIN.
          </p>
        </div>

        {/* Three tall rounded cards with full-bleed real photos + cobalt duotone overlay */}
        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
          {MOODS.map((mood) => {
            const isSelected = mood.id === activeMood;
            return (
              <button
                key={mood.id}
                type="button"
                onClick={() => onSelectMood(mood.id)}
                aria-pressed={isSelected}
                aria-label={`Select ${mood.name} mood — ${mood.monoLine}`}
                className={`reveal-card group relative aspect-[3/4] w-full overflow-hidden rounded-[28px] bg-[#2236E8] text-left text-[#FFFFFF] transition-transform duration-500 ease-out hover:-translate-y-2 cursor-pointer ${
                  isSelected
                    ? 'ring-[3px] ring-[#EE6A2C] ring-offset-4 ring-offset-[#F5F0E6]'
                    : ''
                }`}
              >
                {/* Full-bleed artwork scaling slightly on hover */}
                <div className={`absolute inset-0 ${mood.photoCropClass ?? ''}`}>
                  <img
                    src={mood.photoSrc}
                    alt={mood.photoAlt}
                    referrerPolicy="no-referrer"
                    style={{ objectPosition: mood.photoPosition }}
                    className="h-full w-full object-cover grayscale contrast-125 transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                </div>

                {/* Cobalt duotone overlay */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[#2236E8]/80 mix-blend-screen pointer-events-none"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[#2236E8]/55 mix-blend-multiply pointer-events-none"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-[#0E1768]/95 via-[#2236E8]/20 to-transparent pointer-events-none"
                />

                {/* Top-left number tag */}
                <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between p-6 sm:p-7">
                  <span className="font-mono text-xs font-medium uppercase tracking-[0.24em] text-[#FFFFFF] tabular-nums">
                    {mood.number}
                  </span>
                  {isSelected && (
                    <span className="h-2.5 w-2.5 rounded-full bg-[#EE6A2C]" aria-hidden="true" />
                  )}
                </div>

                {/* Bottom serif mood name + one line of mono text */}
                <div className="absolute inset-x-0 bottom-0 z-10 p-6 sm:p-7">
                  <h3 className="font-serif text-4xl sm:text-5xl leading-none text-[#FFFFFF]">
                    {mood.name}
                  </h3>
                  <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.16em] leading-relaxed text-[#F5F0E6]/90">
                    {mood.monoLine}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
