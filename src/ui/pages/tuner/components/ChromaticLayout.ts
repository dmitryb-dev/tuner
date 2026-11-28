import { CHROMATIC_NOTE_NAMES, TUNER_OCTAVES } from '../../../../domain/music';
import './ChromaticLayout.css';

type CreateTuner = (note: string) => HTMLElement;

export function createDesktopChromaticLayout(createTuner: CreateTuner): HTMLElement {
  return createChromaticLayout(createTuner, 'desktop');
}

export function createMobileChromaticLayout(createTuner: CreateTuner): HTMLElement {
  return createChromaticLayout(createTuner, 'mobile');
}

function createChromaticLayout(createTuner: CreateTuner, viewport: 'desktop' | 'mobile'): HTMLElement {
  const layout = document.createElement('section');
  layout.className = `tuner-layout chromatic-layout chromatic-layout--${viewport}`;
  layout.setAttribute('aria-label', 'Chromatic tuners, C2 through B5');
  if (viewport === 'mobile') layout.tabIndex = 0;

  for (const octave of TUNER_OCTAVES) {
    for (const note of CHROMATIC_NOTE_NAMES) {
      layout.append(createTuner(`${note}${octave}`));
    }
  }
  return layout;
}
