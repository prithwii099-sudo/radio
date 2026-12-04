export type SoundCategory = 'rain' | 'thunder' | 'water' | 'urban' | 'nature';

export type SoundPlayMode = 'loop' | 'oneshot';

export interface SoundEntry {
  id: string;
  shareCode: string;
  trackCode: string;
  title: string;
  shortTitle: string;
  category: SoundCategory;
  playMode: SoundPlayMode;
  url: string;
  durationSeconds: number;
  description: string;
  caveat?: string;
  location: string | null;
  creator: string;
  licence: string;
  sourceUrl: string;
  moodAffinity: 'nostalgic' | 'lonely' | 'hopeful';
  applyMetalResonance?: boolean;
}

export const SOUND_CATEGORIES: Array<{ id: SoundCategory; label: string }> = [
  { id: 'rain', label: 'Rain' },
  { id: 'thunder', label: 'Thunder' },
  { id: 'water', label: 'Water' },
  { id: 'urban', label: 'Urban' },
  { id: 'nature', label: 'Nature' },
];

export const SOUND_LIBRARY: SoundEntry[] = [
  // --- Original Core Field Recordings (retained intact) ---
  {
    id: 'rain-on-roof',
    shareCode: 'r0',
    trackCode: 'A1',
    title: 'Rain on a Roof 01',
    shortTitle: 'Rain on a roof',
    category: 'rain',
    playMode: 'loop',
    url: '/assets/audio/rain-on-roof.m4a',
    durationSeconds: 122.2,
    description: 'Soft, steady rainfall settling across a broad roof surface.',
    location: null,
    creator: 'joedeshon',
    licence: 'Freesound Archive (CC BY)',
    sourceUrl: 'https://freesound.org/people/joedeshon/',
    moodAffinity: 'nostalgic',
  },
  {
    id: 'tin-roof',
    shareCode: 't0',
    trackCode: 'A2',
    title: 'Rain on a Tin Roof',
    shortTitle: 'Tin roof patter',
    category: 'rain',
    playMode: 'loop',
    url: '/assets/audio/tin-roof.m4a',
    durationSeconds: 28.3,
    description: 'Close, bright raindrops striking bare corrugated iron sheeting.',
    location: null,
    creator: 'digifishmusic',
    licence: 'Freesound Archive (CC BY)',
    sourceUrl: 'https://freesound.org/people/digifishmusic/',
    moodAffinity: 'nostalgic',
  },
  {
    id: 'metal-roof',
    shareCode: 'm0',
    trackCode: 'A3',
    title: 'Rain on a Tin Roof (Warm Metal Resonance)',
    shortTitle: 'Metal roof drumming',
    category: 'rain',
    playMode: 'loop',
    url: '/assets/audio/tin-roof.m4a',
    durationSeconds: 28.3,
    description: 'Warm low-mid drumming EQ curve sculpted from the tin-roof recording.',
    location: null,
    creator: 'digifishmusic',
    licence: 'Freesound Archive (CC BY)',
    sourceUrl: 'https://freesound.org/people/digifishmusic/',
    moodAffinity: 'hopeful',
    applyMetalResonance: true,
  },
  {
    id: 'night-downpour',
    shareCode: 'n0',
    trackCode: 'B1',
    title: 'Heavy Rain in the Night on Roof and Window',
    shortTitle: 'Heavy night downpour',
    category: 'rain',
    playMode: 'loop',
    url: '/assets/audio/night-downpour.m4a',
    durationSeconds: 142.0,
    description: 'Dense midnight storm sheets washing heavily across roof tiles and glass.',
    location: null,
    creator: 'erbsland-music',
    licence: 'Freesound Archive (CC Sampling / CC BY)',
    sourceUrl: 'https://freesound.org/people/erbsland-music/',
    moodAffinity: 'lonely',
  },
  {
    id: 'rickshaw-bell',
    shareCode: 'k0',
    trackCode: 'B2',
    title: 'Rickshaw, Free School Street (June 25 2013)',
    shortTitle: 'Rickshaw bell',
    category: 'urban',
    playMode: 'oneshot',
    url: '/assets/audio/rickshaw-bell.m4a',
    durationSeconds: 14.9,
    description: 'Brass cycle-rickshaw bell passing through rain-wet street bustle.',
    location: 'Kolkata, India',
    creator: 'Sudipto Roy (calcuttan)',
    licence: 'Freesound Archive (CC BY)',
    sourceUrl: 'https://freesound.org/people/calcuttan/sounds/245287/',
    moodAffinity: 'nostalgic',
  },

  // --- Newly Integrated Archive Recordings ---
  {
    id: 'distant-thunder-sarson',
    shareCode: 'th',
    trackCode: 'C1',
    title: 'Distant Thunder.wav',
    shortTitle: 'Distant thunder',
    category: 'thunder',
    playMode: 'oneshot',
    url: '/audio/thunder/distant-thunder-sarson-web.mp3',
    durationSeconds: 17.3,
    description: 'Low rolling thunder from afar with no close rain wash (explicit non-Dhaka origin).',
    location: null,
    creator: 'sarson',
    licence: 'Freesound source record (licence doc pending)',
    sourceUrl: 'https://freesound.org/people/sarson/sounds/195522/',
    moodAffinity: 'lonely',
  },
  {
    id: 'indoor-rain-on-glass-nicoproson',
    shareCode: 'wg',
    trackCode: 'C2',
    title: 'RAIN on glass window.wav',
    shortTitle: 'Rain on glass window',
    category: 'water',
    playMode: 'loop',
    url: '/audio/water/indoor-rain-on-glass-nicoproson-web.mp3',
    durationSeconds: 174.0,
    description: 'Light interior rain heard softly against a windowpane.',
    location: null,
    creator: 'nicoproson',
    licence: 'Freesound source record (licence doc pending)',
    sourceUrl: 'https://freesound.org/people/nicoproson/sounds/648529/',
    moodAffinity: 'lonely',
  },
  {
    id: 'roof-drips-pillonoise',
    shareCode: 'wd',
    trackCode: 'C3',
    title: 'dribbling rain (snow melt from roof) [1]',
    shortTitle: 'Roof drips into puddles',
    category: 'water',
    playMode: 'loop',
    url: '/audio/water/roof-drips-pillonoise-web.mp3',
    durationSeconds: 65.8,
    description: 'Rhythmic roof runoff dripping steadily into standing puddles.',
    location: null,
    creator: 'pillonoise',
    licence: 'Freesound source record (licence doc pending)',
    sourceUrl: 'https://freesound.org/people/pillonoise/sounds/329575/',
    moodAffinity: 'hopeful',
  },
  {
    id: 'rainwater-drain-benboncan',
    shareCode: 'wr',
    trackCode: 'C4',
    title: 'Rainwater.wav',
    shortTitle: 'Gutter & drain flow',
    category: 'water',
    playMode: 'loop',
    url: '/audio/water/rainwater-drain-benboncan-web.mp3',
    durationSeconds: 112.9,
    description: 'Rainwater leaving blocked guttering and gurgling into a drain.',
    location: null,
    creator: 'Benboncan',
    licence: 'Freesound source record (licence doc pending)',
    sourceUrl: 'https://freesound.org/people/Benboncan/sounds/56879/',
    moodAffinity: 'nostalgic',
  },
  {
    id: 'puddle-footsteps-inspectorj',
    shareCode: 'uf',
    trackCode: 'D1',
    title: 'Footsteps, Puddles, B.wav',
    shortTitle: 'Puddle footsteps',
    category: 'urban',
    playMode: 'oneshot',
    url: '/audio/urban/puddle-footsteps-inspectorj-web.mp3',
    durationSeconds: 39.9,
    description: 'Splashing footsteps moving through small puddles and mud.',
    caveat: 'Creator notes periodic wind interference.',
    location: null,
    creator: 'InspectorJ',
    licence: 'Freesound source record (licence doc pending)',
    sourceUrl: 'https://freesound.org/people/InspectorJ/sounds/329602/',
    moodAffinity: 'nostalgic',
  },
  {
    id: 'wet-road-cars-pbimal',
    shareCode: 'uc',
    trackCode: 'D2',
    title: 'cars-passing-by-rainy-road',
    shortTitle: 'Wet road traffic',
    category: 'urban',
    playMode: 'loop',
    url: '/audio/urban/wet-road-cars-pbimal-web.mp3',
    durationSeconds: 30.8,
    description: 'Distant small cars passing along a rainy road; not claimed as Dhaka.',
    caveat: 'White-noise-like wash.',
    location: null,
    creator: 'pbimal',
    licence: 'Freesound source record (licence doc pending)',
    sourceUrl: 'https://freesound.org/people/pbimal/sounds/806390/',
    moodAffinity: 'lonely',
  },
  {
    id: 'traditional-bicycle-bell-trpete',
    shareCode: 'ub',
    trackCode: 'D3',
    title: 'Traditional Bicycle Bell.wav',
    shortTitle: 'Bicycle bell',
    category: 'urban',
    playMode: 'oneshot',
    url: '/audio/urban/traditional-bicycle-bell-trpete-web.mp3',
    durationSeconds: 59.2,
    description: 'Focused ringing of a traditional English bicycle bell (not a Dhaka rickshaw).',
    location: 'Non-Dhaka (English bell)',
    creator: 'trpete',
    licence: 'Freesound source record (licence doc pending)',
    sourceUrl: 'https://freesound.org/people/trpete/sounds/688055/',
    moodAffinity: 'hopeful',
  },
  {
    id: 'quiet-town-ambience-seroutonin',
    shareCode: 'ut',
    trackCode: 'D4',
    title: 'Town Ambience during the day',
    shortTitle: 'Quiet town ambience',
    category: 'urban',
    playMode: 'loop',
    url: '/audio/urban/quiet-town-ambience-seroutonin-web.mp3',
    durationSeconds: 117.5,
    description: 'Quiet daytime neighbourhood ambience with street murmur, birdsong and a distant dog.',
    location: null,
    creator: 'serøutōnin//deprivəd',
    licence: 'Freesound source record (licence doc pending)',
    sourceUrl: 'https://freesound.org/people/ser%C3%B8ut%C5%8Dnin--depriv%C9%99d/sounds/882906/',
    moodAffinity: 'hopeful',
  },
  {
    id: 'monsoon-night-frogs-felix-blume',
    shareCode: 'nf',
    trackCode: 'E1',
    title: 'Night in Gran Sabana Venezuela, some crickets and frogs',
    shortTitle: 'Night crickets & frogs',
    category: 'nature',
    playMode: 'loop',
    url: '/audio/nature/monsoon-night-frogs-felix-blume-web.mp3',
    durationSeconds: 176.5,
    description: 'Night crickets and frogs recorded in Venezuela (non-Dhaka field recording).',
    location: 'Gran Sabana, Venezuela',
    creator: 'felix.blume',
    licence: 'Freesound source record (licence doc pending)',
    sourceUrl: 'https://freesound.org/people/felix.blume/sounds/466838/',
    moodAffinity: 'lonely',
  },
  {
    id: 'birds-and-rain-mmiron',
    shareCode: 'nb',
    trackCode: 'E2',
    title: 'Birds and rain sounds',
    shortTitle: 'Birds & passing rain',
    category: 'nature',
    playMode: 'loop',
    url: '/audio/nature/birds-and-rain-mmiron-web.mp3',
    durationSeconds: 98.8,
    description: 'Village birds followed by passing rain (geographic location unverified).',
    location: null,
    creator: 'mmiron',
    licence: 'Freesound source record (licence doc pending)',
    sourceUrl: 'https://freesound.org/people/mmiron/sounds/839768/',
    moodAffinity: 'hopeful',
  },
];

export type SoundId = string;

const SOUND_BY_ID = new Map<string, SoundEntry>(SOUND_LIBRARY.map((s) => [s.id, s]));
const SOUND_BY_CODE = new Map<string, SoundEntry>(SOUND_LIBRARY.map((s) => [s.shareCode, s]));

export function getSoundById(id: string): SoundEntry {
  return SOUND_BY_ID.get(id) ?? SOUND_LIBRARY[0];
}

export function findSoundById(id: string): SoundEntry | undefined {
  return SOUND_BY_ID.get(id);
}

export function findSoundByShareCode(code: string): SoundEntry | undefined {
  return SOUND_BY_CODE.get(code);
}

export function formatDurationCompact(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}
