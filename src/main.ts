import { TUNER_FREQUENCIES } from './domain/music';
import { StrobeController } from './port/in/StrobeController';
import { AudioInput } from './port/out/AudioInput';
import { registerServiceWorker } from './port/out/registerServiceWorker';
import captureProcessorUrl from './port/out/AudioCaptureProcessor.ts?worker&url';
import { StrobeTuner } from './ui/common/components/StrobeTuner';
import { TunerPage } from './ui/pages/tuner';

customElements.define('strobe-tuner', StrobeTuner);
customElements.define('tuner-page', class extends TunerPage {
  constructor() {
    const audioInput = new AudioInput(captureProcessorUrl);
    const controller = new StrobeController(audioInput, TUNER_FREQUENCIES);
    super(controller);
  }
});

if (import.meta.env.PROD) registerServiceWorker();
