export type MoodId = 'nostalgic' | 'lonely' | 'hopeful';

export type RainLayerKey = 'softRain' | 'heavyRain' | 'distantThunder';

export type RainMix = Record<RainLayerKey, number>;

export type MixerLayerId =
  | 'seamlessRain'
  | 'tinRoof'
  | 'nightDownpour'
  | 'metalRoof'
  | 'rickshawBell';

export type MixerLevels = Record<MixerLayerId, number>; // 0..100 percentage

export interface MixerLayerMeta {
  id: MixerLayerId;
  name: string;
  sublabel: string;
  defaultPercent: number;
  kind: 'loop' | 'oneshot';
  urls: string[];
}

export const MIXER_LAYERS: MixerLayerMeta[] = [
  {
    id: 'seamlessRain',
    name: 'Seamless rain',
    sublabel: 'soft, steady',
    defaultPercent: 70,
    kind: 'loop',
    urls: ['/assets/aistudio/78522__joedeshon__rain_on_a_roof_01_641bd5ba.wav'],
  },
  {
    id: 'tinRoof',
    name: 'Tin roof',
    sublabel: 'close, bright',
    defaultPercent: 35,
    kind: 'loop',
    urls: ['/assets/aistudio/23087__digifishmusic__rain-on-a-tin-roof_dbfb4456.wav'],
  },
  {
    id: 'nightDownpour',
    name: 'Night downpour',
    sublabel: 'heavy, wide',
    defaultPercent: 30,
    kind: 'loop',
    urls: ['/assets/aistudio/184627__erbsland-music__heavy-rain-in-the-night-on-roof-and-window_697a3eba.wav'],
  },
  {
    id: 'metalRoof',
    name: 'Metal roof',
    sublabel: 'drumming',
    defaultPercent: 25,
    kind: 'loop',
    urls: ['/assets/aistudio/23087__digifishmusic__rain-on-a-tin-roof_dbfb4456.wav'],
  },
  {
    id: 'rickshawBell',
    name: 'Rickshaw bell',
    sublabel: 'Kolkata, passing',
    defaultPercent: 40,
    kind: 'oneshot',
    urls: [
      '/assets/aistudio/245287__calcuttan__rickshawfreeschoolstreetjune252013_0002_7f661ed7.aiff',
    ],
  },
];

export const DEFAULT_MIXER_LEVELS: MixerLevels = {
  seamlessRain: 70,
  tinRoof: 35,
  nightDownpour: 30,
  metalRoof: 25,
  rickshawBell: 40,
};

export interface FilterConfig {
  lowpassHz: number;
  highShelfFreqHz: number;
  highShelfGainDb: number;
  label: string;
}

export const DEFAULT_FILTER_CONFIG: FilterConfig = {
  lowpassHz: 14000,
  highShelfFreqHz: 3600,
  highShelfGainDb: 0,
  label: 'BALANCED',
};

export interface ListenMoodPreset {
  id: MoodId;
  number: string;
  name: string;
  levels: MixerLevels;
  filter: FilterConfig;
}

export const LISTEN_MOOD_PRESETS: ListenMoodPreset[] = [
  {
    id: 'nostalgic',
    number: '01',
    name: 'Nostalgic',
    levels: {
      seamlessRain: 64,
      tinRoof: 68,
      nightDownpour: 26,
      metalRoof: 24,
      rickshawBell: 45,
    },
    filter: {
      lowpassHz: 4800,
      highShelfFreqHz: 3200,
      highShelfGainDb: -4.2,
      label: 'WARM · HIGH-SHELF CUT',
    },
  },
  {
    id: 'lonely',
    number: '02',
    name: 'Lonely',
    levels: {
      seamlessRain: 48,
      tinRoof: 18,
      nightDownpour: 82,
      metalRoof: 22,
      rickshawBell: 6,
    },
    filter: {
      lowpassHz: 2500,
      highShelfFreqHz: 3200,
      highShelfGainDb: -2.0,
      label: 'MUFFLED · LPF 2.5 KHZ',
    },
  },
  {
    id: 'hopeful',
    number: '03',
    name: 'Hopeful',
    levels: {
      seamlessRain: 42,
      tinRoof: 44,
      nightDownpour: 15,
      metalRoof: 68,
      rickshawBell: 74,
    },
    filter: {
      lowpassHz: 16500,
      highShelfFreqHz: 3600,
      highShelfGainDb: 3.8,
      label: 'BRIGHT · HIGH-SHELF BOOST',
    },
  },
];

