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
          ? 'mt-8 rounded-[32px] bg-[#F5F0E6] text-[#0E1A80] p-6 sm:p-10 shadow-[0_20px_52px_rgba(8,14,96,0.34)]'
          : 'mt-10 rounded-[28px] border border-[#2236E8]/22 bg-[#FFFFFF]/55 text-[#0E1A80] p-6 sm:p-9'
      }
    >
      <article key={mood.id} className="animate-poem-fade">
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

          <div className="lg:col-span-5 flex flex-col justify-between gap-5 lg:border-l lg:border-[#2236E8]/18 lg:pl-8">
            <p className="font-serif text-xl sm:text-2xl leading-[1.48] text-[#0E1A80]/90 max-w-[44ch]">
              {mood.poem.meaning}
            </p>

            <div className="pt-2 border-t border-[#2236E8]/15 flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <p lang="bn" className="font-bengali text-base font-medium text-[#2236E8]">
                  {mood.poem.title}
                </p>
                <p className="font-mono text-xs text-[#0E1A80]/75">
                  {mood.poem.poet}
                </p>
              </div>

              <a
                href={mood.poem.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Read ${mood.poem.title} on ${mood.poem.sourceLabel}`}
                className="inline-flex min-h-[44px] items-center gap-1.5 font-mono text-xs text-[#2236E8] underline underline-offset-4 hover:text-[#EE6A2C] transition-colors shrink-0"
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
