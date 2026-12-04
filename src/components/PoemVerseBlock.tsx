import { getMoodById, type MoodId } from '../data/moods';

interface PoemVerseBlockProps {
  activeMood: MoodId;
  variant: 'landing' | 'listen';
}

/**
 * Displays the active mood's Rabindranath Tagore verse in large Noto Serif Bengali,
 * crossfading across moods with an original English paraphrase, poem title, and Bangla Wikisource link.
 */
export function PoemVerseBlock({ activeMood, variant }: PoemVerseBlockProps) {
  const isListen = variant === 'listen';
  const mood = getMoodById(activeMood);

  return (
    <section
      aria-label="Monsoon verse"
      data-testid={`poem-block-${variant}`}
      className={
        isListen
          ? 'mt-8 rounded-[28px] bg-[#F5F0E6] text-[#0E1A80] p-6 sm:p-10 shadow-[0_24px_60px_rgba(8,14,96,0.36)]'
          : 'mt-8 sm:mt-10 rounded-[24px] border border-[#2236E8]/15 bg-[#FFFFFF] text-[#0E1A80] p-6 sm:p-10'
      }
    >
      <article key={mood.id} className="animate-poem-fade">
        <div className="flex flex-wrap items-baseline justify-between gap-3 pb-4 mb-6 border-b border-[#2236E8]/15">
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#B8430F] font-medium">
            Verse {mood.number} / Monsoon anthology
          </span>
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#0E1A80]/82">
            {mood.name}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          <blockquote lang="bn" className="lg:col-span-7">
            <p className="font-bengali text-2xl sm:text-3xl md:text-[2.15rem] font-medium leading-[1.68] text-[#0E1A80]">
              {mood.poem.lines.map((line, idx) => (
                <span key={idx} className="block">
                  {line}
                </span>
              ))}
            </p>
          </blockquote>

          <div className="lg:col-span-5 flex flex-col justify-between gap-5 lg:border-l lg:border-[#2236E8]/16 lg:pl-8">
            <p className="font-serif text-xl sm:text-2xl leading-[1.48] text-[#0E1A80]/92 max-w-[44ch]">
              {mood.poem.meaning}
            </p>

            <div className="pt-3 border-t border-[#2236E8]/14 flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <p lang="bn" className="font-bengali text-base font-medium text-[#2236E8]">
                  {mood.poem.title}
                </p>
                <p className="font-mono text-xs text-[#0E1A80]/85">
                  {mood.poem.poet}
                </p>
              </div>

              <a
                href={mood.poem.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Read ${mood.poem.title} on ${mood.poem.sourceLabel}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 font-mono text-xs text-[#2236E8] underline underline-offset-4 hover:text-[#EE6A2C] transition-colors whitespace-nowrap shrink-0"
              >
                <span>{mood.poem.sourceLabel}</span>
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          </div>
        </div>
      </article>
    </section>
  );
}

