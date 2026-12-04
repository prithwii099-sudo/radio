import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AUDIO_ASSETS,
  DEFAULT_MIXER_LEVELS,
  LISTEN_MOOD_PRESETS,
  MIXER_LAYERS,
  MOODS,
  getListenPresetById,
} from '../data/moods';
import { SOUND_LIBRARY, findSoundById } from '../data/soundLibrary';
import { parseAiffPcm } from './aiffDecoder';
import { computeRmsTrimGain, pickRandomStartOffset } from './loopProcessor';
import {
  DRIFT_AMPLITUDE,
  LOOP_CROSSFADE_SECONDS,
  MOOD_CROSSFADE_SECONDS,
  PLAY_FADE_IN_SECONDS,
  RICKSHAW_MAX_INTERVAL_MS,
  RICKSHAW_MIN_INTERVAL_MS,
  clampGain,
  clampPercent,
  interpolateMixerLevels,
  pickRickshawIntervalMs,
  pickRickshawPanSweep,
  pickRickshawPitchRate,
  pickRickshawVolumeMultiplier,
  sliderPercentToLogGain,
} from './presets';
import { decodeMixHash, encodeMixHash } from './mixStorage';
import { classifyDhakaWeather } from '../weather/dhakaWeather';
import {
  POSTER_HEIGHT,
  POSTER_WIDTH,
  buildPosterBars,
  buildPosterHeadline,
  computeCoverCrop,
} from '../poster/mixPoster';
import {
  computeStudyTick,
  getDurationsForMode,
  pauseStudyRuntime,
  resumeStudyRuntime,
  startStudyFocus,
  type StudySettings,
} from '../study/studyTimer';


test('mixer defaults match exact five layers and specified percentages', () => {
  assert.deepEqual(
    MIXER_LAYERS.map((l) => l.name),
    ['Seamless rain', 'Tin roof', 'Night downpour', 'Metal roof', 'Rickshaw bell']
  );
  assert.deepEqual(DEFAULT_MIXER_LEVELS, {
    seamlessRain: 70,
    tinRoof: 35,
    nightDownpour: 30,
    metalRoof: 25,
    rickshawBell: 40,
  });
});

test('logarithmic gain curve maps 0% to 0, 100% to 1, and stays monotonic & concave', () => {
  assert.equal(sliderPercentToLogGain(0), 0);
  assert.equal(sliderPercentToLogGain(100), 1);

  const g25 = sliderPercentToLogGain(25);
  const g50 = sliderPercentToLogGain(50);
  const g75 = sliderPercentToLogGain(75);
  assert.ok(g25 > 0 && g25 < g50 && g50 < g75 && g75 < 1);
  // Logarithmic fader: midpoint gain is well below linear 0.5
  assert.ok(g50 < 0.3);
});

test('listen mood presets configure warm/muffled/bright filters, curated library sources, and 2s crossfade', () => {
  const nostalgic = getListenPresetById('nostalgic');
  const lonely = getListenPresetById('lonely');
  const hopeful = getListenPresetById('hopeful');

  assert.equal(LISTEN_MOOD_PRESETS.length, 3);
  assert.equal(MOOD_CROSSFADE_SECONDS, 2.0);
  assert.equal(LOOP_CROSSFADE_SECONDS, 2.0);
  assert.equal(PLAY_FADE_IN_SECONDS, 1.5);
  assert.equal(DRIFT_AMPLITUDE, 0.06);

  assert.ok(nostalgic.filter.highShelfGainDb < 0); // Nostalgic: slight high-shelf cut
  assert.equal(lonely.filter.lowpassHz, 2500); // Lonely: low-pass around 2.5 kHz
  assert.ok(hopeful.filter.highShelfGainDb > 0); // Hopeful: slight high-shelf boost

  // Every preset uses valid SoundLibrary entries across all 5 channels
  const showcased = new Set<string>();
  for (const preset of LISTEN_MOOD_PRESETS) {
    for (const soundId of Object.values(preset.sources)) {
      assert.ok(findSoundById(soundId), `Unknown preset sound ID: ${soundId}`);
      showcased.add(soundId);
    }
  }
  // Across the 3 mood presets, all 15 SoundLibrary entries are showcased
  assert.equal(showcased.size, SOUND_LIBRARY.length);
  assert.ok(lonely.levels.seamlessRain > nostalgic.levels.seamlessRain);
  assert.ok(hopeful.levels.nightDownpour > nostalgic.levels.nightDownpour);
});

