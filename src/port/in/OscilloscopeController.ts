import { StrobeAnalyzer } from '../../domain/StrobeAnalyzer';
import { AudioInput } from '../out/AudioInput';

export class OscilloscopeController {
  private readonly audioInput = new AudioInput();
  private analyzer: StrobeAnalyzer | undefined;

  constructor(private readonly referenceFrequencies: readonly number[]) {}

  get running(): boolean {
    return this.audioInput.running;
  }

  get inputRms(): number {
    return this.analyzer?.inputRms ?? 0;
  }

  start(): Promise<void> {
    return this.audioInput.start((samples, sampleRate) => {
      this.analyzer ??= new StrobeAnalyzer(sampleRate, this.referenceFrequencies);
      this.analyzer.push(samples);
    });
  }

  stop(): Promise<void> {
    this.analyzer = undefined;
    return this.audioInput.stop();
  }

  profileFor(referenceHz: number): Readonly<Float32Array> | undefined {
    return this.analyzer?.profileFor(referenceHz);
  }
}
