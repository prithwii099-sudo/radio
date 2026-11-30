import { useEffect, useState } from 'react';
import {
  LISTEN_MOOD_PRESETS,
  MIXER_LAYERS,
  MOODS,
  type MixerLayerId,
  type MixerLevels,
  type MoodId,
} from '../data/moods';
import type { PresetSelection } from '../audio/mixStorage';
import type { StudyPhase, StudyPresetMode, StudySettings } from '../study/studyTimer';
import { Footer } from './Footer';
import { LiveAnalyserCanvas } from './LiveAnalyserCanvas';
import { PoemVerseBlock } from './PoemVerseBlock';

interface ListenPageProps {
  isPlaying: boolean;
  isLoadingAudio: boolean;
  rickshawPassing: boolean;
  masterVolumePercent: number;
  levels: MixerLevels;
  activePreset: PresetSelection;
  activePhotoMood: MoodId;
  activeFilterLabel: string;
  sleepSecondsLeft: number | null;
  sleepMinutesSelected: number | null;
  studySettings: StudySettings;
  studyPhase: StudyPhase;
  studyRemainingMs: number;
  studyProgress: number;
  getTimeDomainData: (target: Uint8Array<ArrayBuffer>) => boolean;
  getAudioEnergy: () => number;
  onTogglePlay: () => void;
  onMasterVolumeChange: (percent: number) => void;
  onLayerChange: (layerId: MixerLayerId, percent: number) => void;
  onSelectPreset: (preset: PresetSelection) => void;
  onSelectSleepTimer: (minutes: number | null) => void;
  onToggleStudyEnabled: () => void;
  onSelectStudyMode: (mode: StudyPresetMode) => void;
  onChangeStudyMinutes: (field: 'focusMinutes' | 'breakMinutes', val: number) => void;
  onSkipStudyPhase: () => void;
  onShareMix: () => Promise<boolean>;
  onSavePoster: () => Promise<'shared' | 'downloaded'>;
  onNavigateHome: () => void;
}

