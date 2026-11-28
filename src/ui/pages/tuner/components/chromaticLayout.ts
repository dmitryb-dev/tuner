import { CHROMATIC_NOTE_NAMES, CHROMATIC_TUNER_NOTES, TUNER_OCTAVES, type TunerNote } from '../../../../domain/music';
import './chromaticLayout.css';

export function createChromaticLayout(
  createTuner: (note: TunerNote) => HTMLElement,
  isMobile: boolean,
): HTMLElement {
  const layout = document.createElement('section');
  layout.className = 'tuner-layout chromatic-layout';
  if (isMobile) {
    layout.classList.add('chromatic-layout--mobile');
    layout.tabIndex = 0;
  }
  const firstNote = CHROMATIC_TUNER_NOTES[0].name;
  const lastNote = CHROMATIC_TUNER_NOTES[CHROMATIC_TUNER_NOTES.length - 1].name;
  layout.setAttribute('aria-label', `Chromatic tuners, ${firstNote} through ${lastNote}`);
  layout.style.setProperty('--chromatic-pitches', String(CHROMATIC_NOTE_NAMES.length));
  layout.style.setProperty('--chromatic-octaves', String(TUNER_OCTAVES.length));

  for (const note of CHROMATIC_TUNER_NOTES) {
    layout.append(createTuner(note));
  }
  return layout;
}
