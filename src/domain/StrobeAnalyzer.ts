const PHASE_BINS = 96;
const TARGET_SNAPSHOTS_PER_SECOND = 30;
// Preserve the original tuner's snapshot cadence by rounding up to this block size.
const SNAPSHOT_ALIGNMENT_SAMPLES = 2_048;
const SMOOTHING_SECONDS = 0.085;
const MIN_INPUT_RMS = 0.0003;
const AUTO_GAIN_LEVEL_SCALE = 2.5;
const MIN_GAIN_REFERENCE_LEVEL = 0.001;

export type StrobeProfile = ArrayLike<number>;

// Fold the input into one cycle of each reference pitch. An in-tune tone lands in
// the same phase bins each cycle. A detuned tone drifts across them.
export class StrobeAnalyzer {
  private readonly samplesPerSnapshot: number;
  private readonly snapshotWeight: number;
  private readonly referencePhases: Float64Array;
  private readonly phaseStepsPerSample: Float64Array;
  // Each reference pitch has a contiguous slice of PHASE_BINS entries.
  private readonly binSums: Float32Array;
  private readonly binCounts: Uint32Array;
  private readonly smoothedBins: Float32Array;
  private readonly profilesByFrequency = new Map<number, StrobeProfile>();
  private samplesInSnapshot = 0;
  private sumOfSquares = 0;
  private snapshotRms = 0;

  constructor(sampleRate: number, referenceFrequencies: readonly number[]) {
    if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
      throw new RangeError('Sample rate must be finite and greater than zero.');
    }

    const targetSamples = sampleRate / TARGET_SNAPSHOTS_PER_SECOND;
    this.samplesPerSnapshot = Math.ceil(targetSamples / SNAPSHOT_ALIGNMENT_SAMPLES) * SNAPSHOT_ALIGNMENT_SAMPLES;
    this.snapshotWeight = 1 - Math.exp(-this.samplesPerSnapshot / (sampleRate * SMOOTHING_SECONDS));

    const binCount = referenceFrequencies.length * PHASE_BINS;
    this.referencePhases = new Float64Array(referenceFrequencies.length);
    this.phaseStepsPerSample = Float64Array.from(referenceFrequencies, (frequency) => (frequency / sampleRate) % 1);
    this.binSums = new Float32Array(binCount);
    this.binCounts = new Uint32Array(binCount);
    this.smoothedBins = new Float32Array(binCount);

    for (const [referenceIndex, frequency] of referenceFrequencies.entries()) {
      const firstBin = referenceIndex * PHASE_BINS;
      const profile = this.smoothedBins.subarray(firstBin, firstBin + PHASE_BINS);
      this.profilesByFrequency.set(frequency, profile);
    }
  }

  get inputRms(): number {
    return this.snapshotRms;
  }

  get displayGain(): number {
    const rms = this.snapshotRms;
    const referenceLevel = Math.max(rms * AUTO_GAIN_LEVEL_SCALE, MIN_GAIN_REFERENCE_LEVEL);
    return rms > MIN_INPUT_RMS ? 1 / referenceLevel : 0;
  }

  // This view is reused and updated in place when the next snapshot is ready.
  profileFor(referenceHz: number): StrobeProfile | undefined {
    return this.profilesByFrequency.get(referenceHz);
  }

  push(samples: Float32Array): void {
    const { referencePhases, phaseStepsPerSample, binSums, binCounts, samplesPerSnapshot } = this;
    let samplesInSnapshot = this.samplesInSnapshot;
    let sumOfSquares = this.sumOfSquares;

    for (const sample of samples) {
      sumOfSquares += sample * sample;

      for (let referenceIndex = 0; referenceIndex < referencePhases.length; referenceIndex++) {
        const phase = referencePhases[referenceIndex];
        const bin = referenceIndex * PHASE_BINS + Math.floor(phase * PHASE_BINS);
        binSums[bin] += sample;
        binCounts[bin]++;

        const nextPhase = phase + phaseStepsPerSample[referenceIndex];
        referencePhases[referenceIndex] = nextPhase >= 1 ? nextPhase - 1 : nextPhase;
      }

      samplesInSnapshot++;
      if (samplesInSnapshot === samplesPerSnapshot) {
        this.publishSnapshot(sumOfSquares);
        samplesInSnapshot = 0;
        sumOfSquares = 0;
      }
    }

    this.samplesInSnapshot = samplesInSnapshot;
    this.sumOfSquares = sumOfSquares;
  }

  private publishSnapshot(sumOfSquares: number): void {
    const { binSums, binCounts, smoothedBins, snapshotWeight } = this;
    for (let bin = 0; bin < smoothedBins.length; bin++) {
      const mean = binCounts[bin] === 0 ? 0 : binSums[bin] / binCounts[bin];
      smoothedBins[bin] += snapshotWeight * (mean - smoothedBins[bin]);
    }

    this.snapshotRms = Math.sqrt(sumOfSquares / this.samplesPerSnapshot);
    binSums.fill(0);
    binCounts.fill(0);
  }
}
