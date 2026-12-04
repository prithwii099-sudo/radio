import { getMoodById, type MoodId } from '../data/moods';

interface NowPlayingBarProps {
  visible: boolean;
  isPlaying: boolean;
  isLoadingAudio: boolean;
  audioError: string | null;
  activeMood: MoodId;
  onTogglePlay: () => void;
  onOpenMixer: () => void;
}

export function NowPlayingBar({
  visible,
  isPlaying,
  isLoadingAudio,
  audioError,
  activeMood,
  onTogglePlay,
  onOpenMixer,
}: NowPlayingBarProps) {
  if (!visible) return null;

  const mood = getMoodById(activeMood);

  return (
    <aside
      aria-label="Now playing"
      data-testid="now-playing-bar"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl rounded-full bg-[#0E1A80] text-[#F5F0E6] border border-[#F5F0E6]/25 shadow-[0_18px_42px_rgba(8,14,96,0.45)] px-3 py-2 flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 min-w-0 pl-1">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-pressed={isPlaying}
          aria-label={isPlaying ? 'Pause rain audio' : 'Play rain audio'}
          className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-full bg-[#EE6A2C] px-4 font-mono text-xs text-[#FFFFFF] hover:opacity-95 transition-opacity shrink-0 cursor-pointer"
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>

        <div className="min-w-0">
          <p className="truncate font-serif text-lg sm:text-xl leading-tight text-[#FFFFFF]">
            {mood.trackName}
          </p>
          <p className="truncate font-mono text-[11px] text-[#F5F0E6]/88">
            {audioError
              ? audioError
              : isLoadingAudio
                ? 'Decoding field recordings...'
                : `${mood.name} preset`}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenMixer}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#F5F0E6] px-4 sm:px-5 font-serif text-base sm:text-lg text-[#2236E8] hover:bg-[#FFFFFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <span>Open mixer</span>
        <span aria-hidden="true" className="text-[#EE6A2C]">
          →
        </span>
      </button>
    </aside>
  );
}
