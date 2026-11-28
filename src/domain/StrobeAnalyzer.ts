const PHASE_BINS = 96;
const SNAPSHOTS_PER_SECOND = 30;
const SNAPSHOT_BLOCK_SAMPLES = 2_048;
const SMOOTHING_SECONDS = 0.085;

export class StrobeAnalyzer {
  private readonly snapshotSamples: number;
  private readonly smoothingBlend: number;
  private readonly phases: Float64Array;
  private readonly phaseSteps: Float64Array;
  private readonly binSums: Float32Array;
  private readonly binCounts: Uint32Array;
  private readonly profiles: Float32Array;
  private readonly profilesByFrequency = new Map<number, Readonly<Float32Array>>();
  private pendingSamples = 0;
  private pendingEnergy = 0;
  private snapshotRms = 0;

  constructor(sampleRate: number, referenceFrequencies: readonly number[]) {
    if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
      throw new RangeError('Sample rate must be finite and greater than zero.');
    }

    const targetSamples = sampleRate / SNAPSHOTS_PER_SECOND;
    this.snapshotSamples = Math.ceil(targetSamples / SNAPSHOT_BLOCK_SAMPLES) * SNAPSHOT_BLOCK_SAMPLES;
    this.smoothingBlend = 1 - Math.exp(-this.snapshotSamples / (sampleRate * SMOOTHING_SECONDS));

    const binCount = referenceFrequencies.length * PHASE_BINS;
    this.phases = new Float64Array(referenceFrequencies.length);
    this.phaseSteps = Float64Array.from(referenceFrequencies, (frequency) => (frequency / sampleRate) % 1);
    this.binSums = new Float32Array(binCount);
    this.binCounts = new Uint32Array(binCount);
    this.profiles = new Float32Array(binCount);

    for (let note = 0; note < referenceFrequencies.length; note++) {
      const firstBin = note * PHASE_BINS;
      const profile = this.profiles.subarray(firstBin, firstBin + PHASE_BINS);
      this.profilesByFrequency.set(referenceFrequencies[note], profile);
    }
  }

  get inputRms(): number {
    return this.snapshotRms;
  }

  profileFor(referenceHz: number): Readonly<Float32Array> | undefined {
    return this.profilesByFrequency.get(referenceHz);
  }

  push(samples: Float32Array): void {
    const { phases, phaseSteps, binSums, binCounts, snapshotSamples } = this;
    let pendingSamples = this.pendingSamples;
    let pendingEnergy = this.pendingEnergy;

    for (const sample of samples) {
      pendingEnergy += sample * sample;

      for (let note = 0; note < phases.length; note++) {
        const phase = phases[note];
        const bin = note * PHASE_BINS + Math.floor(phase * PHASE_BINS);
        binSums[bin] += sample;
        binCounts[bin]++;

        const nextPhase = phase + phaseSteps[note];
        phases[note] = nextPhase >= 1 ? nextPhase - 1 : nextPhase;
      }

      pendingSamples++;
      if (pendingSamples === snapshotSamples) {
        this.publishSnapshot(pendingEnergy);
        pendingSamples = 0;
        pendingEnergy = 0;
      }
    }

    this.pendingSamples = pendingSamples;
    this.pendingEnergy = pendingEnergy;
  }

  private publishSnapshot(energy: number): void {
    const { binSums, binCounts, profiles, smoothingBlend } = this;
    for (let bin = 0; bin < profiles.length; bin++) {
      const mean = binCounts[bin] === 0 ? 0 : binSums[bin] / binCounts[bin];
      profiles[bin] += smoothingBlend * (mean - profiles[bin]);
    }

    this.snapshotRms = Math.sqrt(energy / this.snapshotSamples);
    binSums.fill(0);
    binCounts.fill(0);
  }
}
