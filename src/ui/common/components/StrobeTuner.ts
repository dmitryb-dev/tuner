import { A4_FREQUENCY, noteFrequency } from '../../../domain/music';
import type { OscilloscopeController } from '../../../port/in/OscilloscopeController';
import './StrobeTuner.css';

const DEFAULT_NOTE = 'A4';
const CYCLES_PER_ROW = 3;
const SCOPE_RADIUS = 4;
const SCOPE_RGB = [8, 13, 18] as const;
const CELL_TOP_RGB = [19, 26, 34] as const;
const CHROMATIC_RGB = [120, 156, 170] as const;

type RgbColor = readonly [red: number, green: number, blue: number];

const GUITAR_COLORS = new Map<string, RgbColor>([
  ['E2', [237, 183, 106]],
  ['A2', [232, 142, 116]],
  ['D3', [165, 207, 124]],
  ['G3', [109, 207, 196]],
  ['B3', [168, 154, 231]],
  ['E4', [222, 145, 185]],
]);

type StrobePlot = {
  left: number;
  top: number;
  width: number;
  height: number;
  outline: Path2D;
  row: ImageData;
};

type NoteLabel = {
  inset: number;
  top: number;
  noteFont: string;
  octaveFont: string;
  referenceTop: number;
  referenceFont: string;
};

export class StrobeTuner extends HTMLElement {
  static readonly observedAttributes = ['note'];

  private readonly canvas = document.createElement('canvas');
  private readonly context = this.canvas.getContext('2d', { alpha: false });
  private readonly rowCanvas = document.createElement('canvas');
  private readonly rowContext = this.rowCanvas.getContext('2d', { alpha: false });
  private readonly resizeObserver = new ResizeObserver(([{ contentRect }]) => {
    this.resizeCanvas(contentRect.width, contentRect.height);
  });

  private controller: OscilloscopeController | null = null;
  private noteName = DEFAULT_NOTE;
  private referenceHz = A4_FREQUENCY;
  private guitarColor: RgbColor | undefined;
  private pixelRatio = 1;
  private plot: StrobePlot | undefined;
  private label: NoteLabel | undefined;
  private hasRenderedSignal = false;

  connectedCallback(): void {
    this.updateCanvasLabel();
    if (this.canvas.parentNode !== this) this.append(this.canvas);
    this.resizeObserver.observe(this.canvas);
  }

  disconnectedCallback(): void {
    this.resizeObserver.disconnect();
  }

  attributeChangedCallback(_name: string, _previous: string | null, value: string | null): void {
    const noteName = value?.trim() || DEFAULT_NOTE;
    const frequency = noteFrequency(noteName);
    this.noteName = frequency === null ? DEFAULT_NOTE : noteName;
    this.referenceHz = frequency ?? A4_FREQUENCY;
    this.guitarColor = GUITAR_COLORS.get(this.noteName);
    this.updateCanvasLabel();
    this.resetDisplay();
  }

  setController(controller: OscilloscopeController | null): void {
    this.controller = controller;
    this.resetDisplay();
  }

  private updateCanvasLabel(): void {
    this.canvas.setAttribute('aria-label', `${this.noteName} strobe, ${this.referenceHz.toFixed(2)} hertz`);
  }

  private resizeCanvas(width: number, height: number): void {
    this.plot = undefined;
    const { context, rowContext } = this;
    if (!context || !rowContext || width <= 0 || height <= 0) return;

    this.pixelRatio = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.round(width * this.pixelRatio));
    this.canvas.height = Math.max(1, Math.round(height * this.pixelRatio));
    context.imageSmoothingEnabled = false;

    const style = getComputedStyle(this);
    const pixels = (property: string) => Math.round(parseFloat(style.getPropertyValue(property)) * this.pixelRatio);
    const scopeTop = pixels('--scope-top');
    const scopeRight = pixels('--scope-right');
    const scopeBottom = pixels('--scope-bottom');
    const scopeLeft = pixels('--scope-left');
    const plotWidth = this.canvas.width - scopeLeft - scopeRight;
    const plotHeight = this.canvas.height - scopeTop - scopeBottom;

    const fontSize = parseFloat(style.fontSize) * this.pixelRatio;
    const noteTop = pixels('--note-top');
    const referenceSize = pixels('--reference-size');
    const labelTop = Number.isFinite(noteTop) ? noteTop : Math.max(0, (this.canvas.height - fontSize) / 2);
    this.label = {
      inset: pixels('--label-inset'),
      top: labelTop,
      noteFont: `${style.fontWeight} ${fontSize}px ${style.fontFamily}`,
      octaveFont: `400 ${fontSize * 0.55}px ${style.fontFamily}`,
      referenceTop: labelTop + (fontSize - referenceSize) / 2,
      referenceFont: `${referenceSize}px ui-monospace, monospace`,
    };

