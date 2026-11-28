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
