declare const AudioWorkletProcessor: new () => { readonly port: MessagePort };
declare function registerProcessor(
  name: string,
  processor: new () => { process(inputs: Float32Array[][]): boolean },
): void;

class AudioCaptureProcessor extends AudioWorkletProcessor {
  private readonly block = new Float32Array(1024);
  private buffered = 0;

  process(inputs: Float32Array[][]): boolean {
    const channel = inputs[0]?.[0];
    if (!channel) return true;

    let offset = 0;
    while (offset < channel.length) {
      const length = Math.min(channel.length - offset, this.block.length - this.buffered);
      this.block.set(channel.subarray(offset, offset + length), this.buffered);
      offset += length;
      this.buffered += length;

      if (this.buffered === this.block.length) {
        this.port.postMessage(this.block);
        this.buffered = 0;
      }
    }
    return true;
  }
}

registerProcessor('audio-capture', AudioCaptureProcessor);

export {};
