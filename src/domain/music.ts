export const A4_FREQUENCY = 440;

export const CHROMATIC_NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const;
export const TUNER_OCTAVES = [2, 3, 4, 5] as const;

const A4_OCTAVE = 4;
const SEMITONES_PER_OCTAVE = 12;
const NOTE_SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const;
const ACCIDENTAL_SEMITONES: Record<string, number> = { '': 0, '#': 1, '♯': 1, b: -1, '♭': -1 };

export type TunerNote = {
  readonly name: string;
  readonly pitchName: string;
  readonly octaveText: string;
  readonly frequency: number;
};

function createTunerNote(pitchName: string, octaveText: string, frequency: number): TunerNote {
  return { name: `${pitchName}${octaveText}`, pitchName, octaveText, frequency };
}

export const A4_NOTE = createTunerNote('A', String(A4_OCTAVE), A4_FREQUENCY);

function equalTemperedFrequency(semitonesFromC: number, octave: number): number {
  const octaveOffset = (octave - A4_OCTAVE) * SEMITONES_PER_OCTAVE;
  const semitonesFromA4 = octaveOffset + semitonesFromC - NOTE_SEMITONES.A;
  return A4_FREQUENCY * 2 ** (semitonesFromA4 / SEMITONES_PER_OCTAVE);
}

export const CHROMATIC_TUNER_NOTES: readonly TunerNote[] = TUNER_OCTAVES.flatMap((octave) =>
  CHROMATIC_NOTE_NAMES.map((pitchName, semitonesFromC) =>
    createTunerNote(pitchName, String(octave), equalTemperedFrequency(semitonesFromC, octave)),
  ),
);

const chromaticNotesByName = new Map(CHROMATIC_TUNER_NOTES.map((note) => [note.name, note]));

export function tunerNote(name: string): TunerNote | null {
  const noteName = name.trim();
  const catalogNote = chromaticNotesByName.get(noteName);
  if (catalogNote) return catalogNote;

  const match = /^([A-G])([#♯b♭]?)(-?\d+)$/.exec(noteName);
  if (!match) return null;

  const [, letter, accidental, octaveText] = match;
  const semitonesFromC = NOTE_SEMITONES[letter as keyof typeof NOTE_SEMITONES]
    + ACCIDENTAL_SEMITONES[accidental];
  const frequency = equalTemperedFrequency(semitonesFromC, Number(octaveText));
  if (!Number.isFinite(frequency) || frequency <= 0) return null;

  return createTunerNote(letter + accidental, octaveText, frequency);
}

export function noteFrequency(noteName: string): number | null {
  return tunerNote(noteName)?.frequency ?? null;
}

const STANDARD_GUITAR_STRING_NAMES = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'];

export const STANDARD_GUITAR_NOTES: readonly TunerNote[] = STANDARD_GUITAR_STRING_NAMES.map((name) => {
  const note = tunerNote(name);
  if (!note) throw new Error(`Invalid standard guitar note: ${name}`);
  return note;
});

export const TUNER_FREQUENCIES: readonly number[] = [...new Set(
  [...CHROMATIC_TUNER_NOTES, ...STANDARD_GUITAR_NOTES].map((note) => note.frequency),
)];