test('interpolateMixerLevels transitions cleanly between presets', () => {
  const from = DEFAULT_MIXER_LEVELS;
  const to = getListenPresetById('lonely').levels;

  assert.deepEqual(interpolateMixerLevels(from, to, 0), from);
  assert.deepEqual(interpolateMixerLevels(from, to, 1), to);
  const mid = interpolateMixerLevels(from, to, 0.5);
  assert.equal(mid.nightDownpour, clampPercent((from.nightDownpour + to.nightDownpour) / 2));
});

test('rickshaw bell interval, pitch (+/-1.5st), volume (+/-15%), and pan sweep (2-3s) stay strictly bounded', () => {
  assert.equal(pickRickshawIntervalMs(0), null);

  const frequent = pickRickshawIntervalMs(100, () => 0.5);
  const rare = pickRickshawIntervalMs(5, () => 0.5);
  assert.ok(frequent !== null && rare !== null);
  assert.ok(frequent >= RICKSHAW_MIN_INTERVAL_MS && frequent <= RICKSHAW_MAX_INTERVAL_MS);
  assert.ok(rare >= RICKSHAW_MIN_INTERVAL_MS && rare <= RICKSHAW_MAX_INTERVAL_MS);
  assert.ok(frequent < rare);

  const minPitch = pickRickshawPitchRate(() => 0);
  const maxPitch = pickRickshawPitchRate(() => 1);
  assert.ok(Math.abs(minPitch - Math.pow(2, -1.5 / 12)) < 0.001);
  assert.ok(Math.abs(maxPitch - Math.pow(2, 1.5 / 12)) < 0.001);

  assert.equal(pickRickshawVolumeMultiplier(() => 0), 0.85);
  assert.equal(pickRickshawVolumeMultiplier(() => 1), 1.15);

  const sweepL2R = pickRickshawPanSweep(() => 0.1);
  assert.equal(sweepL2R.startPan, -0.85);
  assert.equal(sweepL2R.endPan, 0.85);
  assert.ok(sweepL2R.durationSeconds >= 2.0 && sweepL2R.durationSeconds <= 3.0);

  const sweepR2L = pickRickshawPanSweep(() => 0.9);
  assert.equal(sweepR2L.startPan, 0.85);
  assert.equal(sweepR2L.endPan, -0.85);
  assert.ok(sweepR2L.durationSeconds >= 2.0 && sweepR2L.durationSeconds <= 3.0);
});

function buildSyntheticAiffBuffer(sampleRate: number, samples: number[]): ArrayBuffer {
  const channels = 1;
  const bytesPerSample = 2;
  const numFrames = samples.length;
  const ssndDataSize = numFrames * channels * bytesPerSample;
  const totalSize = 12 + (8 + 18) + (8 + 8 + ssndDataSize);
  const buf = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const writeAscii = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeAscii(0, 'FORM');
  view.setUint32(4, totalSize - 8, false);
  writeAscii(8, 'AIFF');

  // COMM chunk (18 bytes)
  writeAscii(12, 'COMM');
  view.setUint32(16, 18, false);
  view.setUint16(20, channels, false);
  view.setUint32(22, numFrames, false);
  view.setUint16(26, 16, false);
  // Encode 44100 Hz (0x400E 0xAC440000 0x00000000) or 48000 Hz (0x400E 0xBB800000 0x00000000)
  view.setUint16(28, 0x400e, false);
  view.setUint32(30, sampleRate === 48000 ? 0xbb800000 : 0xac440000, false);
  view.setUint32(34, 0, false);

  // SSND chunk
  const ssndStart = 38;
  writeAscii(ssndStart, 'SSND');
  view.setUint32(ssndStart + 4, 8 + ssndDataSize, false);
  view.setUint32(ssndStart + 8, 0, false);
  view.setUint32(ssndStart + 12, 0, false);
  samples.forEach((val, idx) => {
    view.setInt16(ssndStart + 16 + idx * 2, val, false);
  });
  return buf;
}

