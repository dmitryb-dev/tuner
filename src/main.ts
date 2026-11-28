import { OscilloscopeController } from './port/in/OscilloscopeController';
import { StrobeTuner } from './ui/StrobeTuner';

customElements.define('strobe-tuner', StrobeTuner);

const controller = new OscilloscopeController();
const tuner = document.querySelector<StrobeTuner>('strobe-tuner')!;
const microphone = document.querySelector<HTMLButtonElement>('#microphone')!;
const status = document.querySelector<HTMLElement>('#audio-status')!;

tuner.setController(controller);

microphone.addEventListener('click', async () => {
  microphone.disabled = true;
  status.textContent = '';
  try {
    if (controller.running) await controller.stop();
    else await controller.start();
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : 'Microphone capture failed.';
  } finally {
    microphone.textContent = controller.running ? 'Stop microphone' : 'Start microphone';
    microphone.disabled = false;
  }
});

window.addEventListener('pagehide', () => {
  microphone.textContent = 'Start microphone';
  void controller.stop().catch(console.error);
});
