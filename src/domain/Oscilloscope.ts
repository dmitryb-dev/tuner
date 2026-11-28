const LOWEST_REFERENCE_HZ = 20;
const HISTORY_CYCLES = 2;
const INTERPOLATION_SAMPLES = 1;
const AVERAGING_SECONDS = 0.04;

type WindowTiming = {
  samplesPerCycle: number;
  cyclesPerSample: number;
  outputLength: number;
  samplesPerPoint: number;
  averagingCycles: number;
};

export class Oscilloscope {
  private readonly history: Float32Array;
  private readonly rmsWindowSamples: number;
  private readonly windowTimings = new Map<number, WindowTiming>();
  private nextWriteIndex = 0;
  private samplesWritten = 0;

  constructor(private readonly sampleRate: number) {
    if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
      throw new RangeError('Sample rate must be finite and greater than zero.');
    }

    const historySamples = Math.ceil(sampleRate * HISTORY_CYCLES / LOWEST_REFERENCE_HZ);
    this.history = new Float32Array(historySamples + INTERPOLATION_SAMPLES);
    this.rmsWindowSamples = Math.max(1, Math.round(sampleRate * AVERAGING_SECONDS));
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

  readRms(): number {
    const { history } = this;
    const sampleCount = Math.min(this.samplesWritten, this.rmsWindowSamples);
    if (sampleCount === 0) return 0;

    let index = this.nextWriteIndex - sampleCount;
    if (index < 0) index += history.length;

    let sumOfSquares = 0;
    for (let sampleIndex = 0; sampleIndex < sampleCount; sampleIndex++) {
      const sample = history[index];
      sumOfSquares += sample * sample;
      index++;
      if (index === history.length) index = 0;
    }
    return Math.sqrt(sumOfSquares / sampleCount);
  }

  read(outputWindow: number[] | Float32Array, referenceHz: number): void {
    this.readWindow(outputWindow, referenceHz, false);
  }

  readAveraged(outputWindow: number[] | Float32Array, referenceHz: number): void {
    this.readWindow(outputWindow, referenceHz, true);
  }

  private readWindow(outputWindow: number[] | Float32Array, referenceHz: number, average: boolean): void {
    if (outputWindow.length === 0) return;
    if (!Number.isFinite(referenceHz) || referenceHz < LOWEST_REFERENCE_HZ) {
      outputWindow.fill(0);
      return;
    }

    const timing = this.getWindowTiming(referenceHz, outputWindow.length);
    const latestCycle = this.latestCompleteCycleIndex(referenceHz, timing);
    const requestedCycles = average ? timing.averagingCycles : 1;
    const cycleCount = Math.min(requestedCycles, latestCycle + 1);
    const firstCycleStart = (latestCycle - cycleCount + 1) * timing.samplesPerCycle;
    const history = this.history;
    const oldestRetainedSample = Math.max(0, this.samplesWritten - history.length);
    if (cycleCount <= 0 || firstCycleStart < oldestRetainedSample) {
      outputWindow.fill(0);
      return;
    }

    const samplesSinceStart = this.samplesWritten - firstCycleStart;
    const startInRing = this.nextWriteIndex - samplesSinceStart;
    const windowOrigin = startInRing < 0 ? startInRing + history.length : startInRing;
    const averageScale = 1 / cycleCount;
    for (let point = 0; point < outputWindow.length; point++) {
      const firstPosition = windowOrigin + point * timing.samplesPerPoint;
      let sum = 0;
      for (let cycle = 0; cycle < cycleCount; cycle++) {
        const position = firstPosition + cycle * timing.samplesPerCycle;
        const wrappedPosition = position >= history.length ? position - history.length : position;
        const leftIndex = Math.floor(wrappedPosition);
        const rightIndex = leftIndex + 1 === history.length ? 0 : leftIndex + 1;
        const fraction = wrappedPosition - leftIndex;
        const leftSample = history[leftIndex];
        sum += leftSample + fraction * (history[rightIndex] - leftSample);
      }
      outputWindow[point] = sum * averageScale;
    }
  }

  private latestCompleteCycleIndex(referenceHz: number, timing: WindowTiming): number {
    const latestSample = this.samplesWritten - 1;
    let completedCycles = Math.floor(latestSample * timing.cyclesPerSample);

    // Refine the estimate at boundaries using the unrounded sample and cycle clocks.
    const sampleClock = latestSample * referenceHz;
    const estimatedBoundary = completedCycles * this.sampleRate;
    const nextBoundary = (completedCycles + 1) * this.sampleRate;
    if (sampleClock < estimatedBoundary) completedCycles--;
    else if (sampleClock >= nextBoundary) completedCycles++;

    return completedCycles - 1;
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
      averagingCycles: Math.max(1, Math.round(AVERAGING_SECONDS * Math.min(referenceHz, this.sampleRate))),
    };
    this.windowTimings.set(referenceHz, timing);
    return timing;
  }
}
