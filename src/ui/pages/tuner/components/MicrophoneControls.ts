import type { OscilloscopeController } from '../../../../port/in/OscilloscopeController';
import './MicrophoneControls.css';

export class MicrophoneControls {
  readonly element = document.createElement('div');
  private readonly button = document.createElement('button');
  private readonly status = document.createElement('span');

  constructor(private readonly controller: OscilloscopeController) {
    this.element.className = 'microphone-controls';
    this.button.type = 'button';
    this.button.id = 'microphone';
    this.status.id = 'audio-status';
    this.status.setAttribute('role', 'status');
    this.updateButton();
    this.element.append(this.button, this.status);

    this.button.addEventListener('click', () => { void this.toggleCapture(); });
  }

  stop(): void {
    void this.controller.stop().catch(console.error);
    this.updateButton();
  }

  private async toggleCapture(): Promise<void> {
    this.button.disabled = true;
    this.status.textContent = '';
    try {
      if (this.controller.running) await this.controller.stop();
      else await this.controller.start();
    } catch (error) {
      this.status.textContent = error instanceof Error ? error.message : 'Microphone capture failed.';
    } finally {
      this.updateButton();
      this.button.disabled = false;
    }
  }

  private updateButton(): void {
    const { running } = this.controller;
    const label = running ? 'Stop microphone' : 'Start microphone';
    this.button.classList.toggle('running', running);
    this.button.setAttribute('aria-label', label);
    this.button.title = label;
  }
}
