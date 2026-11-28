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

  read(output: number[] | Float32Array, frequency: number): void {
    if (this.oscilloscope) this.oscilloscope.read(output, frequency);
    else output.fill(0);
  }
}
