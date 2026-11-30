import { SOUND_LINER_NOTES } from '../data/moods';

export function LinerNotesSection() {
  return (
    <section
      id="liner-notes"
      aria-label="Field recording liner notes"
      className="bg-[#F5F0E6] text-[#0E1A80] py-16 sm:py-24 px-5 sm:px-8 border-t border-[#2236E8]/15"
    >
      <div className="mx-auto max-w-6xl reveal-block">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Sleeve left column: vinyl sleeve title + Dhaka context (<70ch) */}
          <div className="lg:col-span-5">
            <h2 className="font-display font-bold text-4xl sm:text-5xl leading-[1.06] text-[#2236E8] text-balance">
              Liner{' '}
              <span className="font-script font-normal text-[1.24em] text-[#EE6A2C]">
                notes.
              </span>
            </h2>
            <p className="mt-5 max-w-[42ch] font-serif text-xl sm:text-2xl leading-[1.5] text-[#0E1A80]/90">
              Every drop you hear is a real microphone recording—never synthesized noise. Each track
              starts at a randomized point and drifts gently so no two minutes repeat.
            </p>
            <p className="mt-4 font-bengali text-2xl font-medium text-[#2236E8]" lang="bn">
              বর্ষা · ঢাকা
            </p>
          </div>

          {/* Sleeve right column: physical LP tracklist credit block */}
          <div className="lg:col-span-7 border-y border-[#2236E8]/25 divide-y divide-[#2236E8]/18">
            {SOUND_LINER_NOTES.map((note) => (
              <div
                key={note.trackNo}
                className="py-5 grid grid-cols-12 gap-3 items-baseline"
              >
                <div className="col-span-2 sm:col-span-1 font-mono text-xs text-[#2236E8] tabular-nums">
                  {note.trackNo}
                </div>
                <div className="col-span-10 sm:col-span-6">
                  <p className="font-serif text-xl sm:text-2xl leading-snug text-[#0E1A80]">
                    {note.title}
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#2236E8]/85">
                    Recorded by {note.author}
                  </p>
                </div>
                <div className="col-span-10 col-start-3 sm:col-span-5 sm:col-start-auto sm:text-right">
                  <p className="font-serif text-lg text-[#2236E8]">
                    Feeds {note.feeds}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#0E1A80]/70">
                    {note.licence}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
