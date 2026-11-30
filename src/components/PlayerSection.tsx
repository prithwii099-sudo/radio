import { useEffect, useMemo, useState } from 'react';
import { MOODS, getMoodById, type MoodId, type RainMix } from '../data/moods';
import { computeWaveformBars, formatFilterReadout, formatMixSummary } from '../audio/presets';

interface PlayerSectionProps {
  activeMood: MoodId;
  isPlaying: boolean;
  masterVolume: number;
  currentMix: RainMix;
  onTogglePlay: () => void;
  onSelectMood: (moodId: MoodId) => void;
  onMasterVolumeChange: (value: number) => void;
}

const BAR_COUNT = 48;

export function PlayerSection({
  activeMood,
  isPlaying,
  masterVolume,
  currentMix,
  onTogglePlay,
  onSelectMood,
  onMasterVolumeChange,
}: PlayerSectionProps) {
  const currentMood = getMoodById(activeMood);
  const volumePercent = Math.round(masterVolume * 100);

  const [scrubIndex, setScrubIndex] = useState(18);
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (!isPlaying) return;
    let rafId: number;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(48, now - last) / 1000;
      last = now;
      setPhase((prev) => prev + dt * 2.2);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const bars = useMemo(
    () => computeWaveformBars(BAR_COUNT, phase, currentMix, isPlaying),
    [phase, currentMix, isPlaying]
  );

  return (
    <section
      id="player"
      className="bg-[#2236E8] text-[#F5F0E6] py-20 sm:py-28 px-5 sm:px-8"
    >
      <div className="mx-auto max-w-6xl">
        <div className="reveal-block mb-10 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#F5F0E6]/80">
            NOW BROADCASTING
          </p>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#F5F0E6]/80 tabular-nums">
            {formatFilterReadout(currentMood.audioProfile)} · {formatMixSummary(currentMix)}
          </p>
        </div>

        {/* Large Warm Cream Rounded Panel (Not a dial) */}
        <div className="reveal-block rounded-[32px] bg-[#F5F0E6] text-[#2236E8] p-6 sm:p-10 lg:p-12 shadow-[0_28px_64px_rgba(10,16,80,0.34)]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left: Current Mood Photo with 1.5s Smooth Crossfade */}
            <div className="lg:col-span-5">
              <div className="relative aspect-[3/4] w-full overflow-hidden rounded-[22px] bg-[#2236E8]">
                {MOODS.map((mood) => {
                  const visible = mood.id === activeMood;
                  return (
                    <div
                      key={mood.id}
                      aria-hidden={!visible}
                      style={{ transitionDuration: '1500ms' }}
                      className={`absolute inset-0 transition-opacity ease-in-out ${
                        visible ? 'opacity-100 z-10' : 'opacity-0 z-0'
                      }`}
                    >
                      <img
                        src={mood.photoSrc}
                        alt={mood.photoAlt}
                        referrerPolicy="no-referrer"
                        style={{ objectPosition: mood.photoPosition }}
                        className={`h-full w-full object-cover ${mood.photoCropClass ?? ''}`}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Track Name, Thin Waveform Scrubber, Play Pill, Volume & 3 Mood Pills */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-8">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#2236E8]/75">
                  {currentMood.monoLine}
                </p>
                <h2 className="mt-3 font-display font-bold text-4xl sm:text-5xl lg:text-[3.75rem] leading-[1.02] text-[#2236E8] text-balance">
                  {currentMood.trackName}
                </h2>
              </div>

              {/* Thin Interactive Waveform Scrubber */}
              <div>
                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.2em] text-[#2236E8]/70 mb-3">
                  <span>RAIN WAVEFORM</span>
                  <span className="tabular-nums">{isPlaying ? 'LIVE STREAM' : 'PAUSED'}</span>
                </div>
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label="Waveform scrubber"
                  aria-valuemin={0}
                  aria-valuemax={BAR_COUNT - 1}
                  aria-valuenow={scrubIndex}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') {
                      setScrubIndex((prev) => Math.min(BAR_COUNT - 1, prev + 2));
                    } else if (e.key === 'ArrowLeft') {
                      setScrubIndex((prev) => Math.max(0, prev - 2));
                    }
                  }}
                  className="flex h-14 w-full items-center gap-[3px] sm:gap-1 cursor-pointer select-none"
                >
                  {bars.map((heightNorm, idx) => {
                    const isFilled = idx <= scrubIndex;
                    return (
                      <button
                        key={idx}
                        type="button"
                        tabIndex={-1}
                        aria-label={`Scrub waveform position ${idx + 1}`}
                        onClick={() => setScrubIndex(idx)}
                        style={{ height: `${Math.round(heightNorm * 100)}%` }}
                        className={`flex-1 rounded-full transition-colors duration-150 cursor-pointer ${
                          isFilled ? 'bg-[#EE6A2C]' : 'bg-[#2236E8]/30 hover:bg-[#2236E8]/60'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Play Pill & Master Volume Slider */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-6 py-5 border-y border-[#2236E8]/18">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-pressed={isPlaying}
                  data-testid="player-play-pill"
                  aria-label={isPlaying ? 'Pause rain audio' : 'Play rain audio'}
                  className="group inline-flex items-center justify-between gap-4 rounded-full bg-[#2236E8] pl-6 pr-2 py-2 font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#FFFFFF] transition-transform duration-200 hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{isPlaying ? 'PAUSE' : 'PLAY'}</span>
                  <span
                    aria-hidden="true"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#EE6A2C] text-[#FFFFFF]"
                  >
                    {isPlaying ? (
                      <span className="flex items-center gap-1">
                        <span className="h-3 w-1 bg-[#FFFFFF]" />
                        <span className="h-3 w-1 bg-[#FFFFFF]" />
                      </span>
                    ) : (
                      <span
                        className="ml-0.5 inline-block h-0 w-0 border-y-[6px] border-y-transparent border-l-[10px] border-l-[#FFFFFF]"
                      />
                    )}
                  </span>
                </button>

                <div className="flex-1">
                  <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.18em] text-[#2236E8] mb-2">
                    <label htmlFor="master-volume-slider">MASTER VOLUME</label>
                    <span className="tabular-nums">{volumePercent}%</span>
                  </div>
                  <input
                    id="master-volume-slider"
                    type="range"
                    min={0}
                    max={100}
                    value={volumePercent}
                    onChange={(e) => onMasterVolumeChange(Number(e.target.value) / 100)}
                    aria-label="Master volume"
                    aria-valuetext={`${volumePercent} percent`}
                    className="editorial-slider w-full"
                  />
                </div>
              </div>

              {/* Three Mood Pills */}
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#2236E8]/70 mb-3">
                  SWITCH MOOD
                </p>
                <div role="group" aria-label="Switch mood" className="flex flex-wrap gap-2.5">
                  {MOODS.map((mood) => {
                    const selected = mood.id === activeMood;
                    return (
                      <button
                        key={mood.id}
                        type="button"
                        onClick={() => onSelectMood(mood.id)}
                        aria-pressed={selected}
                        className={`rounded-full px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.18em] transition-colors whitespace-nowrap cursor-pointer ${
                          selected
                            ? 'bg-[#EE6A2C] text-[#FFFFFF]'
                            : 'border border-[#2236E8]/30 text-[#2236E8] hover:border-[#2236E8]'
                        }`}
                      >
                        {mood.number} {mood.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
