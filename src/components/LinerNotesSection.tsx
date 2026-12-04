import { useMemo, useState } from 'react';
import { SOUND_CATEGORIES, SOUND_LIBRARY, formatDurationCompact, type SoundCategory } from '../data/soundLibrary';

type CreditFilter = 'all' | SoundCategory;

export function LinerNotesSection() {
  const [filter, setFilter] = useState<CreditFilter>('all');

  // 14 unique physical audio files (metal-roof is an EQ variation of A2 tin-roof.m4a)
  const archiveRecordings = useMemo(
    () => SOUND_LIBRARY.filter((entry) => entry.id !== 'metal-roof'),
    []
  );

  const visibleRecordings = useMemo(() => {
    if (filter === 'all') return archiveRecordings;
    return archiveRecordings.filter((entry) => entry.category === filter);
  }, [archiveRecordings, filter]);

  return (
    <section
      id="liner-notes"
      aria-label="Recording archive and attribution credits"
      className="bg-[#F5F0E6] text-[#0E1A80] py-14 sm:py-20 px-5 sm:px-8 border-t border-[#2236E8]/15"
    >
      <div className="mx-auto max-w-6xl reveal-block">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Sleeve left column: vinyl sleeve title + archival context */}
          <div className="lg:col-span-4">
            <h2 className="font-display font-bold text-4xl sm:text-5xl leading-[1.06] text-[#2236E8] text-balance">
              Liner{' '}
              <span className="font-script font-normal text-[1.24em] text-[#EE6A2C]">
                notes.
              </span>
            </h2>
            <p className="mt-4 max-w-[38ch] font-serif text-xl sm:text-2xl leading-[1.5] text-[#0E1A80]/90">
              Every drop you hear is a real field recording—never synthesized noise. Each track
              drifts smoothly and can be swapped across all five channels.
            </p>
            <p className="mt-3 max-w-[38ch] font-mono text-[11px] leading-[1.5] text-[#0E1A80]/72">
              External collection tracks carry linked Freesound source pages for full licence records.
            </p>
            <dl className="mt-8 pt-6 border-t border-[#2236E8]/20 grid grid-cols-3 gap-4 font-mono text-xs text-[#0E1A80]/88">
              <div>
                <dt className="text-[11px] uppercase tracking-[0.14em] text-[#2236E8]/88">Tapes</dt>
                <dd className="mt-1 font-serif text-2xl text-[#0E1A80] tabular-nums">
                  {archiveRecordings.length}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-[0.14em] text-[#2236E8]/88">Categories</dt>
                <dd className="mt-1 font-serif text-2xl text-[#0E1A80] tabular-nums">
                  {SOUND_CATEGORIES.length}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-[0.14em] text-[#2236E8]/88">Synth</dt>
                <dd className="mt-1 font-serif text-2xl text-[#0E1A80] tabular-nums">0</dd>
              </div>
            </dl>
          </div>

          {/* Sleeve right column: filterable 14-tape archival index */}
          <div className="lg:col-span-8">
            <div
              role="group"
              aria-label="Filter archive credits by category"
              className="flex flex-wrap gap-2 mb-5"
            >
              <button
                type="button"
                onClick={() => setFilter('all')}
                aria-pressed={filter === 'all'}
                className={`min-h-[38px] rounded-full px-4 py-1.5 font-mono text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === 'all'
                    ? 'bg-[#2236E8] text-[#FFFFFF]'
                    : 'border border-[#2236E8]/28 bg-[#FFFFFF]/70 text-[#0E1A80] hover:border-[#2236E8]'
                }`}
              >
                All ({archiveRecordings.length})
              </button>
              {SOUND_CATEGORIES.map((cat) => {
                const count = archiveRecordings.filter((r) => r.category === cat.id).length;
                const active = filter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFilter(cat.id)}
                    aria-pressed={active}
                    className={`min-h-[38px] rounded-full px-4 py-1.5 font-mono text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#2236E8] text-[#FFFFFF]'
                        : 'border border-[#2236E8]/28 bg-[#FFFFFF]/70 text-[#0E1A80] hover:border-[#2236E8]'
                    }`}
                  >
                    {cat.label} ({count})
                  </button>
                );
              })}
            </div>

            <div className="border-t border-[#2236E8]/25 grid grid-cols-1 sm:grid-cols-2 gap-x-6">
              {visibleRecordings.map((note) => (
                <article
                  key={note.id}
                  className="py-4 border-b border-[#2236E8]/18 flex flex-col justify-between gap-1.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#0E1A80]/75">
                      <span>
                        <span className="text-[#B8430F] font-medium tabular-nums">
                          {note.trackCode}
                        </span>{' '}
                        · {note.category}
                      </span>
                      <span className="tabular-nums">
                        {formatDurationCompact(note.durationSeconds)}
                      </span>
                    </div>
                    <h3 className="mt-1 font-serif text-xl leading-snug text-[#0E1A80]">
                      {note.shortTitle}
                    </h3>
                    <p className="mt-0.5 font-mono text-xs text-[#2236E8]">
                      By {note.creator}
                      {note.location ? ` · ${note.location}` : ''}
                    </p>
                  </div>
                  <p className="font-mono text-[11px] text-[#0E1A80]/80 flex flex-wrap items-center gap-x-2">
                    <span>{note.licence}</span>
                    <span>·</span>
                    <a
                      href={note.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#2236E8] underline underline-offset-4 hover:text-[#0E1A80]"
                    >
                      Source
                    </a>
                  </p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
