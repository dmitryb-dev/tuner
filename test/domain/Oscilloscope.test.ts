import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Oscilloscope } from '../../src/domain/Oscilloscope.ts';

function ramp(start: number, length: number): Float32Array {
  return Float32Array.from({ length }, (_, index) => start + index);
}

test('keeps two 20 Hz cycles and an interpolation sample', () => {
  assert.equal(new Oscilloscope(44_100).capacity, 4_411);
  assert.equal(new Oscilloscope(48_000).capacity, 4_801);
  assert.equal(new Oscilloscope(48_001).capacity, 4_802);
});

test('fills the output with silence until the first cycle is complete', () => {
  const scope = new Oscilloscope(100);
  const output = Array<number>(5).fill(-1);

  scope.push(ramp(1, 5));
  scope.read(output, 20);
  assert.deepEqual(output, [0, 0, 0, 0, 0]);

  scope.push(Float32Array.of(6));
  scope.read(output, 20);
  assert.deepEqual(output, [1, 2, 3, 4, 5]);
});

test('reads the last complete cycle across a ring wrap', () => {
  const scope = new Oscilloscope(100);
  const output = new Float32Array(4);

  scope.push(ramp(0, 8));
  scope.push(ramp(8, 7));
  scope.read(output, 25);
  assert.deepEqual(Array.from(output), [8, 9, 10, 11]);

  scope.push(ramp(15, 2));
  const smallerWindow = Array<number>(2);
  scope.read(smallerWindow, 25);
  assert.deepEqual(smallerWindow, [12, 14]);
});

test('interpolates when the first point needs the oldest sample in the buffer', () => {
  const scope = new Oscilloscope(50);
  const output = new Float32Array(5);

  scope.push(ramp(0, 8));
  scope.read(output, 20);

  assert.deepEqual(Array.from(output), [2.5, 3, 3.5, 4, 4.5]);
});

test('selects the new window when the latest sample lands exactly on a cycle boundary', () => {
  const scope = new Oscilloscope(100);
  const output = Array<number>(1);

  scope.push(ramp(0, 101));
  scope.read(output, 29);

  assert.ok(Math.abs(output[0] - 2_800 / 29) < 1e-9);
});

test('averages matching phases of complete cycles across a ring wrap', () => {
  const scope = new Oscilloscope(1_000);
  const output = new Float32Array(4);

  scope.push(ramp(0, 10));
  scope.readAveraged(output, 100);
  assert.deepEqual(Array.from(output), [0, 0, 0, 0]);

  scope.push(ramp(10, 1));
  scope.readAveraged(output, 100);
  assert.deepEqual(Array.from(output), [0, 2.5, 5, 7.5]);

  scope.push(ramp(11, 125));
  scope.readAveraged(output, 100);
  assert.deepEqual(Array.from(output), [105, 107.5, 110, 112.5]);
});

test('preserves the reference tone and suppresses a tone that drifts through a full phase turn', () => {
  const sampleRate = 48_000;
  const scope = new Oscilloscope(sampleRate);
  const output = new Float32Array(120);

  scope.push(Float32Array.from({ length: 12_001 }, (_, sample) => {
    const time = sample / sampleRate;
    return Math.sin(2 * Math.PI * 400 * time) + 0.75 * Math.sin(2 * Math.PI * 425 * time);
  }));
  scope.readAveraged(output, 400);

  for (let point = 0; point < output.length; point++) {
    const expected = Math.sin(2 * Math.PI * point / output.length);
    assert.ok(Math.abs(output[point] - expected) < 1e-6);
  }
});

test('preserves the phase drift of a slightly sharp tone', () => {
  const sampleRate = 48_000;
  const scope = new Oscilloscope(sampleRate);
  const output = new Float32Array(120);
  const sharpTone = (start: number, length: number) => Float32Array.from(
    { length },
    (_, sample) => Math.sin(2 * Math.PI * 401 * (start + sample) / sampleRate),
  );

  scope.push(sharpTone(0, 6_001));
  scope.readAveraged(output, 400);
  const firstPhase = output[0];

  scope.push(sharpTone(6_001, 24_000));
  scope.readAveraged(output, 400);

  assert.ok(firstPhase > 0.5);
  assert.ok(Math.abs(output[0] + firstPhase) < 1e-6);
});

test('measures RMS from the latest raw samples across a ring wrap', () => {
  const scope = new Oscilloscope(100);
  assert.equal(scope.readRms(), 0);

  scope.push(Float32Array.of(-3, 3));
  assert.equal(scope.readRms(), 3);

  scope.push(new Float32Array(8).fill(9));
  scope.push(Float32Array.of(-1, 1, -3, 3));
  assert.equal(scope.readRms(), Math.sqrt(5));
});