function formatCountdown(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ListenPage({
  isPlaying,
  isLoadingAudio,
  rickshawPassing,
  masterVolumePercent,
  levels,
  activePreset,
  activePhotoMood,
  activeFilterLabel,
  sleepSecondsLeft,
  sleepMinutesSelected,
  studySettings,
  studyPhase,
  studyRemainingMs,
  studyProgress,
  getTimeDomainData,
  getAudioEnergy,
  onTogglePlay,
  onMasterVolumeChange,
  onLayerChange,
  onSelectPreset,
  onSelectSleepTimer,
  onToggleStudyEnabled,
  onSelectStudyMode,
  onChangeStudyMinutes,
  onSkipStudyPhase,
  onShareMix,
  onSavePoster,
  onNavigateHome,
}: ListenPageProps) {
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied'>('idle');
  const [posterStatus, setPosterStatus] = useState<'idle' | 'saving' | 'done'>('idle');

  // Global Spacebar shortcut to toggle play/pause without hijacking native inputs/buttons
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A') {
        return;
      }
      e.preventDefault();
      onTogglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onTogglePlay]);

  const handleShareClick = async () => {
    await onShareMix();
    setShareStatus('copied');
    window.setTimeout(() => setShareStatus('idle'), 2400);
  };

  const handleSavePosterClick = async () => {
    if (posterStatus === 'saving') return;
    setPosterStatus('saving');
    try {
      await onSavePoster();
      setPosterStatus('done');
      window.setTimeout(() => setPosterStatus('idle'), 2400);
    } catch {
      setPosterStatus('idle');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#2236E8] text-[#F5F0E6]">
      <div className="relative flex-1 overflow-hidden px-4 pt-5 pb-20 sm:px-8 sm:pt-7 sm:pb-24">
        {/* Full-bleed crossfading mood photograph backdrop with AA cobalt scrim */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          {MOODS.map((mood) => {
            const visible = mood.id === activePhotoMood;
            return (
              <div
                key={mood.id}
                className={`absolute inset-0 transition-opacity duration-[1500ms] ease-out ${
                  visible ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <div className={`absolute inset-0 ${mood.photoCropClass ?? ''}`}>
                  <img
                    src={mood.photoSrc}
                    alt=""
                    referrerPolicy="no-referrer"
                    style={{ objectPosition: mood.photoPosition }}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            );
          })}
          {/* Deep cobalt atmospheric scrim keeping header & panel completely crisp */}
          <div className="absolute inset-0 bg-[#2236E8]/82" />
        </div>

        {/* Navigation Header (>=44px tap targets) */}
        <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between gap-4 border-b border-[#F5F0E6]/25 pb-3">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
            }}
            className="inline-flex min-h-[44px] items-center font-serif text-xl sm:text-2xl text-[#F5F0E6] whitespace-nowrap shrink-0"
          >
            Rain Radio
          </a>

          <nav aria-label="Primary navigation" className="flex items-center gap-3 sm:gap-6">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              data-testid="back-to-home-link"
              className="inline-flex min-h-[44px] items-center px-3 font-serif text-lg text-[#F5F0E6] hover:text-[#FFFFFF] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
            >
              ← Back to Dhaka
            </a>
            <span
              aria-current="page"
              className="inline-flex min-h-[44px] items-center px-2 font-serif text-lg text-[#FFFFFF] border-b-2 border-[#EE6A2C] whitespace-nowrap shrink-0"
            >
              Mixer
            </span>
          </nav>
        </header>

        <main className="relative z-10 mx-auto max-w-4xl pt-10 sm:pt-14">
          {/* Header */}
          <div className="pb-8 sm:pb-10">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <h1 className="font-display font-bold text-[3.1rem] sm:text-7xl md:text-8xl leading-[1.08] sm:leading-[0.98] tracking-[-0.02em] text-[#F5F0E6]">
                Listen{' '}
                <span className="font-script font-normal text-[1.18em] text-[#EE6A2C] inline-block pt-1">
                  closely
                </span>
              </h1>
              <span
                lang="bn"
                className="font-bengali text-3xl sm:text-4xl font-medium text-[#F5F0E6]/90"
              >
                বর্ষা
              </span>
            </div>
            <p className="mt-4 max-w-[54ch] font-serif text-xl sm:text-2xl leading-[1.45] text-[#F5F0E6]/92">
              Five field recordings mixed live in your browser. Adjust each layer or let the storm
              drift on its own.
            </p>
          </div>

          {/* Cream Mixing Console Panel */}
          <section
            aria-label="Rain soundscape mixer"
            className="rounded-[32px] bg-[#F5F0E6] text-[#0E1A80] p-6 sm:p-10 shadow-[0_28px_64px_rgba(8,14,96,0.42)]"
          >
            {/* Top transport row: Play/Pause with Study progress ring + Master volume + Share/Save */}
            <div className="flex flex-col md:flex-row md:items-center gap-6 pb-7 border-b border-[#2236E8]/18">
              <div className="flex flex-wrap items-center gap-3">
                {/* Subtle CSS conic progress ring around Play/Pause when Study mode is active */}
                <div
                  data-testid="play-progress-ring"
                  className="rounded-full p-[3px] transition-colors"
                  style={
                    studySettings.enabled
                      ? {
                          background: `conic-gradient(${
                            studyPhase === 'break' ? '#0E1A80' : '#EE6A2C'
                          } ${Math.round(studyProgress * 360)}deg, rgba(34, 54, 232, 0.16) 0deg)`,
                        }
                      : undefined
                  }
                >
                  <button
                    type="button"
                    onClick={onTogglePlay}
                    aria-pressed={isPlaying}
                    data-testid="listen-play-pill"
                    aria-label={isPlaying ? 'Pause rain audio' : 'Play rain audio'}
                    className="group inline-flex min-h-[50px] items-center justify-between gap-4 rounded-full bg-[#2236E8] pl-6 pr-2.5 py-2 font-serif text-xl text-[#FFFFFF] hover:bg-[#0E1A80] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{isPlaying ? 'Pause' : 'Play'}</span>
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
                </div>

                <button
                  type="button"
                  onClick={handleShareClick}
                  data-testid="share-mix-btn"
                  aria-label="Share this mix link"
                  className="inline-flex min-h-[50px] items-center rounded-full border border-[#2236E8]/35 px-5 py-2 font-serif text-lg text-[#2236E8] hover:border-[#2236E8] hover:bg-[#FFFFFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {shareStatus === 'copied' ? 'Mix link copied' : 'Share this mix'}
                </button>

                <button
                  type="button"
                  onClick={handleSavePosterClick}
                  disabled={posterStatus === 'saving'}
                  data-testid="save-poster-btn"
                  aria-label="Save mix as 1080 by 1350 image poster"
                  className="inline-flex min-h-[50px] items-center rounded-full border border-[#2236E8]/35 px-5 py-2 font-serif text-lg text-[#2236E8] hover:border-[#2236E8] hover:bg-[#FFFFFF] disabled:opacity-70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {posterStatus === 'saving'
                    ? 'Rendering...'
                    : posterStatus === 'done'
                      ? 'Poster saved'
                      : 'Save mix as image'}
                </button>
              </div>

              <div className="flex-1 min-w-[200px]">
                <div className="flex items-center justify-between font-mono text-xs text-[#2236E8] mb-1">
                  <label htmlFor="listen-master-volume">Master volume</label>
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

            {/* Live AnalyserNode Waveform & Signal Status */}
            <div className="py-5 border-b border-[#2236E8]/18">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2 font-mono text-xs text-[#2236E8]/80">
                <span>
                  {isLoadingAudio
                    ? 'Decoding field recordings...'
                    : isPlaying
                      ? 'Live signal (AnalyserNode)'
                      : 'Paused — press Play or Spacebar'}
                </span>
                <span>{activeFilterLabel}</span>
              </div>
              <LiveAnalyserCanvas
                isPlaying={isPlaying}
                getTimeDomainData={getTimeDomainData}
                getAudioEnergy={getAudioEnergy}
              />
            </div>

            {/* Mood Presets (Nostalgic, Lonely, Hopeful, Make your own) + Sleep Timer */}
            <div className="py-6 border-b border-[#2236E8]/18 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
              <div>
                <p className="font-mono text-xs text-[#0E1A80]/75 mb-2.5">Mood presets</p>
                <div role="group" aria-label="Mood presets" className="flex flex-wrap gap-2">
                  {LISTEN_MOOD_PRESETS.map((preset) => {
                    const selected = preset.id === activePreset;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelectPreset(preset.id)}
                        aria-pressed={selected}
                        className={`min-h-[44px] rounded-full px-5 py-2 font-serif text-lg transition-colors whitespace-nowrap cursor-pointer ${
                          selected
                            ? 'bg-[#2236E8] text-[#FFFFFF]'
                            : 'border border-[#2236E8]/30 text-[#0E1A80] hover:border-[#2236E8]'
                        }`}
                      >
                        {preset.number} {preset.name}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => onSelectPreset('custom')}
                    aria-pressed={activePreset === 'custom'}
                    data-testid="preset-custom-btn"
                    className={`min-h-[44px] rounded-full px-5 py-2 font-serif text-lg transition-colors whitespace-nowrap cursor-pointer ${
                      activePreset === 'custom'
                        ? 'bg-[#EE6A2C] text-[#FFFFFF]'
                        : 'border border-[#2236E8]/30 text-[#0E1A80] hover:border-[#2236E8]'
                    }`}
                  >
                    Make your own
                  </button>
                </div>
              </div>

              {/* Sleep Timer */}
              <div>
                <div className="flex items-center justify-between gap-3 mb-2.5 font-mono text-xs text-[#0E1A80]/75">
                  <span>Sleep timer</span>
                  {sleepSecondsLeft !== null && (
                    <span data-testid="sleep-timer-countdown" className="text-[#EE6A2C] tabular-nums">
                      Fades in {formatCountdown(sleepSecondsLeft)}
                    </span>
                  )}
                </div>
                <div role="group" aria-label="Sleep timer" className="flex flex-wrap gap-2">
                  {[15, 30, 60].map((mins) => {
                    const active = sleepMinutesSelected === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => onSelectSleepTimer(active ? null : mins)}
                        aria-pressed={active}
                        aria-label={`Set sleep timer for ${mins} minutes`}
                        className={`min-h-[44px] min-w-[54px] rounded-full px-4 py-2 font-mono text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#2236E8] text-[#FFFFFF]'
                            : 'border border-[#2236E8]/30 text-[#0E1A80] hover:border-[#2236E8]'
                        }`}
                      >
                        {mins}m
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Study Mode (Focus / Break cycles) */}
            <div className="py-6 border-b border-[#2236E8]/18 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onToggleStudyEnabled}
                    aria-pressed={studySettings.enabled}
                    data-testid="study-toggle-btn"
                    className={`min-h-[44px] rounded-full px-5 py-2 font-serif text-lg transition-colors cursor-pointer ${
                      studySettings.enabled
                        ? 'bg-[#2236E8] text-[#FFFFFF]'
                        : 'border border-[#2236E8]/30 text-[#0E1A80] hover:border-[#2236E8]'
                    }`}
                  >
                    {studySettings.enabled ? 'Study active' : 'Study'}
                  </button>

                  {studySettings.enabled && (
                    <div role="group" aria-label="Study interval presets" className="flex flex-wrap gap-2">
                      {(['25/5', '50/10', 'custom'] as StudyPresetMode[]).map((mode) => {
                        const selected = studySettings.mode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => onSelectStudyMode(mode)}
                            aria-pressed={selected}
                            data-testid={`study-mode-${mode}`}
                            className={`min-h-[44px] rounded-full px-4 py-2 font-mono text-xs transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[#EE6A2C] text-[#FFFFFF]'
                                : 'border border-[#2236E8]/30 text-[#0E1A80] hover:border-[#2236E8]'
                            }`}
                          >
                            {mode === 'custom' ? 'Custom' : mode}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {studySettings.enabled && (
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      data-testid="study-status-badge"
                      className={`inline-flex min-h-[44px] items-center rounded-full px-4 py-1.5 font-mono text-xs tabular-nums ${
                        studyPhase === 'break'
                          ? 'bg-[#0E1A80] text-[#F5F0E6]'
                          : 'bg-[#2236E8]/10 text-[#0E1A80]'
                      }`}
                    >
                      {studyPhase === 'break'
                        ? `Break — quiet rest · ${formatCountdown(Math.ceil(studyRemainingMs / 1000))}`
                        : studyPhase === 'focus'
                          ? `Focus · ${formatCountdown(Math.ceil(studyRemainingMs / 1000))}`
                          : 'Press Play to begin focus'}
                    </span>

                    {studyPhase !== 'idle' && (
                      <button
                        type="button"
                        onClick={onSkipStudyPhase}
                        data-testid="study-skip-btn"
                        className="min-h-[44px] rounded-full border border-[#2236E8]/30 px-4 py-2 font-mono text-xs text-[#0E1A80] hover:border-[#2236E8] transition-colors cursor-pointer"
                      >
                        {studyPhase === 'focus' ? 'Take break' : 'Resume rain'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {studySettings.enabled && studySettings.mode === 'custom' && (
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <label className="inline-flex items-center gap-2 font-mono text-xs text-[#0E1A80]">
                    <span>Focus (min)</span>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={studySettings.focusMinutes}
                      onChange={(e) => onChangeStudyMinutes('focusMinutes', Number(e.target.value))}
                      aria-label="Custom focus minutes"
                      className="min-h-[44px] w-20 rounded-xl border border-[#2236E8]/30 bg-[#FFFFFF] px-3 font-mono text-sm text-[#0E1A80] tabular-nums"
                    />
                  </label>
                  <label className="inline-flex items-center gap-2 font-mono text-xs text-[#0E1A80]">
                    <span>Break (min)</span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={studySettings.breakMinutes}
                      onChange={(e) => onChangeStudyMinutes('breakMinutes', Number(e.target.value))}
                      aria-label="Custom break minutes"
                      className="min-h-[44px] w-20 rounded-xl border border-[#2236E8]/30 bg-[#FFFFFF] px-3 font-mono text-sm text-[#0E1A80] tabular-nums"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Five Tactile Mixing-Desk Faders */}
            <div className="pt-6">
              <div className="divide-y divide-[#2236E8]/14">
                {MIXER_LAYERS.map((layer) => {
                  const val = levels[layer.id];
                  const inputId = `slider-${layer.id}`;
                  const isRickshaw = layer.id === 'rickshawBell';
                  const flashActive = isRickshaw && rickshawPassing;

                  return (
                    <div
                      key={layer.id}
                      className={`py-4 sm:py-5 first:pt-2 last:pb-1 grid grid-cols-1 sm:grid-cols-12 items-center gap-2 sm:gap-6 rounded-2xl transition-colors duration-500 ${
                        flashActive ? 'bg-[#EE6A2C]/12 px-3 -mx-3' : ''
                      }`}
                    >
                      <div className="sm:col-span-5 flex items-baseline justify-between sm:block">
                        <div className="flex items-center gap-2.5">
                          <label
                            htmlFor={inputId}
                            className="font-serif text-2xl sm:text-[1.75rem] leading-none text-[#0E1A80] cursor-pointer"
                          >
                            {layer.name}
                          </label>
                          {flashActive && (
                            <span
                              data-testid="rickshaw-pass-badge"
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#EE6A2C] px-2.5 py-0.5 font-mono text-[11px] text-[#FFFFFF]"
                            >
                              Passing
                            </span>
                          )}
                        </div>
                        <p className="sm:mt-1 font-mono text-xs text-[#2236E8]/80">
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
                          className="desk-fader w-full"
                        />
                      </div>

                      <div className="sm:col-span-1 text-right font-mono text-xs text-[#0E1A80] tabular-nums">
                        {val}%
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Active Mood Rain Poem (crossfades cleanly with mood selection) */}
          <PoemVerseBlock activeMood={activePhotoMood} variant="listen" />
        </main>
      </div>

      <Footer />
    </div>
  );
}
