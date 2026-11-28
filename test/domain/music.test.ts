import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noteFrequency } from '../../src/domain/music.ts';

test('uses A4 = 440 Hz with each octave doubling the frequency', () => {
  assert.equal(noteFrequency('A3'), 220);
  assert.equal(noteFrequency('A4'), 440);
  assert.equal(noteFrequency('A5'), 880);
});

test('accepts sharp and flat spellings for the same pitch', () => {
  assert.equal(noteFrequency('C#4'), noteFrequency('D♭4'));
  assert.equal(noteFrequency('C♯4'), noteFrequency('Db4'));
  assert.equal(noteFrequency('B#3'), noteFrequency('C4'));
  assert.equal(noteFrequency('A#'), null);
});