test('parseAiffPcm decodes 16-bit PCM AIFF buffers and all 14 verified local audio recordings exist on disk', () => {
  const synthBuf = buildSyntheticAiffBuffer(48000, [0, 16384, -16384, 32767]);
  const decoded = parseAiffPcm(synthBuf);
  assert.equal(decoded.channels, 1);
  assert.equal(decoded.sampleRate, 48000);
  assert.equal(decoded.length, 4);
  assert.ok(Math.abs(decoded.channelData[0][1] - 0.5) < 0.001);

  const uniqueAudioUrls = new Set<string>(Object.values(AUDIO_ASSETS));
  const ids = new Set<string>();
  const codes = new Set<string>();
  for (const entry of SOUND_LIBRARY) {
    assert.ok(!ids.has(entry.id), `Duplicate sound id: ${entry.id}`);
    assert.ok(!codes.has(entry.shareCode), `Duplicate shareCode: ${entry.shareCode}`);
    ids.add(entry.id);
    codes.add(entry.shareCode);
    assert.ok(entry.durationSeconds > 10, `Unexpected duration for ${entry.id}`);
    assert.ok(entry.creator.length > 0 && entry.licence.length > 0);
    assert.ok(entry.sourceUrl.startsWith('https://freesound.org/'));
    uniqueAudioUrls.add(entry.url);
  }

  let totalAudioBytes = 0;
  for (const url of uniqueAudioUrls) {
    assert.ok(
      url.endsWith('.m4a') || url.endsWith('.mp3'),
      `Expected compressed .m4a or .mp3 asset, got ${url}`
    );
    const fullPath = path.join(process.cwd(), 'public', url.replace(/^\//, ''));
    assert.ok(fs.existsSync(fullPath), `Missing audio asset on disk: ${fullPath}`);
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 100_000, `Audio file unexpectedly tiny: ${fullPath}`);
    totalAudioBytes += stat.size;
  }
  assert.equal(uniqueAudioUrls.size, 14);
  assert.ok(totalAudioBytes < 28 * 1024 * 1024, `Audio footprint too large: ${totalAudioBytes}`);

  // Thunder, bicycle bells, and footsteps must preserve natural oneshot playback
  assert.equal(findSoundById('distant-thunder-sarson')?.playMode, 'oneshot');
  assert.equal(findSoundById('traditional-bicycle-bell-trpete')?.playMode, 'oneshot');
  assert.equal(findSoundById('rickshaw-bell')?.playMode, 'oneshot');
  assert.equal(findSoundById('puddle-footsteps-inspectorj')?.playMode, 'oneshot');

  // Unverified locations must not be fabricated; explicit Venezuela origin must be preserved
  assert.equal(findSoundById('distant-thunder-sarson')?.location, null);
  assert.equal(findSoundById('monsoon-night-frogs-felix-blume')?.location, 'Gran Sabana, Venezuela');

  for (const mood of MOODS) {
    const imgPath = path.join(process.cwd(), 'public', mood.photoSrc.replace(/^\//, ''));
    assert.ok(
      /\.(png|webp)$/i.test(mood.photoSrc),
      `Expected PNG/WebP mood photo: ${mood.photoSrc}`
    );
    assert.ok(fs.existsSync(imgPath), `Missing mood photo on disk: ${imgPath}`);
  }

  assert.equal(clampGain(1.5), 1);
  assert.ok(pickRandomStartOffset(120, () => 0.4) === 48);

  const hotTrim = computeRmsTrimGain([new Float32Array(1000).fill(0.16)], 0.08, 4.5);
  assert.ok(Math.abs(hotTrim - 0.5) < 0.01);
});


test('encodeMixHash and decodeMixHash roundtrip legacy v1 mixes and v2 custom sound mixes cleanly', () => {
  const legacySample = {
    levels: {
      seamlessRain: 72,
      tinRoof: 44,
      nightDownpour: 15,
      metalRoof: 88,
      rickshawBell: 63,
    },
    masterVolumePercent: 91,
    preset: 'custom' as const,
  };

  const legacyHash = encodeMixHash(legacySample);
  assert.equal(legacyHash, '#mix=72.44.15.88.63.91.custom');
  assert.deepEqual(decodeMixHash(legacyHash), legacySample);

  const customSourceSample = {
    ...legacySample,
    sources: {
      seamlessRain: 'birds-and-rain-mmiron',
      tinRoof: 'distant-thunder-sarson',
      nightDownpour: 'indoor-rain-on-glass-nicoproson',
      metalRoof: 'monsoon-night-frogs-felix-blume',
      rickshawBell: 'traditional-bicycle-bell-trpete',
    },
  };
  const v2Hash = encodeMixHash(customSourceSample);
  assert.equal(v2Hash, '#mix=72.44.15.88.63.91.custom~nb.th.wg.nf.ub');
  assert.deepEqual(decodeMixHash(v2Hash), customSourceSample);

  assert.equal(decodeMixHash(''), null);
  assert.equal(decodeMixHash('#mix=bad.data'), null);
});

test('classifyDhakaWeather maps rainy, storm, and clear WMO codes accurately', () => {
  const storm = classifyDhakaWeather(95, 6.2, 27.4);
  assert.equal(storm.isRaining, true);
  assert.equal(storm.matchedMood, 'lonely');
  assert.equal(storm.temperatureC, 27);

  const drizzle = classifyDhakaWeather(53, 0.8, 29.1);
  assert.equal(drizzle.isRaining, true);
  assert.equal(drizzle.matchedMood, 'nostalgic');

  const dry = classifyDhakaWeather(1, 0, 32.6);
  assert.equal(dry.isRaining, false);
  assert.equal(dry.matchedMood, 'hopeful');
});

test('all three moods include Rabindranath Tagore Bengali verse, own-words English meaning, and Bangla Wikisource link', () => {
  assert.equal(MOODS.length, 3);
  for (const mood of MOODS) {
    assert.equal(mood.poem.poet, 'Rabindranath Tagore');
    assert.ok(mood.poem.lines.length >= 2);
    assert.ok(mood.poem.title.length > 0);
    assert.ok(mood.poem.meaning.length > 10);
    assert.ok(mood.poem.sourceUrl.startsWith('https://bn.wikisource.org/wiki/'));
  }
});

test('mixPoster pure helpers compute 1080x1350 dimensions, bars, headlines, and cover crop math accurately', () => {
  assert.equal(POSTER_WIDTH, 1080);
  assert.equal(POSTER_HEIGHT, 1350);

  const bars = buildPosterBars({
    seamlessRain: 75,
    tinRoof: 40,
    nightDownpour: 20,
    metalRoof: 105,
    rickshawBell: -5,
  });
  assert.equal(bars.length, 5);
  assert.equal(bars[0].label, 'Seamless rain');
  assert.equal(bars[0].fillRatio, 0.75);
  assert.equal(bars[3].percent, 100);
  assert.equal(bars[4].percent, 0);
  assert.equal(bars[4].accent, true);

  const customHead = buildPosterHeadline('lonely', 'custom');
  assert.equal(customHead.badge, 'Custom mix');
  assert.ok(customHead.trackTitle.includes('Midnight behind shut louvers'));

  const crop = computeCoverCrop(1600, 900, 1080, 1350, 1, 0.5);
  assert.ok(crop.sw < 1600 && crop.sh === 900);
  assert.ok(Math.abs(crop.sw / crop.sh - 1080 / 1350) < 0.001);
});

test('studyTimer uses timestamps for background-safe focus/break transitions and pause/resume', () => {
  const settings: StudySettings = {
    enabled: true,
    mode: '25/5',
    focusMinutes: 25,
    breakMinutes: 5,
  };
  assert.deepEqual(getDurationsForMode(settings), { focusMinutes: 25, breakMinutes: 5 });

  const t0 = 1_000_000;
  let runtime = startStudyFocus(settings, t0);

  // Midway through focus (12.5 min elapsed)
  const midTick = computeStudyTick(runtime, settings, t0 + 12.5 * 60 * 1000);
  assert.equal(midTick.nextRuntime.phase, 'focus');
  assert.equal(midTick.transitionedTo, null);
  assert.ok(Math.abs(midTick.progress - 0.5) < 0.001);

  // Background jump past 25 min -> switches cleanly to break with 3 min left
  const breakTick = computeStudyTick(runtime, settings, t0 + 27 * 60 * 1000);
  assert.equal(breakTick.nextRuntime.phase, 'break');
  assert.equal(breakTick.transitionedTo, 'break');
  assert.equal(breakTick.remainingMs, 3 * 60 * 1000);

  // Jump past break end (30 min) -> returns cleanly to focus
  const nextFocusTick = computeStudyTick(breakTick.nextRuntime, settings, t0 + 31 * 60 * 1000);
  assert.equal(nextFocusTick.nextRuntime.phase, 'focus');
  assert.equal(nextFocusTick.transitionedTo, 'focus');
  assert.equal(nextFocusTick.remainingMs, 24 * 60 * 1000);

  // Pause & resume preserve exact remaining milliseconds
  const paused = pauseStudyRuntime(runtime, t0 + 5 * 60 * 1000);
  assert.equal(paused.pausedRemainingMs, 20 * 60 * 1000);
  const resumed = resumeStudyRuntime(paused, t0 + 10 * 60 * 1000);
  assert.equal(resumed.phaseEndAtMs, t0 + 30 * 60 * 1000);
});




