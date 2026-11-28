import { A4_FREQUENCY, noteFrequency } from '../domain/music';
import type { OscilloscopeController } from '../port/in/OscilloscopeController';
import './StrobeTuner.css';

const PADDING = 12;
const PLOT_TOP = 35;
const FRAME_INTERVAL = 1000 / 30;

export class StrobeTuner extends HTMLElement {
  static readonly observedAttributes = ['note'];

  private readonly canvas = document.createElement('canvas');
  private readonly context = this.canvas.getContext('2d', { alpha: false });
  private readonly resizeObserver = new ResizeObserver(([entry]) => {
    this.resize(entry.contentRect.width, entry.contentRect.height);
  });

  private source: OscilloscopeController | null = null;
  private samples = new Float32Array(0);
  private note = 'A4';
  private frequency = A4_FREQUENCY;
  private width = 0;
  private height = 0;
  private timer: number | undefined;

  connectedCallback(): void {
    this.canvas.setAttribute('aria-label', `${this.note} waveform`);
    if (this.canvas.parentNode !== this) this.append(this.canvas);
    this.resizeObserver.observe(this.canvas);
    this.timer = window.setInterval(() => {
      if (this.source) this.draw();
    }, FRAME_INTERVAL);
  }

  disconnectedCallback(): void {
    window.clearInterval(this.timer);
    this.resizeObserver.disconnect();
  }

  attributeChangedCallback(_name: string, _previous: string | null, value: string | null): void {
    const note = value?.trim() || 'A4';
    const frequency = noteFrequency(note);
    this.note = frequency === null ? 'A4' : note;
    this.frequency = frequency ?? A4_FREQUENCY;
    this.canvas.setAttribute('aria-label', `${this.note} waveform`);
    this.draw();
  }

  setController(source: OscilloscopeController | null): void {
    this.source = source;
    this.draw();
  }

  private resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) {
      this.width = 0;
      this.height = 0;
      return;
    }

    const ratio = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(width * ratio));
    this.canvas.height = Math.max(1, Math.round(height * ratio));
    this.context?.setTransform(this.canvas.width / width, 0, 0, this.canvas.height / height, 0, 0);
    this.width = width;
    this.height = height;

    const points = Math.max(2, Math.floor(width - 2 * PADDING));
    if (this.samples.length !== points) this.samples = new Float32Array(points);
    this.draw();
  }

  private draw(): void {
    const { context, width, height, samples, source } = this;
    if (!context || !width || !height) return;

    if (source) source.read(samples, this.frequency);
    else samples.fill(0);

    context.fillStyle = '#0b0e12';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#e5eaf0';
    context.font = '16px system-ui, sans-serif';
    context.textBaseline = 'top';
    context.fillText(this.note, PADDING, PADDING);

    const plotWidth = Math.max(0, width - 2 * PADDING);
    const amplitude = Math.max(0, height - PLOT_TOP - PADDING) / 2;
    const center = PLOT_TOP + amplitude;
    const step = plotWidth / (samples.length - 1);
    context.beginPath();
    context.moveTo(PADDING, center - samples[0] * amplitude);
    for (let index = 1; index < samples.length; index++) {
      context.lineTo(PADDING + index * step, center - samples[index] * amplitude);
    }
    context.strokeStyle = '#a2f0d1';
    context.lineWidth = 1.5;
    context.stroke();
  }
}
