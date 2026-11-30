import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AUDIO_ASSETS,
  DEFAULT_MIXER_LEVELS,
  LISTEN_MOOD_PRESETS,
  MIXER_LAYERS,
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
