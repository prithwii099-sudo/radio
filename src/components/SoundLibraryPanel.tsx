import { useMemo, useState } from 'react';
import { MIXER_LAYERS, type ChannelSources, type MixerLayerId } from '../data/moods';
import {
  SOUND_CATEGORIES,
  SOUND_LIBRARY,
  formatDurationCompact,
  getSoundById,
  type SoundCategory,
  type SoundId,
} from '../data/soundLibrary';

interface SoundLibraryPanelProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  targetChannel: MixerLayerId;
  onSelectTargetChannel: (channelId: MixerLayerId) => void;
  channelSources: ChannelSources;
  previewPlayingId: SoundId | null;
  previewLoadingId: SoundId | null;
  onTogglePreview: (soundId: SoundId) => void;
  onAssignSound: (channelId: MixerLayerId, soundId: SoundId) => void;
}

type CategoryFilter = 'all' | SoundCategory;

export function SoundLibraryPanel({
  isOpen,
  onToggleOpen,
  targetChannel,
  onSelectTargetChannel,
  channelSources,
  previewPlayingId,
  previewLoadingId,
  onTogglePreview,
  onAssignSound,
}: SoundLibraryPanelProps) {
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');

  const categoryCounts = useMemo(() => {
    const counts: Record<SoundCategory, number> = {
      rain: 0,
      thunder: 0,
      water: 0,
      urban: 0,
      nature: 0,
    };
    for (const item of SOUND_LIBRARY) {
      counts[item.category] += 1;
    }
    return counts;
  }, []);

  const visibleSounds = useMemo(() => {
    if (selectedCategory === 'all') return SOUND_LIBRARY;
    return SOUND_LIBRARY.filter((entry) => entry.category === selectedCategory);
  }, [selectedCategory]);

  const targetChannelIndex = MIXER_LAYERS.findIndex((l) => l.id === targetChannel);
  const targetChannelCode = String(Math.max(0, targetChannelIndex) + 1).padStart(2, '0');

  return (
    <section
      id="sound-library-panel"
      aria-label="Field recording sound library"
      className="mt-8 rounded-[28px] sm:rounded-[32px] bg-[#F5F0E6] text-[#0E1A80] p-5 sm:p-10 shadow-[0_24px_56px_rgba(8,14,96,0.34)]"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 className="font-display font-bold text-3xl sm:text-4xl leading-tight text-[#2236E8]">
              Archive{' '}
              <span className="font-script font-normal text-[1.18em] text-[#EE6A2C]">
                library
              </span>
            </h2>
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#0E1A80]/75">
              {SOUND_LIBRARY.length} recordings · {SOUND_CATEGORIES.length} categories
            </span>
          </div>
          <p className="mt-1.5 font-serif text-lg sm:text-xl leading-snug text-[#0E1A80]/88">
            Audition field recordings and swap them into Channels 01–05 without resetting your mix.
          </p>
          <p className="mt-1 font-mono text-[11px] text-[#0E1A80]/72">
            Web-ready MP3/M4A previews; exact licence terms &amp; human loop-seam reviews live on
            each Freesound source record.
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={isOpen}
          aria-controls="sound-library-drawer-body"
          data-testid="toggle-sound-library-btn"
          className={`inline-flex min-h-[46px] items-center justify-center rounded-full px-6 py-2 font-serif text-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            isOpen
              ? 'bg-[#2236E8] text-[#FFFFFF] hover:bg-[#0E1A80]'
              : 'border border-[#2236E8]/35 bg-[#FFFFFF]/75 text-[#2236E8] hover:border-[#2236E8] hover:bg-[#FFFFFF]'
          }`}
        >
          {isOpen ? 'Hide sound library' : 'Browse sound library'}
        </button>
      </div>

      {isOpen && (
        <div
          id="sound-library-drawer-body"
          className="mt-6 pt-6 border-t border-[#2236E8]/18 space-y-6"
        >
          {/* Target Channel Strip Selector */}
          <div>
            <p className="font-mono text-xs text-[#0E1A80]/80 mb-2.5">
              Target channel to load into (Ch {targetChannelCode})
            </p>
            <div
              role="group"
              aria-label="Select target mixer channel"
              className="flex flex-wrap gap-2"
            >
              {MIXER_LAYERS.map((layer, idx) => {
                const selected = layer.id === targetChannel;
                const chNum = String(idx + 1).padStart(2, '0');
                const currentSound = getSoundById(channelSources[layer.id]);
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => onSelectTargetChannel(layer.id)}
                    aria-pressed={selected}
                    data-testid={`target-channel-${layer.id}`}
                    className={`min-h-[44px] max-w-full rounded-full px-4 py-2 font-mono text-xs transition-colors truncate cursor-pointer ${
                      selected
                        ? 'bg-[#2236E8] text-[#FFFFFF]'
                        : 'border border-[#2236E8]/30 bg-[#FFFFFF]/65 text-[#0E1A80] hover:border-[#2236E8] hover:bg-[#FFFFFF]'
                    }`}
                  >
                    Ch {chNum} · {currentSound.shortTitle}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category Filter Pills */}
          <div>
            <p className="font-mono text-xs text-[#0E1A80]/80 mb-2.5">Filter by category</p>
            <div role="group" aria-label="Sound categories" className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                aria-pressed={selectedCategory === 'all'}
                data-testid="category-filter-all"
                className={`min-h-[44px] rounded-full px-5 py-2 font-serif text-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === 'all'
                    ? 'bg-[#EE6A2C] text-[#FFFFFF]'
                    : 'border border-[#2236E8]/30 bg-[#FFFFFF]/65 text-[#0E1A80] hover:border-[#2236E8] hover:bg-[#FFFFFF]'
                }`}
              >
                All ({SOUND_LIBRARY.length})
              </button>
              {SOUND_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    aria-pressed={active}
                    data-testid={`category-filter-${cat.id}`}
                    className={`min-h-[44px] rounded-full px-5 py-2 font-serif text-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#EE6A2C] text-[#FFFFFF]'
                        : 'border border-[#2236E8]/30 bg-[#FFFFFF]/65 text-[#0E1A80] hover:border-[#2236E8] hover:bg-[#FFFFFF]'
                    }`}
                  >
                    {cat.label} ({categoryCounts[cat.id]})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Archival Entry Rows */}
          <div className="border-y border-[#2236E8]/22 divide-y divide-[#2236E8]/14">
            {visibleSounds.map((entry) => {
              const isLoadedInTarget = channelSources[targetChannel] === entry.id;
              const loadedChannels = MIXER_LAYERS.map((l, idx) =>
                channelSources[l.id] === entry.id ? String(idx + 1).padStart(2, '0') : null
              ).filter((x): x is string => x !== null);
              const isPreviewPlaying = previewPlayingId === entry.id;
              const isPreviewLoading = previewLoadingId === entry.id;

              return (
                <article
                  key={entry.id}
                  data-testid={`library-item-${entry.id}`}
                  className={`py-5 px-3 -mx-3 rounded-2xl transition-colors ${
                    isLoadedInTarget ? 'bg-[#2236E8]/[0.06]' : 'hover:bg-[#FFFFFF]/65'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-[0.14em] text-[#0E1A80]/75">
                        <span className="text-[#B8430F] font-medium tabular-nums">
                          {entry.trackCode}
                        </span>
                        <span>{entry.category}</span>
                        <span>{entry.playMode === 'oneshot' ? 'Spaced cue' : 'Loop'}</span>
                        <span className="tabular-nums">
                          {formatDurationCompact(entry.durationSeconds)}
                        </span>
                        {loadedChannels.length > 0 && (
                          <span className="text-[#2236E8] font-medium">
                            Active in Ch {loadedChannels.join(', ')}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
                        <h3 className="font-serif text-2xl leading-snug text-[#0E1A80] break-words">
                          {entry.shortTitle}
                        </h3>
                        {entry.title !== entry.shortTitle && (
                          <span className="font-mono text-xs text-[#0E1A80]/70 truncate max-w-full">
                            {entry.title}
                          </span>
                        )}
                      </div>

                      <p className="font-serif text-lg leading-snug text-[#0E1A80]/90 max-w-[65ch]">
                        {entry.description}
                        {entry.caveat ? ` (${entry.caveat})` : ''}
                      </p>

                      <p className="font-mono text-xs text-[#0E1A80]/78 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span>Recorded by {entry.creator}</span>
                        {entry.location && <span>· {entry.location}</span>}
                        <span>· {entry.licence}</span>
                        <span>·</span>
                        <a
                          href={entry.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#2236E8] underline underline-offset-4 hover:text-[#0E1A80]"
                        >
                          Freesound record
                        </a>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onTogglePreview(entry.id)}
                        aria-pressed={isPreviewPlaying}
                        data-testid={`preview-sound-${entry.id}`}
                        className={`inline-flex min-h-[44px] items-center justify-center rounded-full px-4 py-2 font-mono text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isPreviewPlaying
                            ? 'bg-[#EE6A2C] text-[#FFFFFF]'
                            : 'border border-[#2236E8]/30 bg-[#FFFFFF]/80 text-[#0E1A80] hover:border-[#2236E8] hover:bg-[#FFFFFF]'
                        }`}
                      >
                        {isPreviewLoading
                          ? 'Loading...'
                          : isPreviewPlaying
                            ? 'Stop preview'
                            : 'Preview'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onAssignSound(targetChannel, entry.id)}
                        aria-pressed={isLoadedInTarget}
                        data-testid={`assign-sound-${entry.id}`}
                        className={`inline-flex min-h-[44px] items-center justify-center rounded-full px-5 py-2 font-serif text-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isLoadedInTarget
                            ? 'bg-[#2236E8] text-[#FFFFFF]'
                            : 'border border-[#2236E8]/35 bg-[#FFFFFF] text-[#2236E8] hover:bg-[#2236E8] hover:text-[#FFFFFF]'
                        }`}
                      >
                        {isLoadedInTarget
                          ? `Loaded in Ch ${targetChannelCode}`
                          : `Load into Ch ${targetChannelCode}`}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
