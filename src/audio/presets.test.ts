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

test('listen mood presets configure warm/muffled/bright filters and 2s crossfade', () => {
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

  assert.ok(lonely.levels.nightDownpour > nostalgic.levels.nightDownpour);
  assert.ok(lonely.levels.rickshawBell < 10);
  assert.ok(hopeful.levels.metalRoof > nostalgic.levels.metalRoof);
  assert.ok(hopeful.levels.rickshawBell > nostalgic.levels.rickshawBell);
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

test('parseAiffPcm decodes the uploaded .aiff rickshaw file and RMS/offset helpers behave cleanly', () => {
  const relPath = AUDIO_ASSETS.streetAmbience.replace(/^\//, '');
  const fullPath = path.join(process.cwd(), 'public', relPath);
  const bytes = fs.readFileSync(fullPath);
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

  const decoded = parseAiffPcm(arrayBuffer);
  assert.equal(decoded.channels, 2);
  assert.equal(decoded.sampleRate, 96000);
  assert.ok(decoded.length > 1_000_000);
  assert.ok(decoded.channelData[0].some((v) => Math.abs(v) > 0.01));

  assert.equal(clampGain(1.5), 1);
  assert.ok(pickRandomStartOffset(120, () => 0.4) === 48);

  const hotTrim = computeRmsTrimGain([new Float32Array(1000).fill(0.16)], 0.08, 4.5);
  assert.ok(Math.abs(hotTrim - 0.5) < 0.01);
});


test('encodeMixHash and decodeMixHash roundtrip custom slider mixes cleanly', () => {
  const sample = {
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

  const hash = encodeMixHash(sample);
  assert.equal(hash, '#mix=72.44.15.88.63.91.custom');

  const decoded = decodeMixHash(hash);
  assert.deepEqual(decoded, sample);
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




