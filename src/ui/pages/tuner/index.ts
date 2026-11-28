import { TUNER_FREQUENCIES } from '../../../domain/music';
import { OscilloscopeController } from '../../../port/in/OscilloscopeController';
import type { StrobeTuner } from '../../common/components/StrobeTuner';
import { createDesktopChromaticLayout, createMobileChromaticLayout } from './components/ChromaticLayout';
import { createGuitarNotesLayout } from './components/GuitarNotesLayout';
import { MicrophoneControls } from './components/MicrophoneControls';
import './index.css';

const FRAME_INTERVAL_MS = 1000 / 30;
const MIN_INPUT_RMS = 0.0003;
const AUTO_GAIN_RMS_SCALE = 2.5;
const AUTO_GAIN_FLOOR = 0.001;

export class Tuner extends HTMLElement {
  private readonly controller = new OscilloscopeController(TUNER_FREQUENCIES);
  private readonly microphone = new MicrophoneControls(this.controller);
  private readonly mobileViewport = window.matchMedia('(max-width: 700px)');
  private readonly guitarOnly = document.createElement('input');
  private readonly toolbar = document.createElement('div');
  private readonly layoutSlot = document.createElement('div');
  private readonly tuners = new Map<string, StrobeTuner>();
  private readonly visibleTuners = new Set<StrobeTuner>();
  private readonly visibilityObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const tuner = entry.target as StrobeTuner;
      if (entry.isIntersecting) this.visibleTuners.add(tuner);
      else this.visibleTuners.delete(tuner);
    }
  });

  private frameTimer: number | undefined;

  constructor() {
    super();
    this.guitarOnly.type = 'checkbox';
    this.guitarOnly.addEventListener('change', this.showLayout);

    const hint = document.createElement('p');
    hint.className = 'tuning-hint';
    hint.append('Still = in tune', document.createElement('br'), '← Flat · Sharp →');

    const modeLabel = document.createElement('label');
    modeLabel.className = 'guitar-mode';
    modeLabel.append(this.guitarOnly, 'Guitar');

    this.toolbar.className = 'tuner-toolbar';
    this.toolbar.append(this.microphone.element, hint, modeLabel);
    this.layoutSlot.className = 'tuner-layout-slot';
  }

  connectedCallback(): void {
    if (this.toolbar.parentNode !== this) this.append(this.toolbar, this.layoutSlot);
    this.mobileViewport.addEventListener('change', this.useViewportDefault);
    window.addEventListener('pagehide', this.stopCapture);
    this.useViewportDefault();

    this.frameTimer = window.setInterval(() => {
      if (this.visibleTuners.size === 0) return;

      const inputRms = this.controller.inputRms;
      const gain = inputRms > MIN_INPUT_RMS
        ? 1 / Math.max(inputRms * AUTO_GAIN_RMS_SCALE, AUTO_GAIN_FLOOR)
        : 0;
      for (const tuner of this.visibleTuners) tuner.draw(gain);
    }, FRAME_INTERVAL_MS);
  }

  disconnectedCallback(): void {
    window.clearInterval(this.frameTimer);
    this.frameTimer = undefined;
    this.mobileViewport.removeEventListener('change', this.useViewportDefault);
    window.removeEventListener('pagehide', this.stopCapture);
    this.stopObservingTuners();
    this.stopCapture();
  }

  private readonly useViewportDefault = (): void => {
    this.guitarOnly.checked = this.mobileViewport.matches;
    this.showLayout();
  };

  private readonly stopCapture = (): void => {
    this.microphone.stop();
  };

  private readonly showLayout = (): void => {
    this.stopObservingTuners();

    const createChromaticLayout = this.mobileViewport.matches
      ? createMobileChromaticLayout
      : createDesktopChromaticLayout;
    const createLayout = this.guitarOnly.checked ? createGuitarNotesLayout : createChromaticLayout;
    const layout = createLayout(this.tunerForNote);

    this.layoutSlot.replaceChildren(layout);
    for (const tuner of layout.querySelectorAll<StrobeTuner>('strobe-tuner')) {
      this.visibilityObserver.observe(tuner);
    }
  };

  private stopObservingTuners(): void {
    this.visibilityObserver.disconnect();
    this.visibilityObserver.takeRecords();
    this.visibleTuners.clear();
  }

  private readonly tunerForNote = (note: string): StrobeTuner => {
    let tuner = this.tuners.get(note);
    if (!tuner) {
      tuner = document.createElement('strobe-tuner') as StrobeTuner;
      tuner.setAttribute('note', note);
      tuner.setController(this.controller);
      this.tuners.set(note, tuner);
    }
    return tuner;
  };
}
