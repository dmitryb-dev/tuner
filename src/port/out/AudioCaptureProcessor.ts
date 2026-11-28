declare const AudioWorkletProcessor: new () => { readonly port: MessagePort };
declare function registerProcessor(
  name: string,
  processor: new () => { process(inputs: Float32Array[][]): boolean },
): void;

const SAMPLES_PER_MESSAGE = 1024;

class AudioCaptureProcessor extends AudioWorkletProcessor {
  private readonly messageBuffer = new Float32Array(SAMPLES_PER_MESSAGE);
  private samplesBuffered = 0;

  process(inputs: Float32Array[][]): boolean {
    const monoSamples = inputs[0]?.[0];
    if (!monoSamples) return true;

    let inputOffset = 0;
    while (inputOffset < monoSamples.length) {
      const remainingInput = monoSamples.length - inputOffset;
      const remainingSpace = this.messageBuffer.length - this.samplesBuffered;
      const samplesToCopy = Math.min(remainingInput, remainingSpace);
      const nextInputOffset = inputOffset + samplesToCopy;
      this.messageBuffer.set(monoSamples.subarray(inputOffset, nextInputOffset), this.samplesBuffered);
      inputOffset = nextInputOffset;
      this.samplesBuffered += samplesToCopy;

      if (this.samplesBuffered === this.messageBuffer.length) {
        // postMessage copies the samples, so the buffer can be reused.
        this.port.postMessage(this.messageBuffer);
        this.samplesBuffered = 0;
      }
    }
    return true;
  }
}

registerProcessor('audio-capture', AudioCaptureProcessor);

export {};
