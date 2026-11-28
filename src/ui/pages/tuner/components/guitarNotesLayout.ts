import { STANDARD_GUITAR_NOTES, type TunerNote } from '../../../../domain/music';
import './guitarNotesLayout.css';

export function createGuitarNotesLayout(createTuner: (note: TunerNote) => HTMLElement): HTMLElement {
  const layout = document.createElement('section');
  layout.className = 'tuner-layout guitar-notes-layout';
  layout.setAttribute('aria-label', 'Standard guitar tuning');
  layout.style.setProperty('--guitar-notes', String(STANDARD_GUITAR_NOTES.length));

  for (const note of STANDARD_GUITAR_NOTES) {
    layout.append(createTuner(note));
  }
  return layout;
}
