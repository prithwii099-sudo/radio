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
      className="bg-[#0E1A80] text-[#F5F0E6] py-14 sm:py-20 px-5 sm:px-8 border-t border-[#F5F0E6]/15"
    >
      <div className="mx-auto max-w-6xl reveal-block grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-end">
        <div className="lg:col-span-7">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F5F0E6]/88 mb-3">
            Live sky dispatch — Dhaka 23.81°N, 90.41°E
          </p>
          <h2 className="font-display font-bold text-4xl sm:text-5xl md:text-6xl leading-[1.04] text-[#F5F0E6] text-balance">
            Is it raining in{' '}
            <span className="font-script font-normal text-[1.22em] text-[#EE6A2C]">
              Dhaka
            </span>{' '}
            right now?
          </h2>

          {status === 'loading' && (
            <p
              data-testid="dhaka-weather-status"
              className="mt-5 font-serif text-xl sm:text-2xl leading-[1.5] text-[#F5F0E6]/85"
            >
              Checking the sky over Dhaka...
            </p>
          )}

          {status === 'ready' && report && (
            <div data-testid="dhaka-weather-status" className="mt-5 space-y-1.5">
              <p className="font-serif text-2xl sm:text-3xl leading-[1.32] text-[#FFFFFF]">
                {report.answer}
              </p>
              <p className="font-serif text-lg sm:text-xl text-[#F5F0E6]/82">
                Observed conditions: {report.conditionLabel}
                {report.rainMm > 0 ? ` with ${report.rainMm} mm rainfall` : ''}.
              </p>
            </div>
          )}

          {status === 'error' && (
            <p
              data-testid="dhaka-weather-status"
              className="mt-5 font-serif text-xl sm:text-2xl leading-[1.5] text-[#F5F0E6]/85"
            >
              Live weather telemetry is offline at the moment, though our Dhaka monsoon archive is
              always ready below.
            </p>
          )}
        </div>

        <div className="lg:col-span-5 flex flex-col items-start lg:items-end justify-between gap-6 border-t border-[#F5F0E6]/18 pt-6 lg:border-t-0 lg:border-l lg:border-[#F5F0E6]/18 lg:pt-0 lg:pl-10">
          {status === 'ready' && report && (
            <div className="lg:text-right">
              <p className="font-display font-bold text-6xl sm:text-7xl leading-none text-[#FFFFFF] tabular-nums">
                {report.temperatureC}°C
              </p>
              <p className="mt-2 font-mono text-xs uppercase tracking-[0.16em] text-[#F5F0E6]/88">
                {report.conditionLabel}
                {report.rainMm > 0 ? ` · ${report.rainMm} mm` : ''}
              </p>
            </div>
          )}

          {status === 'ready' && report && matchedMood ? (
            <button
              type="button"
              onClick={() => onMatchMood(report.matchedMood)}
              data-testid="match-dhaka-weather-btn"
              className="inline-flex min-h-[48px] max-w-full items-center justify-center gap-2.5 rounded-full bg-[#F5F0E6] px-5 sm:px-6 py-2.5 sm:py-3 font-serif text-base sm:text-xl text-[#2236E8] hover:bg-[#FFFFFF] transition-colors whitespace-normal sm:whitespace-nowrap text-center cursor-pointer"
            >
              <span>
                {isAlreadyMatched
                  ? `Matched to ${matchedMood.name}`
                  : `Match Dhaka’s weather (${matchedMood.name})`}
              </span>
              <span aria-hidden="true" className="text-[#B8430F] shrink-0">
                →
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onMatchMood('nostalgic')}
              className="inline-flex min-h-[48px] items-center gap-3 rounded-full bg-[#F5F0E6] px-6 py-3 font-serif text-lg text-[#2236E8] hover:bg-[#FFFFFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Play monsoon archive</span>
              <span aria-hidden="true" className="text-[#EE6A2C]">
                →
              </span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

