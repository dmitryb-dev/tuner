import type { CaptureChange, StrobeController } from '../../../../port/in/StrobeController';
import './MicrophoneControls.css';

export class MicrophoneControls {
  readonly element = document.createElement('div');
  private readonly button = document.createElement('button');
  private readonly status = document.createElement('span');
  private unsubscribeFromCapture: (() => void) | undefined;

  constructor(private readonly controller: StrobeController) {
    this.element.className = 'microphone-controls';
    this.button.type = 'button';
    this.button.id = 'microphone';
    this.status.id = 'audio-status';
    this.status.setAttribute('role', 'status');
    this.updateButton();
    this.element.append(this.button, this.status);

    this.button.addEventListener('click', () => { void this.toggleCapture(); });
  }

  connect(): void {
    this.unsubscribeFromCapture = this.controller.observeCapture(this.onCaptureChanged);
    this.updateButton();
  }

  disconnect(): void {
    this.unsubscribeFromCapture?.();
    this.unsubscribeFromCapture = undefined;
  }

  private async toggleCapture(): Promise<void> {
    this.button.disabled = true;
    this.status.textContent = '';
    try {
      await this.controller.toggleCapture();
    } catch (error) {
      this.status.textContent = error instanceof Error ? error.message : 'Microphone capture failed.';
    } finally {
      this.updateButton();
      this.button.disabled = false;
    }
  }

  private readonly onCaptureChanged = (change: CaptureChange): void => {
    this.updateButton();
    this.status.textContent = change === 'disconnected'
      ? 'Microphone disconnected. Press Start to reconnect.'
      : '';
  };

  private updateButton(): void {
    const { running } = this.controller;
    const label = running ? 'Stop microphone' : 'Start microphone';
    this.button.classList.toggle('running', running);
    this.button.setAttribute('aria-label', label);
    this.button.title = label;
  }
}
