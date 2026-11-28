export const A4_FREQUENCY = 440;

const NOTE_PITCHES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const;
const ACCIDENTALS: Record<string, number> = { '': 0, '#': 1, '♯': 1, b: -1, '♭': -1 };

export function noteFrequency(note: string): number | null {
  const match = /^([A-G])([#♯b♭]?)(-?\d+)$/.exec(note.trim());
  if (!match) return null;

  const [, letter, accidental, octave] = match;
  const pitch = NOTE_PITCHES[letter as keyof typeof NOTE_PITCHES];
  const semitonesFromA4 = (Number(octave) - 4) * 12 + pitch - 9 + ACCIDENTALS[accidental];
  const frequency = A4_FREQUENCY * 2 ** (semitonesFromA4 / 12);
  return Number.isFinite(frequency) && frequency > 0 ? frequency : null;
}
