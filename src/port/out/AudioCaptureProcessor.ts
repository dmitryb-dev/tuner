declare const AudioWorkletProcessor: new () => { readonly port: MessagePort };
declare function registerProcessor(
  name: string,
  processor: new () => { process(inputs: Float32Array[][]): boolean },
): void;

const SAMPLE_BLOCK_SIZE = 1024;

class AudioCaptureProcessor extends AudioWorkletProcessor {
  private readonly sampleBlock = new Float32Array(SAMPLE_BLOCK_SIZE);
  private bufferedSamples = 0;

  process(inputs: Float32Array[][]): boolean {
    const monoSamples = inputs[0]?.[0];
    if (!monoSamples) return true;

    let inputOffset = 0;
    while (inputOffset < monoSamples.length) {
      const remainingInput = monoSamples.length - inputOffset;
      const remainingSpace = this.sampleBlock.length - this.bufferedSamples;
      const samplesToCopy = Math.min(remainingInput, remainingSpace);
      const nextInputOffset = inputOffset + samplesToCopy;
      this.sampleBlock.set(monoSamples.subarray(inputOffset, nextInputOffset), this.bufferedSamples);
      inputOffset = nextInputOffset;
      this.bufferedSamples += samplesToCopy;

      if (this.bufferedSamples === this.sampleBlock.length) {
        this.port.postMessage(this.sampleBlock);
        this.bufferedSamples = 0;
      }
    }
    return true;
  }
}

registerProcessor('audio-capture', AudioCaptureProcessor);

export {};
