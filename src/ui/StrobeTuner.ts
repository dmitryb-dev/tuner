import { A4_FREQUENCY, noteFrequency } from '../domain/music';
import type { OscilloscopeController } from '../port/in/OscilloscopeController';
import './StrobeTuner.css';

const DEFAULT_NOTE = 'A4';
const CANVAS_PADDING = 12;
const WAVEFORM_TOP = 35;
const FRAME_INTERVAL_MS = 1000 / 30;

export class StrobeTuner extends HTMLElement {
  static readonly observedAttributes = ['note'];

  private readonly canvas = document.createElement('canvas');
  private readonly context = this.canvas.getContext('2d', { alpha: false });
  private readonly resizeObserver = new ResizeObserver(([{ contentRect }]) => {
    this.resizeCanvas(contentRect.width, contentRect.height);
  });

  private controller: OscilloscopeController | null = null;
  private waveform = new Float32Array(0);
  private noteName = DEFAULT_NOTE;
  private referenceHz = A4_FREQUENCY;
  private canvasWidth = 0;
  private canvasHeight = 0;
  private frameTimer: number | undefined;

  connectedCallback(): void {
    this.canvas.setAttribute('aria-label', `${this.noteName} waveform`);
    if (this.canvas.parentNode !== this) this.append(this.canvas);
    this.resizeObserver.observe(this.canvas);

    this.frameTimer = window.setInterval(() => {
      if (this.controller) this.draw();
    }, FRAME_INTERVAL_MS);
  }

  disconnectedCallback(): void {
    window.clearInterval(this.frameTimer);
    this.frameTimer = undefined;
    this.resizeObserver.disconnect();
  }

  attributeChangedCallback(_name: string, _previous: string | null, value: string | null): void {
    const noteName = value?.trim() || DEFAULT_NOTE;
    const frequency = noteFrequency(noteName);
    this.noteName = frequency === null ? DEFAULT_NOTE : noteName;
    this.referenceHz = frequency ?? A4_FREQUENCY;
    this.canvas.setAttribute('aria-label', `${this.noteName} waveform`);
    this.draw();
  }

  setController(controller: OscilloscopeController | null): void {
    this.controller = controller;
    this.draw();
  }

  private resizeCanvas(width: number, height: number): void {
    this.canvasWidth = width;
    this.canvasHeight = height;
    if (width <= 0 || height <= 0) return;

    const pixelRatio = window.devicePixelRatio || 1;
    const pixelWidth = Math.max(1, Math.round(width * pixelRatio));
    const pixelHeight = Math.max(1, Math.round(height * pixelRatio));
    this.canvas.width = pixelWidth;
    this.canvas.height = pixelHeight;
    this.context?.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);

    const pointCount = Math.max(2, Math.floor(width - 2 * CANVAS_PADDING));
    if (this.waveform.length !== pointCount) this.waveform = new Float32Array(pointCount);
    this.draw();
  }

  private draw(): void {
    const { context, canvasWidth, canvasHeight, waveform, controller } = this;
    if (!context || canvasWidth <= 0 || canvasHeight <= 0) return;

    if (controller) controller.read(waveform, this.referenceHz);
    else waveform.fill(0);

    context.fillStyle = '#0b0e12';
    context.fillRect(0, 0, canvasWidth, canvasHeight);
    context.fillStyle = '#e5eaf0';
    context.font = '16px system-ui, sans-serif';
    context.textBaseline = 'top';
    context.fillText(this.noteName, CANVAS_PADDING, CANVAS_PADDING);
    this.drawWaveform(context);
  }

  private drawWaveform(context: CanvasRenderingContext2D): void {
    const { canvasWidth, canvasHeight, waveform } = this;
    const plotWidth = Math.max(0, canvasWidth - 2 * CANVAS_PADDING);
    const amplitudeScale = Math.max(0, canvasHeight - WAVEFORM_TOP - CANVAS_PADDING) / 2;
    const centerY = WAVEFORM_TOP + amplitudeScale;
    const pointSpacing = plotWidth / (waveform.length - 1);

    context.beginPath();
    context.moveTo(CANVAS_PADDING, centerY - waveform[0] * amplitudeScale);
    for (let point = 1; point < waveform.length; point++) {
      const x = CANVAS_PADDING + point * pointSpacing;
      const y = centerY - waveform[point] * amplitudeScale;
      context.lineTo(x, y);
    }
    context.strokeStyle = '#a2f0d1';
    context.lineWidth = 1.5;
    context.stroke();
  }
}