export const SOUND_CREDITS: Array<{ layer: string; creator: string; title: string }> = [
  { layer: 'Seamless rain', creator: 'joedeshon', title: 'Rain on a Roof 01' },
  { layer: 'Tin roof', creator: 'digifishmusic', title: 'Rain on a Tin Roof' },
  {
    layer: 'Night downpour',
    creator: 'erbsland-music',
    title: 'Heavy Rain in the Night on Roof and Window',
  },
  {
    layer: 'Rickshaw bell',
    creator: 'calcuttan',
    title: 'Rickshaw, Free School Street (June 25 2013)',
  },
];

export const AUDIO_ASSETS = {
  rainRoof: '/assets/aistudio/78522__joedeshon__rain_on_a_roof_01_641bd5ba.wav',
  heavyWindow: '/assets/aistudio/184627__erbsland-music__heavy-rain-in-the-night-on-roof-and-window_697a3eba.wav',
  tinRoof: '/assets/aistudio/23087__digifishmusic__rain-on-a-tin-roof_dbfb4456.wav',
  streetAmbience: '/assets/aistudio/245287__calcuttan__rickshawfreeschoolstreetjune252013_0002_7f661ed7.aiff',
} as const;

export type FilterToneLabel = 'WARM' | 'MUFFLED' | 'BRIGHT';

export interface MoodAudioProfile {
  filterCutoffHz: number;
  filterTone: FilterToneLabel;
  rainRoofGain: number;
  heavyWindowGain: number;
  tinRoofGain: number;
  streetSwellGain: number;
}

export interface MoodPreset {
  id: MoodId;
  number: string;
  name: string;
  trackName: string;
  monoLine: string;
  photoSrc: string;
  photoAlt: string;
  photoPosition: string;
  photoCropClass?: string;
  rainStreakDensity: number;
  rainStreakSpeed: number;
  mix: RainMix;
  audioProfile: MoodAudioProfile;
}

export const MOODS: MoodPreset[] = [
  {
    id: 'nostalgic',
    number: '01',
    name: 'Nostalgic',
    trackName: 'I. Chai Under Tin',
    monoLine: 'CARDAMOM STEAM AND WARM PAVEMENT AFTER DUSK',
    photoSrc: '/assets/aistudio/image_33680ab0.png',
    photoAlt: 'Classical architectural ruins under golden sunlit clouds',
    photoPosition: 'center center',
    rainStreakDensity: 0.72,
    rainStreakSpeed: 1.0,
    mix: {
      softRain: 0.72,
      heavyRain: 0.34,
      distantThunder: 0.46,
    },
    audioProfile: {
      filterCutoffHz: 4800,
      filterTone: 'WARM',
      rainRoofGain: 0.64,
      heavyWindowGain: 0.26,
      tinRoofGain: 0.68,
      streetSwellGain: 0.45,
    },
  },
  {
    id: 'lonely',
    number: '02',
    name: 'Lonely',
    trackName: 'II. Midnight Louvers',
    monoLine: 'HEAVY SHEETS OF RAIN AGAINST ONE LIT WINDOW',
    photoSrc: '/assets/aistudio/image_7bbfd0f9.png',
    photoAlt: 'Classical temple and solitary statue framed against a dark nocturnal sky',
    photoPosition: '50% 100%',
    photoCropClass: 'scale-[1.46] origin-[50%_98%]',
    rainStreakDensity: 1.0,
    rainStreakSpeed: 1.32,
    mix: {
      softRain: 0.45,
      heavyRain: 0.9,
      distantThunder: 0.64,
    },
    audioProfile: {
      filterCutoffHz: 2500,
      filterTone: 'MUFFLED',
      rainRoofGain: 0.48,
      heavyWindowGain: 0.82,
      tinRoofGain: 0.18,
      streetSwellGain: 0.06,
    },
  },
  {
    id: 'hopeful',
    number: '03',
    name: 'Hopeful',
    trackName: 'III. Silver Puddles',
    monoLine: 'DAWN LIGHT BREAKING THROUGH FINE MORNING MIST',
    photoSrc: '/assets/aistudio/image_e68cc7b6.png',
    photoAlt: 'Armored hands lifting a golden crown through deep blue mountain mist',
    photoPosition: '46% center',
    rainStreakDensity: 0.45,
    rainStreakSpeed: 0.78,
    mix: {
      softRain: 0.68,
      heavyRain: 0.1,
      distantThunder: 0.08,
    },
    audioProfile: {
      filterCutoffHz: 16500,
      filterTone: 'BRIGHT',
      rainRoofGain: 0.42,
      heavyWindowGain: 0.15,
      tinRoofGain: 0.44,
      streetSwellGain: 0.74,
    },
  },
];

export function getMoodById(id: MoodId): MoodPreset {
  return MOODS.find((mood) => mood.id === id) ?? MOODS[0];
}

export function getListenPresetById(id: MoodId): ListenMoodPreset {
  return LISTEN_MOOD_PRESETS.find((preset) => preset.id === id) ?? LISTEN_MOOD_PRESETS[0];
}
