import { useEffect, useState, type CSSProperties } from 'react';
import {
  LISTEN_MOOD_PRESETS,
  MIXER_LAYERS,
  MOODS,
  type ChannelSources,
  type MixerLayerId,
  type MixerLevels,
  type MoodId,
} from '../data/moods';
import {
  formatDurationCompact,
  getSoundById,
  type SoundId,
} from '../data/soundLibrary';
import type { PresetSelection } from '../audio/mixStorage';
import type { StudyPhase, StudyPresetMode, StudySettings } from '../study/studyTimer';
import { Footer } from './Footer';
import { LiveAnalyserCanvas } from './LiveAnalyserCanvas';
import { PoemVerseBlock } from './PoemVerseBlock';
import { SoundLibraryPanel } from './SoundLibraryPanel';

interface ListenPageProps {
  isPlaying: boolean;
  isLoadingAudio: boolean;
  channelLoading: Partial<Record<MixerLayerId, boolean>>;
  audioError: string | null;
  rickshawPassing: boolean;
  masterVolumePercent: number;
  levels: MixerLevels;
  channelSources: ChannelSources;
  previewPlayingId: SoundId | null;
  previewLoadingId: SoundId | null;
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
  onChannelSoundChange: (layerId: MixerLayerId, soundId: SoundId) => void;
  onTogglePreview: (soundId: SoundId) => void;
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
  channelLoading,
  audioError,
  rickshawPassing,
  masterVolumePercent,
  levels,
  channelSources,
  previewPlayingId,
  previewLoadingId,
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
  onChannelSoundChange,
  onTogglePreview,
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
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [targetLibraryChannel, setTargetLibraryChannel] =
    useState<MixerLayerId>('seamlessRain');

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

  const cleanFilterLabel = activeFilterLabel.replace(/\s*·\s*/g, ' — ');
  const activeMoodMeta = MOODS.find((m) => m.id === activePhotoMood) ?? MOODS[0];

