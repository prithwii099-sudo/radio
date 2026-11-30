import {
  LISTEN_MOOD_PRESETS,
  MIXER_LAYERS,
  type MixerLayerId,
  type MixerLevels,
  type MoodId,
} from '../data/moods';
import { Footer } from './Footer';

interface ListenPageProps {
  isPlaying: boolean;
  masterVolumePercent: number;
  levels: MixerLevels;
  activePreset: MoodId | null;
  activeFilterLabel: string;
  onTogglePlay: () => void;
  onMasterVolumeChange: (percent: number) => void;
  onLayerChange: (layerId: MixerLayerId, percent: number) => void;
  onSelectPreset: (presetId: MoodId) => void;
  onNavigateHome: () => void;
}

export function ListenPage({
  isPlaying,
  masterVolumePercent,
  levels,
  activePreset,
  activeFilterLabel,
  onTogglePlay,
  onMasterVolumeChange,
  onLayerChange,
  onSelectPreset,
  onNavigateHome,
}: ListenPageProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#2236E8] text-[#F5F0E6]">
      {/* Subtle four-point sparkle accents matching Page 1 */}
      <div className="relative flex-1 overflow-hidden px-4 pt-6 pb-20 sm:px-8 sm:pt-8 sm:pb-28">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden z-0"
        >
          <div
            className="absolute -top-[34%] -right-[16%] h-[68%] w-[110%] rounded-[48%] bg-[#FFFFFF]/[0.04]"
            style={{ transform: 'rotate(-6deg)' }}
          />
        </div>

        {/* Minimal Top Exhibition Bar with back link to page one */}
        <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between gap-6 border-b border-[#F5F0E6]/20 pb-4">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
            }}
            className="font-mono text-xs uppercase tracking-[0.24em] text-[#F5F0E6] whitespace-nowrap shrink-0"
          >
            RAIN RADIO
          </a>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-6 sm:gap-8 font-mono text-[11px] uppercase tracking-[0.22em] text-[#F5F0E6]/85"
          >
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="hover:text-[#FFFFFF] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
            >
              ← EXHIBITION
            </a>
            <span
              aria-current="page"
              className="text-[#EE6A2C] whitespace-nowrap shrink-0"
            >
              LISTEN
            </span>
          </nav>
        </header>

        <main className="relative z-10 mx-auto max-w-4xl pt-12 sm:pt-16">
          {/* Header: huge serif title "Listen" + orange script "closely" + mono subtitle */}
          <div className="text-left pb-10 sm:pb-12">
            <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#F5F0E6]/80">
              FIVE LAYERS, RECORDED FOR REAL
            </p>
            <h1 className="mt-3 font-display font-bold text-6xl sm:text-7xl md:text-8xl leading-[0.94] tracking-[-0.02em] text-[#F5F0E6]">
              Listen{' '}
              <span className="font-script font-normal text-[1.24em] text-[#EE6A2C]">
                closely
              </span>
            </h1>
          </div>

          {/* Large Cream Rounded Soundscape Panel on Cobalt */}
          <section
            aria-label="Rain soundscape mixer"
            className="rounded-[32px] bg-[#F5F0E6] text-[#2236E8] p-6 sm:p-10 lg:p-12 shadow-[0_28px_64px_rgba(10,16,80,0.34)]"
          >
            {/* Play/Pause Pill & Master Volume Slider */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-6 pb-8 border-b border-[#2236E8]/18">
              <button
                type="button"
                onClick={onTogglePlay}
                aria-pressed={isPlaying}
                data-testid="listen-play-pill"
                aria-label={isPlaying ? 'Pause rain audio' : 'Play rain audio'}
                className="group inline-flex items-center justify-between gap-5 rounded-full bg-[#2236E8] pl-6 pr-2 py-2 font-mono text-xs font-medium uppercase tracking-[0.2em] text-[#FFFFFF] transition-transform duration-200 hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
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
                    <span className="ml-0.5 inline-block h-0 w-0 border-y-[6px] border-y-transparent border-l-[10px] border-l-[#FFFFFF]" />
                  )}
                </span>
              </button>

              <div className="flex-1">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.18em] text-[#2236E8] mb-2">
                  <label htmlFor="listen-master-volume">MASTER VOLUME</label>
                  <span className="tabular-nums">{masterVolumePercent}%</span>
                </div>
                <input
                  id="listen-master-volume"
                  type="range"
                  min={0}
                  max={100}
                  value={masterVolumePercent}
                  onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
                  aria-label="Master volume"
                  aria-valuetext={`${masterVolumePercent} percent`}
                  className="editorial-slider w-full"
                />
              </div>
            </div>

            {/* Mood Presets (3 pills above the sliders) */}
            <div className="py-7 border-b border-[#2236E8]/18">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#2236E8]/70">
                  MOOD PRESETS
                </p>
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#2236E8]/70">
                  {activeFilterLabel}
                </p>
              </div>
              <div role="group" aria-label="Mood presets" className="flex flex-wrap gap-2.5">
                {LISTEN_MOOD_PRESETS.map((preset) => {
                  const selected = preset.id === activePreset;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectPreset(preset.id)}
                      aria-pressed={selected}
                      className={`rounded-full px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.18em] transition-colors whitespace-nowrap cursor-pointer ${
                        selected
                          ? 'bg-[#EE6A2C] text-[#FFFFFF]'
                          : 'border border-[#2236E8]/30 text-[#2236E8] hover:border-[#2236E8]'
                      }`}
                    >
                      {preset.number} {preset.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Five Mixer Sliders ONLY */}
            <div className="pt-7">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#2236E8]/70 mb-5">
                SOUNDSCAPE LAYERS
              </p>

              <div className="divide-y divide-[#2236E8]/14">
                {MIXER_LAYERS.map((layer) => {
                  const val = levels[layer.id];
                  const inputId = `slider-${layer.id}`;
                  return (
                    <div
                      key={layer.id}
                      className="py-5 first:pt-2 last:pb-1 grid grid-cols-1 sm:grid-cols-12 items-center gap-3 sm:gap-6"
                    >
                      <div className="sm:col-span-5 flex items-baseline justify-between sm:block">
                        <label
                          htmlFor={inputId}
                          className="font-serif text-2xl sm:text-[1.75rem] leading-none text-[#2236E8] cursor-pointer"
                        >
                          {layer.name}
                        </label>
                        <p className="sm:mt-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#2236E8]/70">
                          {layer.sublabel}
                        </p>
                      </div>

                      <div className="sm:col-span-6 flex items-center">
                        <input
                          id={inputId}
                          type="range"
                          min={0}
                          max={100}
                          value={val}
                          onChange={(e) => onLayerChange(layer.id, Number(e.target.value))}
                          aria-label={`${layer.name} (${layer.sublabel})`}
                          aria-valuetext={`${val} percent`}
                          className="editorial-slider w-full"
                        />
                      </div>

                      <div className="sm:col-span-1 hidden sm:block text-right font-mono text-xs uppercase tracking-[0.12em] text-[#2236E8] tabular-nums">
                        {val}%
                      </div>
                      <div className="sm:hidden flex justify-end -mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#2236E8] tabular-nums">
                        {val}%
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </main>
      </div>

      <Footer />
    </div>
  );
}
