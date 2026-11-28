export const A4_FREQUENCY = 440;

export const CHROMATIC_NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const;
export const TUNER_OCTAVES = [2, 3, 4, 5] as const;
export const STANDARD_GUITAR_NOTES = ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] as const;

const A4_OCTAVE = 4;
const SEMITONES_PER_OCTAVE = 12;
const NOTE_SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const;
const ACCIDENTAL_SEMITONES: Record<string, number> = { '': 0, '#': 1, '♯': 1, b: -1, '♭': -1 };

export function noteFrequency(noteName: string): number | null {
  const match = /^([A-G])([#♯b♭]?)(-?\d+)$/.exec(noteName.trim());
  if (!match) return null;

  const [, letter, accidental, octave] = match;
  const semitonesFromC = NOTE_SEMITONES[letter as keyof typeof NOTE_SEMITONES]
    + ACCIDENTAL_SEMITONES[accidental];
  const octaveOffset = (Number(octave) - A4_OCTAVE) * SEMITONES_PER_OCTAVE;
  const semitonesFromA4 = octaveOffset + semitonesFromC - NOTE_SEMITONES.A;
  const frequency = A4_FREQUENCY * 2 ** (semitonesFromA4 / SEMITONES_PER_OCTAVE);
  return Number.isFinite(frequency) && frequency > 0 ? frequency : null;
}

export const TUNER_FREQUENCIES = TUNER_OCTAVES.flatMap((octave) =>
  CHROMATIC_NOTE_NAMES.map((name) => noteFrequency(`${name}${octave}`)),
).filter((frequency) => frequency !== null);
