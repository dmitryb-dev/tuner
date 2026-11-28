import assert from 'node:assert/strict';
import { test } from 'node:test';
import { StrobeAnalyzer } from '../../src/domain/StrobeAnalyzer.ts';

test('publishes a phase profile and the RMS of the same complete batch', () => {
  const analyzer = new StrobeAnalyzer(48_000, [100, 200]);
  const firstNote = analyzer.profileFor(100);
  const secondNote = analyzer.profileFor(200);
  assert.ok(firstNote && secondNote);
  assert.equal(firstNote.length, 96);
  assert.equal(secondNote.length, 96);

  analyzer.push(new Float32Array(1_024).fill(0.25));
  assert.equal(analyzer.inputRms, 0);
  assert.ok(Array.from(firstNote).every((value) => value === 0));

  analyzer.push(new Float32Array(1_024).fill(0.5));
  assert.equal(analyzer.inputRms, Math.sqrt((0.25 ** 2 + 0.5 ** 2) / 2));
  assert.ok(Array.from(firstNote).every((value) => value > 0));
  assert.notDeepEqual(firstNote, secondNote);
});

test('smooths consecutive profiles with the original 85 ms time constant', () => {
  const sampleRate = 48_000;
  const batchSize = 2_048;
  const analyzer = new StrobeAnalyzer(sampleRate, [100]);
  const profile = analyzer.profileFor(100);
  assert.ok(profile);

  analyzer.push(new Float32Array(batchSize).fill(0.25));
  const blend = 1 - Math.exp(-batchSize / (sampleRate * 0.085));
  const initial = Math.fround(0.25 * blend);
  assert.ok(Array.from(profile).every((value) => value === initial));

  analyzer.push(new Float32Array(batchSize));
  assert.equal(analyzer.inputRms, 0);
  const faded = Math.fround(initial + blend * (0 - initial));
  assert.ok(Array.from(profile).every((value) => value === faded));
});

test('produces the same result when input arrives in uneven blocks', () => {
  const settings = [96_000, [82.4, 440]] as const;
  const whole = new StrobeAnalyzer(...settings);
  const split = new StrobeAnalyzer(...settings);
  const samples = Float32Array.from({ length: 8_192 }, (_, index) => Math.sin(index * 0.01));

  whole.push(samples);
  for (let start = 0; start < samples.length; start += 701) {
    split.push(samples.subarray(start, start + 701));
  }

  assert.equal(split.inputRms, whole.inputRms);
  assert.deepEqual(split.profileFor(82.4), whole.profileFor(82.4));
  assert.deepEqual(split.profileFor(440), whole.profileFor(440));
});

test('applies the silence threshold and automatic gain to the latest RMS', () => {
  const analyzer = new StrobeAnalyzer(48_000, [440]);
  assert.equal(analyzer.displayGain, 0);

  analyzer.push(new Float32Array(2_048).fill(0.00025));
  assert.equal(analyzer.displayGain, 0);

  analyzer.push(new Float32Array(2_048).fill(0.00035));
  assert.equal(analyzer.displayGain, 1_000);

  analyzer.push(new Float32Array(2_048).fill(0.5));
  assert.equal(analyzer.displayGain, 0.8);
});

function fundamentalPhase(profile: ArrayLike<number>): number {
  let sine = 0;
  let cosine = 0;
  for (let bin = 0; bin < profile.length; bin++) {
    const angle = 2 * Math.PI * bin / profile.length;
    sine += profile[bin] * Math.sin(angle);
    cosine += profile[bin] * Math.cos(angle);
  }
  return Math.atan2(cosine, sine);
}

test('holds an in-tune phase still and tracks drift on either side of the reference', () => {
  const sampleRate = 48_000;
  const referenceHz = 440;
  const warmup = 2_048 * 20;
  const measurement = 2_048 * 6;

  for (const offsetHz of [-0.5, 0, 0.5]) {
    const analyzer = new StrobeAnalyzer(sampleRate, [referenceHz]);
    const profile = analyzer.profileFor(referenceHz);
    assert.ok(profile);
    const tone = Float32Array.from(
      { length: warmup + measurement },
      (_, index) => Math.sin(2 * Math.PI * (referenceHz + offsetHz) * index / sampleRate),
    );

    analyzer.push(tone.subarray(0, warmup));
    const initialPhase = fundamentalPhase(profile);
    analyzer.push(tone.subarray(warmup));
    const phaseChange = fundamentalPhase(profile) - initialPhase;
    const wrappedChange = Math.atan2(Math.sin(phaseChange), Math.cos(phaseChange));
    const expected = 2 * Math.PI * offsetHz * measurement / sampleRate;
    assert.ok(Math.abs(wrappedChange - expected) < 0.04, `${offsetHz} Hz offset drifted by ${wrappedChange} radians`);
  }
});
