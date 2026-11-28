import { Oscilloscope } from '../../domain/Oscilloscope';
import { AudioInput } from '../out/AudioInput';

export class OscilloscopeController {
  private readonly audioInput = new AudioInput();
  private oscilloscope: Oscilloscope | undefined;

  get running(): boolean {
    return this.audioInput.running;
  }

  start(): Promise<void> {
    return this.audioInput.start((samples, sampleRate) => {
      this.oscilloscope ??= new Oscilloscope(sampleRate);
      this.oscilloscope.push(samples);
    });
  }

  stop(): Promise<void> {
    this.oscilloscope = undefined;
    return this.audioInput.stop();
  }

  read(outputWindow: number[] | Float32Array, referenceHz: number): void {
    if (this.oscilloscope) this.oscilloscope.read(outputWindow, referenceHz);
    else outputWindow.fill(0);
  }
}