    if (plotWidth > 0 && plotHeight > 0) {
      const pixelsPerCycle = Math.ceil(plotWidth / CYCLES_PER_ROW);
      this.rowCanvas.width = pixelsPerCycle * CYCLES_PER_ROW;
      this.rowCanvas.height = 1;
      const outline = new Path2D();
      outline.roundRect(scopeLeft, scopeTop, plotWidth, plotHeight, SCOPE_RADIUS * this.pixelRatio);
      this.plot = {
        left: scopeLeft,
        top: scopeTop,
        width: plotWidth,
        height: plotHeight,
        outline,
        row: rowContext.createImageData(this.rowCanvas.width, 1),
      };
    }
    this.resetDisplay();
  }

  private resetDisplay(): void {
    const { context, canvas, pixelRatio, label } = this;
    if (!context || !label) return;

    const { inset, top, noteFont, octaveFont } = label;
    this.hasRenderedSignal = false;
    const { guitarColor, plot } = this;
    const cellTop = guitarColor
      ? CELL_TOP_RGB.map((channel, index) => Math.round(channel * 0.91 + guitarColor[index] * 0.09))
      : CELL_TOP_RGB;
    const cellBackground = context.createLinearGradient(0, 0, 0, canvas.height);
    cellBackground.addColorStop(0, `rgb(${cellTop.join(', ')})`);
    cellBackground.addColorStop(1, '#0d131a');
    context.fillStyle = cellBackground;
    context.fillRect(0, 0, canvas.width, canvas.height);

    if (plot) {
      context.fillStyle = `rgb(${SCOPE_RGB.join(', ')})`;
      context.fill(plot.outline);
    }

    if (guitarColor && canvas.width > inset * 2) {
      const accent = new Path2D();
      accent.roundRect(inset, 0, canvas.width - inset * 2, 2 * pixelRatio, [0, 0, 2 * pixelRatio, 2 * pixelRatio]);
      context.fillStyle = `rgba(${guitarColor.join(', ')}, 0.8)`;
      context.fill(accent);
    }

    const octaveStart = this.noteName.search(/-?\d/);
    const pitch = this.noteName.slice(0, octaveStart);
    const octave = this.noteName.slice(octaveStart);
    const guitarAccent = guitarColor ? `rgb(${guitarColor.join(', ')})` : undefined;

    context.fillStyle = guitarAccent ?? '#a1b0bf';
    context.font = noteFont;
    context.textBaseline = 'top';
    context.textAlign = 'left';
    context.fillText(pitch, inset, top);
    const octaveLeft = inset + context.measureText(pitch).width + 2 * pixelRatio;
    context.fillStyle = guitarAccent ?? '#586c7c';
    context.font = octaveFont;
    context.fillText(octave, octaveLeft, top + pixelRatio);
    const referenceRight = canvas.width - inset;
    const noteRight = octaveLeft + context.measureText(octave).width;
    const referenceWidth = referenceRight - noteRight - 4 * pixelRatio;
    if (referenceWidth <= 0) return;

    context.fillStyle = '#8194a3';
    context.font = label.referenceFont;
    context.textAlign = 'right';
    const preciseHz = this.referenceHz.toFixed(2);
    const roundedHz = this.referenceHz.toFixed(0);
    const formats = [`${preciseHz} Hz`, `${roundedHz} Hz`, preciseHz, roundedHz];
    const reference = formats.find((text) => context.measureText(text).width <= referenceWidth) ?? roundedHz;
    context.fillText(reference, referenceRight, label.referenceTop, referenceWidth);
  }

  draw(gain: number): void {
    const { context, rowContext, plot, controller } = this;
    if (!context || !rowContext || !plot) return;
    if (!controller?.running) {
      if (this.hasRenderedSignal) this.resetDisplay();
      return;
    }

    const { left, top, width, height, outline, row } = plot;
    const profile = gain > 0 ? controller.profileFor(this.referenceHz) : undefined;
    this.fillStrobeRow(profile, row, gain);

    rowContext.putImageData(row, 0, 0);
    context.save();
    context.clip(outline);
    context.drawImage(this.rowCanvas, left, top, width, height);
    context.restore();
    this.hasRenderedSignal = true;
  }

  private fillStrobeRow(profile: Readonly<Float32Array> | undefined, row: ImageData, gain: number): void {
    const { data } = row;
    const pixelsPerCycle = row.width / CYCLES_PER_ROW;
    const phaseBinsPerPixel = (profile?.length ?? 0) / pixelsPerCycle;
    const [backgroundRed, backgroundGreen, backgroundBlue] = SCOPE_RGB;
    const [strobeRed, strobeGreen, strobeBlue] = this.guitarColor ?? CHROMATIC_RGB;

    // Reverse phase so sharp notes drift right and flat notes drift left.
    for (let x = 0, pixel = 0; x < pixelsPerCycle; x++, pixel += 4) {
      let level = 0;
      if (profile) {
        const phase = x === 0 ? 0 : (pixelsPerCycle - x) * phaseBinsPerPixel;
        const bin = Math.floor(phase);
        const nextBin = bin + 1 === profile.length ? 0 : bin + 1;
        const fraction = phase - bin;
        const sample = profile[bin] + fraction * (profile[nextBin] - profile[bin]);
        level = sample * gain + 0.2;
      }
      const brightness = Math.max(0, Math.min(1, level)) ** 1.7;
      const opacity = 0.025 + brightness * 0.94;
      data[pixel] = backgroundRed + (strobeRed - backgroundRed) * opacity;
      data[pixel + 1] = backgroundGreen + (strobeGreen - backgroundGreen) * opacity;
      data[pixel + 2] = backgroundBlue + (strobeBlue - backgroundBlue) * opacity;
      data[pixel + 3] = 255;
    }

    const cycleBytes = pixelsPerCycle * 4;
    for (let start = cycleBytes; start < data.length; start += cycleBytes) {
      data.copyWithin(start, 0, cycleBytes);
    }
  }
}
