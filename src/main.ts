import { OscilloscopeController } from './port/in/OscilloscopeController';
import { StrobeTuner } from './ui/StrobeTuner';

customElements.define('strobe-tuner', StrobeTuner);

const controller = new OscilloscopeController();
const tuner = document.querySelector<StrobeTuner>('strobe-tuner')!;
const microphoneButton = document.querySelector<HTMLButtonElement>('#microphone')!;
const captureStatus = document.querySelector<HTMLElement>('#audio-status')!;
const startMicrophoneLabel = microphoneButton.textContent;

tuner.setController(controller);

microphoneButton.addEventListener('click', async () => {
  microphoneButton.disabled = true;
  captureStatus.textContent = '';
  try {
    if (controller.running) await controller.stop();
    else await controller.start();
  } catch (error) {
    captureStatus.textContent = error instanceof Error ? error.message : 'Microphone capture failed.';
  } finally {
    microphoneButton.textContent = controller.running ? 'Stop microphone' : startMicrophoneLabel;
    microphoneButton.disabled = false;
  }
});

window.addEventListener('pagehide', () => {
  microphoneButton.textContent = startMicrophoneLabel;
  void controller.stop().catch(console.error);
});
