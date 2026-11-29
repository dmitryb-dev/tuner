import type { TunerNote } from '../../../domain/music';
import type { StrobeController } from '../../../port/in/StrobeController';
import type { StrobeTuner } from '../../common/components/StrobeTuner';
import { createChromaticLayout } from './components/chromaticLayout';
import { createGuitarNotesLayout } from './components/guitarNotesLayout';
import { MicrophoneControls } from './components/MicrophoneControls';
import './index.css';

const REDRAW_INTERVAL_MS = 1000 / 30;

export class TunerPage extends HTMLElement {
  private readonly microphoneControls: MicrophoneControls;
  private readonly mobileViewport = window.matchMedia('(max-width: 700px)');
  private readonly guitarCheckbox = document.createElement('input');
  private readonly toolbar = document.createElement('div');
  private readonly layoutContainer = document.createElement('div');
  private readonly tunersByNote = new Map<string, StrobeTuner>();
  private readonly visibleTuners = new Set<StrobeTuner>();
  private readonly visibilityObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const tuner = entry.target as StrobeTuner;
      if (entry.isIntersecting) this.visibleTuners.add(tuner);
      else this.visibleTuners.delete(tuner);
    }
  });

  private redrawTimer: number | undefined;

  constructor(private readonly controller: StrobeController) {
    super();
    this.microphoneControls = new MicrophoneControls(controller);
    this.guitarCheckbox.type = 'checkbox';
    this.guitarCheckbox.addEventListener('change', this.renderSelectedLayout);

    const tuningHint = document.createElement('p');
    tuningHint.className = 'tuning-hint';
    const stillHint = document.createElement('span');
    stillHint.textContent = 'Still = in tune';
    tuningHint.append(stillHint, document.createElement('br'), '← Flat · Sharp →');

    const logo = document.createElement('img');
    logo.src = `${import.meta.env.BASE_URL}logo.svg`;
    logo.alt = '';
    logo.width = 34;
    logo.height = 34;

    const tuningGuide = document.createElement('div');
    tuningGuide.className = 'tuning-guide';
    tuningGuide.append(logo, tuningHint);

    const modeLabel = document.createElement('label');
    modeLabel.className = 'guitar-mode';
    modeLabel.append(this.guitarCheckbox, 'Guitar');

    this.toolbar.className = 'tuner-toolbar';
    this.toolbar.append(this.microphoneControls.element, tuningGuide, modeLabel);
    this.layoutContainer.className = 'tuner-layout-slot';
  }

  connectedCallback(): void {
    if (this.toolbar.parentNode !== this) this.append(this.toolbar, this.layoutContainer);
    this.microphoneControls.connect();
    this.mobileViewport.addEventListener('change', this.resetLayoutForViewport);
    window.addEventListener('pagehide', this.stopCapture);
    this.resetLayoutForViewport();

    this.redrawTimer = window.setInterval(this.drawVisibleTuners, REDRAW_INTERVAL_MS);
  }

  disconnectedCallback(): void {
    window.clearInterval(this.redrawTimer);
    this.redrawTimer = undefined;
    this.microphoneControls.disconnect();
    this.mobileViewport.removeEventListener('change', this.resetLayoutForViewport);
    window.removeEventListener('pagehide', this.stopCapture);
    this.stopObservingTuners();
    this.stopCapture();
  }

  private readonly drawVisibleTuners = (): void => {
    if (this.visibleTuners.size === 0) return;
    if (!this.controller.running) {
      for (const tuner of this.visibleTuners) tuner.clear();
      return;
    }

    const displayGain = this.controller.displayGain;
    for (const tuner of this.visibleTuners) {
      const profile = displayGain > 0 ? this.controller.profileFor(tuner.referenceHz) : undefined;
      tuner.draw(profile, displayGain);
    }
  };

  private readonly resetLayoutForViewport = (): void => {
    this.guitarCheckbox.checked = this.mobileViewport.matches;
    this.renderSelectedLayout();
  };

  private readonly stopCapture = (): void => {
    void this.controller.stop().catch(console.error);
  };

  private readonly renderSelectedLayout = (): void => {
    this.stopObservingTuners();

    const layout = this.guitarCheckbox.checked
      ? createGuitarNotesLayout(this.getOrCreateTuner)
      : createChromaticLayout(this.getOrCreateTuner, this.mobileViewport.matches);

    this.layoutContainer.replaceChildren(layout);
    for (const tuner of layout.querySelectorAll<StrobeTuner>('strobe-tuner')) {
      this.visibilityObserver.observe(tuner);
    }
  };

  private stopObservingTuners(): void {
    this.visibilityObserver.disconnect();
    this.visibilityObserver.takeRecords();
    this.visibleTuners.clear();
  }

  private readonly getOrCreateTuner = (note: TunerNote): StrobeTuner => {
    let tuner = this.tunersByNote.get(note.name);
    if (!tuner) {
      tuner = document.createElement('strobe-tuner') as StrobeTuner;
      tuner.setAttribute('note', note.name);
      this.tunersByNote.set(note.name, tuner);
    }
    return tuner;
  };
}
