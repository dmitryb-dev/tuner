import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CHROMATIC_TUNER_NOTES, noteFrequency, STANDARD_GUITAR_NOTES, TUNER_FREQUENCIES, tunerNote,
} from '../../src/domain/music.ts';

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

test('keeps the pitch and octave spelling available for separate labels', () => {
  const note = tunerNote(' D♭-01 ');
  assert.ok(note);
  assert.equal(note.name, 'D♭-01');
  assert.equal(note.pitchName, 'D♭');
  assert.equal(note.octaveText, '-01');
  assert.equal(note.frequency, noteFrequency('C♯-1'));
});

test('uses the same catalog for tuner labels and analysis frequencies', () => {
  assert.equal(CHROMATIC_TUNER_NOTES.length, 48);
  assert.deepEqual(TUNER_FREQUENCIES, CHROMATIC_TUNER_NOTES.map((note) => note.frequency));
  for (const note of CHROMATIC_TUNER_NOTES) {
    assert.equal(noteFrequency(note.name), note.frequency);
  }
  assert.deepEqual(STANDARD_GUITAR_NOTES.map((note) => note.name), ['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
  assert.ok(STANDARD_GUITAR_NOTES.every((note) => CHROMATIC_TUNER_NOTES.includes(note)));
});
