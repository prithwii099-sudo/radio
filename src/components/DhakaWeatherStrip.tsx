import { useEffect, useState } from 'react';
import { getMoodById, type MoodId } from '../data/moods';
import { fetchDhakaWeather, type DhakaWeatherReport } from '../weather/dhakaWeather';

interface DhakaWeatherStripProps {
  activeMood: MoodId;
  onMatchMood: (moodId: MoodId) => void;
}

export function DhakaWeatherStrip({ activeMood, onMatchMood }: DhakaWeatherStripProps) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [report, setReport] = useState<DhakaWeatherReport | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    fetchDhakaWeather(controller.signal)
      .then((data) => {
        if (!mounted) return;
        setReport(data);
        setStatus('ready');
      })
      .catch(() => {
        if (!mounted || controller.signal.aborted) return;
        setStatus('error');
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, []);

  const matchedMood = report ? getMoodById(report.matchedMood) : null;
  const isAlreadyMatched = report ? activeMood === report.matchedMood : false;

  return (
    <section
      id="dhaka-weather"
      aria-label="Live weather in Dhaka"
      className="bg-[#2236E8] text-[#F5F0E6] py-16 sm:py-20 px-5 sm:px-8 border-t border-[#F5F0E6]/15"
    >
      <div className="mx-auto max-w-6xl reveal-block">
        <div className="rounded-[28px] bg-[#0E1A80]/55 border border-[#F5F0E6]/20 p-7 sm:p-10 md:p-12 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          <div className="max-w-[60ch]">
            <h2 className="font-display font-bold text-3xl sm:text-4xl md:text-5xl leading-[1.08] text-[#F5F0E6] text-balance">
              Is it raining in{' '}
              <span className="font-script font-normal text-[1.22em] text-[#EE6A2C]">
                Dhaka
              </span>{' '}
              right now?
            </h2>

            {status === 'loading' && (
              <p
                data-testid="dhaka-weather-status"
                className="mt-4 font-serif text-xl sm:text-2xl leading-[1.5] text-[#F5F0E6]/85"
              >
                Checking the sky over Dhaka (23.81°N, 90.41°E)...
              </p>
            )}

            {status === 'ready' && report && (
              <div data-testid="dhaka-weather-status" className="mt-4 space-y-2">
                <p className="font-serif text-2xl sm:text-3xl leading-[1.35] text-[#FFFFFF]">
                  {report.answer}
                </p>
                <p className="font-serif text-lg sm:text-xl text-[#F5F0E6]/85">
                  Right now: {report.conditionLabel}, {report.temperatureC}°C
                  {report.rainMm > 0 ? `, ${report.rainMm} mm rain` : ''}.
                </p>
              </div>
            )}

            {status === 'error' && (
              <p
                data-testid="dhaka-weather-status"
                className="mt-4 font-serif text-xl sm:text-2xl leading-[1.5] text-[#F5F0E6]/85"
              >
                Live weather telemetry is offline at the moment, though our Dhaka monsoon archive is
                always ready below.
              </p>
            )}
          </div>

          <div className="shrink-0 flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3">
            {status === 'ready' && report && matchedMood ? (
              <button
                type="button"
                onClick={() => onMatchMood(report.matchedMood)}
                data-testid="match-dhaka-weather-btn"
                className="inline-flex min-h-[48px] items-center gap-3 rounded-full bg-[#F5F0E6] px-6 py-3 font-serif text-lg sm:text-xl text-[#2236E8] hover:bg-[#FFFFFF] transition-colors cursor-pointer"
              >
                <span>
                  {isAlreadyMatched
                    ? `Matched to ${matchedMood.name}`
                    : `Match Dhaka’s weather (${matchedMood.name})`}
                </span>
                <span aria-hidden="true" className="text-[#EE6A2C]">
                  →
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onMatchMood('nostalgic')}
                className="inline-flex min-h-[48px] items-center gap-3 rounded-full bg-[#F5F0E6] px-6 py-3 font-serif text-lg text-[#2236E8] hover:bg-[#FFFFFF] transition-colors cursor-pointer"
              >
                <span>Play monsoon archive</span>
                <span aria-hidden="true" className="text-[#EE6A2C]">
                  →
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
