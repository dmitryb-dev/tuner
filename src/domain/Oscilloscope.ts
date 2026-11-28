const MIN_FREQUENCY = 20;

interface WindowTiming {
  samplesPerCycle: number;
  cyclesPerSample: number;
  outputLength: number;
  step: number;
}

export class Oscilloscope {
  private readonly samples: Float32Array;
  private readonly windowTimings = new Map<number, WindowTiming>();
  private writeIndex = 0;
  private samplesWritten = 0;

  constructor(private readonly sampleRate: number) {
    // Two cycles at the lowest frequency, plus one interpolation sample.
    const capacity = Math.ceil(sampleRate / (MIN_FREQUENCY / 2)) + 1;
    if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
      throw new RangeError('Sample rate must yield a positive buffer capacity.');
    }

    this.samples = new Float32Array(capacity);
  }

  get capacity(): number {
    return this.samples.length;
  }

  push(samples: Float32Array): void {
    const capacity = this.capacity;
    for (const sample of samples) {
      this.samples[this.writeIndex] = sample;
      this.writeIndex = (this.writeIndex + 1) % capacity;
    }
    this.samplesWritten += samples.length;
  }

  // Fill one reference-aligned cycle, or silence when the history is too short.
  read(output: number[] | Float32Array, frequency: number): void {
    if (output.length === 0) return;
    if (!Number.isFinite(frequency) || frequency < MIN_FREQUENCY) {
      output.fill(0);
      return;
    }

    const timing = this.getWindowTiming(frequency, output.length);
    const latestSample = this.samplesWritten - 1;

    // Correct for rounding at exact reference cycle boundaries.
    let cycle = Math.floor(latestSample * timing.cyclesPerSample);
    const scaledSample = latestSample * frequency;
    if (scaledSample < cycle * this.sampleRate) {
      cycle--;
    } else if (scaledSample >= (cycle + 1) * this.sampleRate) {
      cycle++;
    }

    const samples = this.samples;
    const capacity = samples.length;
    const startSample = (cycle - 1) * timing.samplesPerCycle;
    if (startSample < Math.max(0, this.samplesWritten - capacity)) {
      output.fill(0);
      return;
    }

    // Map the window to the ring once. All output points use this origin.
    const start = this.writeIndex - (this.samplesWritten - startSample);
    const windowStart = start < 0 ? start + capacity : start;
    for (let index = 0; index < output.length; index++) {
      const position = windowStart + index * timing.step;
      const wrapped = position >= capacity ? position - capacity : position;
      const left = Math.floor(wrapped);
      const right = left + 1 === capacity ? 0 : left + 1;
      const sample = samples[left];
      output[index] = sample + (wrapped - left) * (samples[right] - sample);
    }
  }

  private getWindowTiming(frequency: number, outputLength: number): WindowTiming {
    const cached = this.windowTimings.get(frequency);
    if (cached?.outputLength === outputLength) return cached;

    const samplesPerCycle = this.sampleRate / frequency;
    const timing = {
      samplesPerCycle,
      cyclesPerSample: frequency / this.sampleRate,
      outputLength,
      step: samplesPerCycle / outputLength,
    };
    this.windowTimings.set(frequency, timing);
    return timing;
  }
}