  return (
    <div className="min-h-screen flex flex-col bg-[#2236E8] text-[#F5F0E6]">
      <div className="relative flex-1 overflow-hidden px-4 pt-5 pb-20 sm:px-8 sm:pt-7 sm:pb-24">
        {/* Extended atmospheric crossfading Dhaka photograph backdrop dissolving into cobalt */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[108vh] min-h-[760px] max-h-[1180px] z-0 overflow-hidden"
        >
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
                    srcSet={mood.photoSrcSet || undefined}
                    sizes="100vw"
                    loading={visible ? 'eager' : 'lazy'}
                    decoding="async"
                    alt=""
                    referrerPolicy="no-referrer"
                    style={{ objectPosition: mood.photoPosition }}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            );
          })}
          {/* Multi-stop vertical cobalt dissolve — seamless blend into #2236E8 below */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(to bottom, rgba(14, 26, 128, 0.72) 0%, rgba(34, 54, 232, 0.78) 50%, rgba(34, 54, 232, 0.96) 85%, rgba(34, 54, 232, 1) 100%)',
            }}
          />
        </div>

        {/* Navigation Header (>=44px tap targets, safe down to 320px) */}
        <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between gap-2 sm:gap-4 border-b border-[#F5F0E6]/25 pb-3">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
            }}
            className="inline-flex min-h-[44px] items-center font-serif text-lg sm:text-2xl text-[#F5F0E6] whitespace-nowrap shrink-0"
          >
            Rain Radio
          </a>

          <nav aria-label="Primary navigation" className="flex items-center gap-1 sm:gap-6">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              data-testid="back-to-home-link"
              className="inline-flex min-h-[44px] items-center px-2 sm:px-3 font-serif text-base sm:text-lg text-[#F5F0E6] hover:text-[#FFFFFF] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
            >
              ← Back to Dhaka
            </a>
            <span
              aria-current="page"
              className="inline-flex min-h-[44px] items-center px-1.5 sm:px-2 font-serif text-base sm:text-lg text-[#FFFFFF] border-b-2 border-[#EE6A2C] whitespace-nowrap shrink-0"
            >
              Mixer
            </span>
          </nav>
        </header>

        <main id="main-content" className="relative z-10 mx-auto max-w-4xl pt-10 sm:pt-14">
          {/* Console Header */}
          <div className="pb-8 sm:pb-10">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
              <h1 className="font-display font-bold text-[3rem] sm:text-7xl md:text-8xl leading-[1.08] sm:leading-[0.98] tracking-[-0.02em] text-[#F5F0E6]">
                Listen{' '}
                <span className="font-script font-normal text-[1.18em] text-[#EE6A2C] inline-block pt-1 pr-2">
                  closely
                </span>
              </h1>
              <span
                lang="bn"
                className="font-bengali text-3xl sm:text-4xl font-medium text-[#F5F0E6]/92"
              >
                বর্ষা
              </span>
            </div>

            <div className="mt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <p className="max-w-[50ch] font-serif text-xl sm:text-2xl leading-[1.45] text-[#F5F0E6]/92">
                Five field recordings mixed live in your browser. Adjust each layer or let the storm
                drift on its own.
              </p>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#F5F0E6]/82 shrink-0 sm:text-right">
                {activePreset === 'custom'
                  ? `Custom mix / ${activeMoodMeta.dhakaPlace}`
                  : `${activeMoodMeta.number} ${activeMoodMeta.name} / ${activeMoodMeta.dhakaPlace}`}
              </p>
            </div>
          </div>

          {/* Cream Analogue Mixing Console Panel */}
          <section
            aria-label="Rain soundscape mixer"
            className="rounded-[28px] sm:rounded-[32px] bg-[#F5F0E6] text-[#0E1A80] p-5 sm:p-10 shadow-[0_28px_64px_rgba(8,14,96,0.44)]"
          >
            {/* Row 1: Primary Playback + Share/Save Actions + Calibrated Master Volume */}
            <div className="flex flex-col lg:flex-row lg:items-center gap-6 pb-7 border-b border-[#2236E8]/18">
              <div className="flex flex-wrap items-center gap-3 shrink-0">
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
                  className="inline-flex min-h-[50px] items-center rounded-full border border-[#2236E8]/30 bg-[#FFFFFF]/65 px-5 py-2 font-serif text-lg text-[#2236E8] hover:border-[#2236E8] hover:bg-[#FFFFFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {shareStatus === 'copied' ? 'Mix link copied' : 'Share this mix'}
                </button>

                <button
                  type="button"
                  onClick={handleSavePosterClick}
                  disabled={posterStatus === 'saving'}
                  data-testid="save-poster-btn"
                  aria-label="Save mix as 1080 by 1350 image poster"
                  className="inline-flex min-h-[50px] items-center rounded-full border border-[#2236E8]/30 bg-[#FFFFFF]/65 px-5 py-2 font-serif text-lg text-[#2236E8] hover:border-[#2236E8] hover:bg-[#FFFFFF] disabled:opacity-70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {posterStatus === 'saving'
                    ? 'Rendering...'
                    : posterStatus === 'done'
                      ? 'Poster saved'
                      : 'Save mix as image'}
                </button>
              </div>

              <div className="flex-1 min-w-[210px]">
                <div className="flex items-center justify-between font-mono text-xs text-[#2236E8] mb-0.5">
                  <label htmlFor="listen-master-volume">Master gain</label>
                  <span className="tabular-nums font-medium">{masterVolumePercent}%</span>
                </div>
                <input
                  id="listen-master-volume"
                  type="range"
                  min={0}
                  max={100}
                  value={masterVolumePercent}
                  onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
                  aria-label="Master gain"
                  aria-valuetext={`${masterVolumePercent} percent`}
                  style={
                    {
                      '--slider-fill': `${masterVolumePercent}%`,
                      '--slider-color': '#EE6A2C',
                    } as CSSProperties
                  }
                  className="editorial-slider w-full"
                />
              </div>
            </div>

            {/* Row 2: Live Web Audio Oscilloscope & VU Metering */}
            <div className="py-5 border-b border-[#2236E8]/18">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2 font-mono text-xs text-[#0E1A80]/85">
                <span
                  role={audioError ? 'alert' : 'status'}
                  aria-live="polite"
                  className={audioError ? 'text-[#B8430F] font-medium' : undefined}
                >
                  {audioError
                    ? audioError
                    : isLoadingAudio
                      ? 'Decoding field recordings...'
                      : isPlaying
                        ? 'Live signal'
                        : 'Standby — press Play or Spacebar'}
                </span>
                <span>{cleanFilterLabel}</span>
              </div>
              <LiveAnalyserCanvas
                isPlaying={isPlaying}
                getTimeDomainData={getTimeDomainData}
                getAudioEnergy={getAudioEnergy}
              />
            </div>

            {/* Row 3: Mood Presets + Sleep Timer (left/right) & Focus Timer */}
            <div className="py-6 border-b border-[#2236E8]/18 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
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
                          className={`min-h-[44px] rounded-full px-5 py-2 font-serif text-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            selected
                              ? 'bg-[#2236E8] text-[#FFFFFF]'
                              : 'border border-[#2236E8]/30 bg-[#FFFFFF]/55 text-[#0E1A80] hover:border-[#2236E8] hover:bg-[#FFFFFF]'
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
                      className={`min-h-[44px] rounded-full px-5 py-2 font-serif text-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activePreset === 'custom'
                          ? 'bg-[#EE6A2C] text-[#FFFFFF]'
                          : 'border border-[#2236E8]/30 bg-[#FFFFFF]/55 text-[#0E1A80] hover:border-[#2236E8] hover:bg-[#FFFFFF]'
                      }`}
                    >
                      Make your own
                    </button>
                  </div>
                </div>

                {/* Sleep Timer */}
                <div className="lg:text-right shrink-0">
                  <div className="flex items-center lg:justify-end justify-between gap-3 mb-2.5 font-mono text-xs text-[#0E1A80]/85">
                    <span>Sleep timer</span>
                    {sleepSecondsLeft !== null && (
                      <span data-testid="sleep-timer-countdown" className="text-[#B8430F] font-medium tabular-nums">
                        Fades in {formatCountdown(sleepSecondsLeft)}
                      </span>
                    )}
                  </div>
                  <div
                    role="group"
                    aria-label="Sleep timer"
                    className="flex flex-wrap lg:justify-end gap-2"
                  >
                    {[15, 30, 60].map((mins) => {
                      const active = sleepMinutesSelected === mins;
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => onSelectSleepTimer(active ? null : mins)}
                          aria-pressed={active}
                          aria-label={`Set sleep timer for ${mins} minutes`}
                          className={`min-h-[44px] min-w-[56px] rounded-full px-4 py-2 font-mono text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-[#2236E8] text-[#FFFFFF]'
                              : 'border border-[#2236E8]/30 bg-[#FFFFFF]/55 text-[#0E1A80] hover:border-[#2236E8] hover:bg-[#FFFFFF]'
                          }`}
                        >
                          {mins}m
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Study Timer (Focus / Break cycles) */}
              <div className="pt-4 border-t border-[#2236E8]/12">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5 font-mono text-xs text-[#0E1A80]/85">
                  <span>Focus timer</span>
                    {studySettings.enabled && (
                      <span
                        data-testid="study-status-badge"
                        className={`tabular-nums font-medium ${
                          studyPhase === 'break' ? 'text-[#2236E8]' : 'text-[#B8430F]'
                        }`}
                      >
                        {studyPhase === 'break'
                          ? `Break rest — ${formatCountdown(Math.ceil(studyRemainingMs / 1000))}`
                          : studyPhase === 'focus'
                            ? `Focus — ${formatCountdown(Math.ceil(studyRemainingMs / 1000))}`
                            : 'Ready on Play'}
                      </span>
                    )}
                </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onToggleStudyEnabled}
                      aria-pressed={studySettings.enabled}
                      data-testid="study-toggle-btn"
                      className={`min-h-[44px] rounded-full px-5 py-2 font-serif text-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        studySettings.enabled
                          ? 'bg-[#2236E8] text-[#FFFFFF]'
                          : 'border border-[#2236E8]/30 bg-[#FFFFFF]/55 text-[#0E1A80] hover:border-[#2236E8] hover:bg-[#FFFFFF]'
                      }`}
                    >
                      {studySettings.enabled ? 'Study active' : 'Study'}
                    </button>

                    {studySettings.enabled && (
                      <>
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
                                className={`min-h-[44px] rounded-full px-3.5 py-2 font-mono text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                  selected
                                    ? 'bg-[#EE6A2C] text-[#FFFFFF]'
                                    : 'border border-[#2236E8]/30 bg-[#FFFFFF]/55 text-[#0E1A80] hover:border-[#2236E8] hover:bg-[#FFFFFF]'
                                }`}
                              >
                                {mode === 'custom' ? 'Custom' : mode}
                              </button>
                            );
                          })}
                        </div>

                        {studyPhase !== 'idle' && (
                          <button
                            type="button"
                            onClick={onSkipStudyPhase}
                            data-testid="study-skip-btn"
                            className="min-h-[44px] rounded-full border border-[#2236E8]/30 bg-[#FFFFFF]/55 px-4 py-2 font-mono text-xs text-[#0E1A80] hover:border-[#2236E8] hover:bg-[#FFFFFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {studyPhase === 'focus' ? 'Take break' : 'Resume rain'}
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {studySettings.enabled && studySettings.mode === 'custom' && (
                    <div className="flex flex-wrap items-center gap-4 pt-3">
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
            </div>

            {/* Row 4: Five Tactile Mixing-Desk Channel Strips */}
            <div className="pt-6">
              <div className="hidden sm:grid sm:grid-cols-12 items-center gap-5 pb-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#0E1A80]/75">
                <div className="sm:col-span-5">Channel / Source</div>
                <div className="sm:col-span-6 flex justify-between px-1 tabular-nums">
                  <span>0</span>
                  <span>25</span>
                  <span>50</span>
                  <span>75</span>
                  <span>100</span>
                </div>
                <div className="sm:col-span-1 text-right">Level</div>
              </div>

              <div className="divide-y divide-[#2236E8]/14">
                {MIXER_LAYERS.map((layer, index) => {
                  const val = levels[layer.id];
                  const activeSound = getSoundById(channelSources[layer.id]);
                  const isOneShot = activeSound.playMode === 'oneshot';
                  const isChannelDecoding = Boolean(channelLoading[layer.id]);
                  const inputId = `slider-${layer.id}`;
                  const isBellPass =
                    activeSound.id === 'rickshaw-bell' ||
                    activeSound.id === 'traditional-bicycle-bell-trpete';
                  const flashActive = isBellPass && rickshawPassing;
                  const channelNumber = String(index + 1).padStart(2, '0');
                  const isTargetChannel = isLibraryOpen && targetLibraryChannel === layer.id;

                  return (
                    <div
                      key={layer.id}
                      data-testid={`channel-row-${layer.id}`}
                      className={`py-4 sm:py-5 first:pt-2 last:pb-1 grid grid-cols-1 sm:grid-cols-12 items-center gap-2 sm:gap-5 rounded-2xl transition-colors duration-500 ${
                        flashActive ? 'bg-[#EE6A2C]/12 px-3 -mx-3' : ''
                      }`}
                    >
                      <div className="sm:col-span-5 flex items-start justify-between sm:justify-start sm:gap-4">
                        <span className="hidden sm:inline-block font-mono text-[11px] tabular-nums text-[#0E1A80]/70 w-5 pt-2 shrink-0">
                          {channelNumber}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between sm:justify-start gap-2.5 flex-wrap">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="sm:hidden font-mono text-[11px] tabular-nums text-[#0E1A80]/75">
                                {channelNumber}
                              </span>
                              <label
                                htmlFor={inputId}
                                data-testid={`channel-label-${layer.id}`}
                                className="font-serif text-2xl sm:text-[1.7rem] leading-none text-[#0E1A80] cursor-pointer truncate"
                              >
                                {activeSound.shortTitle}
                              </label>
                              {flashActive && (
                                <span
                                  data-testid="rickshaw-pass-badge"
                                  className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#B8430F] font-medium"
                                >
                                  Passing
                                </span>
                              )}
                            </div>
                            <span className="sm:hidden font-mono text-xs font-medium text-[#0E1A80] tabular-nums">
                              {val}%
                            </span>
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                            <p className="font-mono text-xs text-[#0E1A80]/80">
                              {activeSound.creator}
                              {activeSound.location ? ` · ${activeSound.location}` : ''}
                              {' · '}
                              {isOneShot
                                ? 'Spaced cue'
                                : formatDurationCompact(activeSound.durationSeconds)}
                              {isChannelDecoding ? ' · Decoding...' : ''}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setTargetLibraryChannel(layer.id);
                                setIsLibraryOpen(true);
                                window.requestAnimationFrame(() => {
                                  document
                                    .getElementById('sound-library-panel')
                                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                });
                              }}
                              data-testid={`swap-sound-${layer.id}`}
                              aria-label={`Swap sound for channel ${channelNumber} (${activeSound.shortTitle})`}
                              className={`inline-flex min-h-[36px] items-center rounded-full px-3 py-1 font-mono text-[11px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isTargetChannel
                                  ? 'bg-[#2236E8] text-[#FFFFFF]'
                                  : 'border border-[#2236E8]/28 bg-[#FFFFFF]/70 text-[#2236E8] hover:border-[#2236E8] hover:bg-[#FFFFFF]'
                              }`}
                            >
                              Swap sound
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="sm:col-span-6 flex flex-col justify-center">
                        <input
                          id={inputId}
                          type="range"
                          min={0}
                          max={100}
                          value={val}
                          onChange={(e) => onLayerChange(layer.id, Number(e.target.value))}
                          aria-label={`${activeSound.shortTitle} (${layer.name})`}
                          aria-valuetext={`${val} percent`}
                          style={
                            {
                              '--slider-fill': `${val}%`,
                              '--slider-color': isOneShot ? '#EE6A2C' : '#2236E8',
                            } as CSSProperties
                          }
                          className="desk-fader w-full"
                        />
                        <div
                          aria-hidden="true"
                          className="hidden sm:flex justify-between px-1 -mt-2 pointer-events-none"
                        >
                          <span className="h-1 w-px bg-[#2236E8]/22" />
                          <span className="h-1 w-px bg-[#2236E8]/22" />
                          <span className="h-1 w-px bg-[#2236E8]/22" />
                          <span className="h-1 w-px bg-[#2236E8]/22" />
                          <span className="h-1 w-px bg-[#2236E8]/22" />
                        </div>
                      </div>

                      <div className="hidden sm:block sm:col-span-1 text-right font-mono text-xs font-medium text-[#0E1A80] tabular-nums">
                        {val}%
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Expandable Field Recording Sound Library */}
          <SoundLibraryPanel
            isOpen={isLibraryOpen}
            onToggleOpen={() => setIsLibraryOpen((prev) => !prev)}
            targetChannel={targetLibraryChannel}
            onSelectTargetChannel={setTargetLibraryChannel}
            channelSources={channelSources}
            previewPlayingId={previewPlayingId}
            previewLoadingId={previewLoadingId}
            onTogglePreview={onTogglePreview}
            onAssignSound={onChannelSoundChange}
          />

          {/* Active Mood Rain Poem (crossfades cleanly with mood selection) */}
          <PoemVerseBlock activeMood={activePhotoMood} variant="listen" />
        </main>
      </div>

      <Footer onNavigateHome={onNavigateHome} />
    </div>
  );
}


