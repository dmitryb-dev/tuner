import { StrobeAnalyzer, type StrobeProfile } from '../../domain/StrobeAnalyzer.ts';
import type { AudioInput } from '../out/AudioInput.ts';

export type CaptureChange = 'running' | 'stopped' | 'disconnected';

export class StrobeController {
  private analyzer: StrobeAnalyzer | undefined;
  private readonly captureListeners = new Set<(change: CaptureChange) => void>();

  private readonly audioInput: AudioInput;
  private readonly referenceFrequencies: readonly number[];

  constructor(audioInput: AudioInput, referenceFrequencies: readonly number[]) {
    this.audioInput = audioInput;
    this.referenceFrequencies = referenceFrequencies;
  }

  get running(): boolean {
    return this.audioInput.running;
  }

  get displayGain(): number {
    return this.analyzer?.displayGain ?? 0;
  }

  profileFor(referenceHz: number): StrobeProfile | undefined {
    return this.analyzer?.profileFor(referenceHz);
  }

  async start(): Promise<void> {
    if (this.running) return;

    const startedNewCapture = await this.audioInput.start(
      this.analyzeSamples,
      this.microphoneDisconnected,
    );
    if (startedNewCapture && this.running) this.publishCaptureChange('running');
  }

  stop(): Promise<void> {
    const closingAudio = this.audioInput.stop();
    this.analyzer = undefined;
    this.publishCaptureChange('stopped');
    return closingAudio;
  }

  toggleCapture(): Promise<void> {
    return this.running ? this.stop() : this.start();
  }

  observeCapture(listener: (change: CaptureChange) => void): () => void {
    this.captureListeners.add(listener);
    return () => { this.captureListeners.delete(listener); };
  }

  private readonly analyzeSamples = (samples: Float32Array, sampleRate: number): void => {
    this.analyzer ??= new StrobeAnalyzer(sampleRate, this.referenceFrequencies);
    this.analyzer.push(samples);
  };

  private readonly microphoneDisconnected = (): void => {
    this.analyzer = undefined;
    this.publishCaptureChange('disconnected');
  };

  private publishCaptureChange(change: CaptureChange): void {
    for (const listener of this.captureListeners) listener(change);
  }
}
