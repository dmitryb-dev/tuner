import { STANDARD_GUITAR_NOTES } from '../../../../domain/music';
import './GuitarNotesLayout.css';

export function createGuitarNotesLayout(createTuner: (note: string) => HTMLElement): HTMLElement {
  const layout = document.createElement('section');
  layout.className = 'tuner-layout guitar-notes-layout';
  layout.setAttribute('aria-label', 'Standard guitar tuning');

  for (const note of STANDARD_GUITAR_NOTES) {
    layout.append(createTuner(note));
  }
  return layout;
}
