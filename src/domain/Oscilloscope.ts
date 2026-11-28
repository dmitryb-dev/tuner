const LOWEST_REFERENCE_HZ = 20;
const HISTORY_CYCLES = 2;
const INTERPOLATION_SAMPLES = 1;

type WindowTiming = {
  samplesPerCycle: number;
  cyclesPerSample: number;
  outputLength: number;
  samplesPerPoint: number;
};

export class Oscilloscope {
  private readonly history: Float32Array;
  private readonly windowTimings = new Map<number, WindowTiming>();
  private nextWriteIndex = 0;
  private samplesWritten = 0;

  constructor(private readonly sampleRate: number) {
    if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
      throw new RangeError('Sample rate must be finite and greater than zero.');
    }

    const historySamples = Math.ceil(sampleRate * HISTORY_CYCLES / LOWEST_REFERENCE_HZ);
    this.history = new Float32Array(historySamples + INTERPOLATION_SAMPLES);
  }

  get capacity(): number {
    return this.history.length;
  }

  push(block: Float32Array): void {
    const history = this.history;
    let writeIndex = this.nextWriteIndex;

    for (let index = 0; index < block.length; index++) {
      history[writeIndex] = block[index];
      writeIndex++;
      if (writeIndex === history.length) writeIndex = 0;
    }

    this.nextWriteIndex = writeIndex;
    this.samplesWritten += block.length;
  }

  read(outputWindow: number[] | Float32Array, referenceHz: number): void {
    if (outputWindow.length === 0) return;
    if (!Number.isFinite(referenceHz) || referenceHz < LOWEST_REFERENCE_HZ) {
      outputWindow.fill(0);
      return;
    }

    const timing = this.getWindowTiming(referenceHz, outputWindow.length);
    const cycleStartSample = this.latestCompleteCycleStart(referenceHz, timing);
    const history = this.history;
    const oldestRetainedSample = Math.max(0, this.samplesWritten - history.length);
    if (cycleStartSample < oldestRetainedSample) {
      outputWindow.fill(0);
      return;
    }

    const samplesSinceCycleStart = this.samplesWritten - cycleStartSample;
    const startInRing = this.nextWriteIndex - samplesSinceCycleStart;
    const windowOrigin = startInRing < 0 ? startInRing + history.length : startInRing;
    for (let point = 0; point < outputWindow.length; point++) {
      const position = windowOrigin + point * timing.samplesPerPoint;
      const wrappedPosition = position >= history.length ? position - history.length : position;
      const leftIndex = Math.floor(wrappedPosition);
      const rightIndex = leftIndex + 1 === history.length ? 0 : leftIndex + 1;
      const fraction = wrappedPosition - leftIndex;
      const leftSample = history[leftIndex];
      outputWindow[point] = leftSample + fraction * (history[rightIndex] - leftSample);
    }
  }

  private latestCompleteCycleStart(referenceHz: number, timing: WindowTiming): number {
    const latestSample = this.samplesWritten - 1;
    let completedCycles = Math.floor(latestSample * timing.cyclesPerSample);

    // Refine the estimate at boundaries using the unrounded sample and cycle clocks.
    const sampleClock = latestSample * referenceHz;
    const estimatedBoundary = completedCycles * this.sampleRate;
    const nextBoundary = (completedCycles + 1) * this.sampleRate;
    if (sampleClock < estimatedBoundary) completedCycles--;
    else if (sampleClock >= nextBoundary) completedCycles++;

    return (completedCycles - 1) * timing.samplesPerCycle;
  }

  private getWindowTiming(referenceHz: number, outputLength: number): WindowTiming {
    const cached = this.windowTimings.get(referenceHz);
    if (cached?.outputLength === outputLength) return cached;

    const samplesPerCycle = this.sampleRate / referenceHz;
    const timing = {
      samplesPerCycle,
      cyclesPerSample: referenceHz / this.sampleRate,
      outputLength,
      samplesPerPoint: samplesPerCycle / outputLength,
    };
    this.windowTimings.set(referenceHz, timing);
    return timing;
  }
}
