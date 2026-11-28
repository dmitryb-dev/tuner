import { A4_NOTE as DEFAULT_NOTE, tunerNote, type TunerNote } from '../../../domain/music';
import type { StrobeProfile } from '../../../domain/StrobeAnalyzer';
import './StrobeTuner.css';

const CYCLES_PER_ROW = 3;
const BYTES_PER_PIXEL = 4;
const BRIGHTNESS_GAMMA = 1.7;
const BRIGHTNESS_OFFSET = 0.2;
const ZERO_SIGNAL_BRIGHTNESS = BRIGHTNESS_OFFSET ** BRIGHTNESS_GAMMA;
const ZERO_SIGNAL_OPACITY = 0.04;
const MIN_STROBE_OPACITY = 0.015;
const PEAK_STROBE_OPACITY = 0.965;
const STROBE_OPACITY_SCALE = (PEAK_STROBE_OPACITY - ZERO_SIGNAL_OPACITY) / (1 - ZERO_SIGNAL_BRIGHTNESS);
const SCOPE_RADIUS = 4;
const SCOPE_RGB = [8, 13, 18] as const;
const PANEL_HIGHLIGHT_RGB = [19, 26, 34] as const;
const PANEL_BASE_COLOR = '#0d131a';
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
  clipPath: Path2D;
  rowPixels: ImageData;
};

type LabelLayout = {
  sideInset: number;
  noteTop: number;
  noteFont: string;
  octaveFont: string;
  frequencyTop: number;
  frequencyFont: string;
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

  private note: TunerNote = DEFAULT_NOTE;
  private guitarColor: RgbColor | undefined;
  private pixelRatio = 1;
  private plot: StrobePlot | undefined;
  private labelLayout: LabelLayout | undefined;
  private hasDrawnStrobe = false;

  connectedCallback(): void {
    this.updateAccessibleLabel();
    if (this.canvas.parentNode !== this) this.append(this.canvas);
    this.resizeObserver.observe(this.canvas);
  }

  disconnectedCallback(): void {
    this.resizeObserver.disconnect();
  }

  attributeChangedCallback(_name: string, _previous: string | null, value: string | null): void {
    this.note = tunerNote(value ?? DEFAULT_NOTE.name) ?? DEFAULT_NOTE;
    this.guitarColor = GUITAR_COLORS.get(this.note.name);
    this.updateAccessibleLabel();
    this.drawIdleDisplay();
  }

  get referenceHz(): number {
    return this.note.frequency;
  }

  clear(): void {
    if (this.hasDrawnStrobe) this.drawIdleDisplay();
  }

  // An absent profile draws the dim scope shown during silence.
  draw(profile: StrobeProfile | undefined, gain: number): void {
    const { context, rowContext, plot } = this;
    if (!context || !rowContext || !plot) return;

    const { left, top, width, height, clipPath, rowPixels } = plot;
    this.fillStrobeRow(profile, rowPixels, gain);

    // Stretch one pixel row vertically to fill the rounded scope.
    rowContext.putImageData(rowPixels, 0, 0);
    context.save();
    context.clip(clipPath);
    context.drawImage(this.rowCanvas, left, top, width, height);
    context.restore();
    this.hasDrawnStrobe = true;
  }

  private updateAccessibleLabel(): void {
    this.canvas.setAttribute('aria-label', `${this.note.name} strobe, ${this.referenceHz.toFixed(2)} hertz`);
  }

  private resizeCanvas(cssWidth: number, cssHeight: number): void {
    this.plot = undefined;
    const { canvas, context, rowCanvas, rowContext } = this;
    if (!context || !rowContext || cssWidth <= 0 || cssHeight <= 0) return;

    const pixelRatio = window.devicePixelRatio || 1;
    this.pixelRatio = pixelRatio;
    canvas.width = Math.max(1, Math.round(cssWidth * pixelRatio));
    canvas.height = Math.max(1, Math.round(cssHeight * pixelRatio));
    context.imageSmoothingEnabled = false;

    const style = getComputedStyle(this);
    const cssLengthInCanvasPixels = (property: string) =>
      Math.round(parseFloat(style.getPropertyValue(property)) * pixelRatio);

    const fontSize = parseFloat(style.fontSize) * pixelRatio;
    const configuredNoteTop = cssLengthInCanvasPixels('--note-top');
    const frequencyFontSize = cssLengthInCanvasPixels('--reference-size');
    // The guitar layout uses auto to center the note vertically.
    const noteTop = Number.isFinite(configuredNoteTop)
      ? configuredNoteTop
      : Math.max(0, (canvas.height - fontSize) / 2);
    this.labelLayout = {
      sideInset: cssLengthInCanvasPixels('--label-inset'),
      noteTop,
      noteFont: `${style.fontWeight} ${fontSize}px ${style.fontFamily}`,
      octaveFont: `400 ${fontSize * 0.6}px ${style.fontFamily}`,
      frequencyTop: noteTop + (fontSize - frequencyFontSize) / 2,
      frequencyFont: `${frequencyFontSize}px ui-monospace, monospace`,
    };

    const scopeTop = cssLengthInCanvasPixels('--scope-top');
    const scopeRight = cssLengthInCanvasPixels('--scope-right');
    const scopeBottom = cssLengthInCanvasPixels('--scope-bottom');
    const scopeLeft = cssLengthInCanvasPixels('--scope-left');
    const plotWidth = canvas.width - scopeLeft - scopeRight;
    const plotHeight = canvas.height - scopeTop - scopeBottom;

    if (plotWidth > 0 && plotHeight > 0) {
      const pixelsPerCycle = Math.ceil(plotWidth / CYCLES_PER_ROW);
      rowCanvas.width = pixelsPerCycle * CYCLES_PER_ROW;
      rowCanvas.height = 1;
      const clipPath = new Path2D();
      clipPath.roundRect(scopeLeft, scopeTop, plotWidth, plotHeight, SCOPE_RADIUS * pixelRatio);
      this.plot = {
        left: scopeLeft,
        top: scopeTop,
        width: plotWidth,
        height: plotHeight,
        clipPath,
        rowPixels: rowContext.createImageData(rowCanvas.width, 1),
      };
    }
    this.drawIdleDisplay();
  }

  private drawIdleDisplay(): void {
    const { context, canvas, pixelRatio, labelLayout, guitarColor, plot } = this;
    if (!context || !labelLayout) return;

    this.hasDrawnStrobe = false;
    const panelHighlight = guitarColor
      ? PANEL_HIGHLIGHT_RGB.map((channel, index) => Math.round(channel * 0.91 + guitarColor[index] * 0.09))
      : PANEL_HIGHLIGHT_RGB;
    const panelBackground = context.createLinearGradient(0, 0, 0, canvas.height);
    panelBackground.addColorStop(0, `rgb(${panelHighlight.join(', ')})`);
    panelBackground.addColorStop(1, PANEL_BASE_COLOR);
    context.fillStyle = panelBackground;
    context.fillRect(0, 0, canvas.width, canvas.height);

    if (plot) {
      context.fillStyle = `rgb(${SCOPE_RGB.join(', ')})`;
      context.fill(plot.clipPath);
    }

    const { sideInset } = labelLayout;
    if (guitarColor && canvas.width > sideInset * 2) {
      const accent = new Path2D();
      const accentHeight = 2 * pixelRatio;
      accent.roundRect(sideInset, 0, canvas.width - sideInset * 2, accentHeight, [0, 0, accentHeight, accentHeight]);
      context.fillStyle = `rgba(${guitarColor.join(', ')}, 0.8)`;
      context.fill(accent);
    }

    this.drawNoteLabels(context, labelLayout);
  }

  private drawNoteLabels(context: CanvasRenderingContext2D, layout: LabelLayout): void {
    const { canvas, pixelRatio, guitarColor } = this;
    const { sideInset, noteTop, noteFont, octaveFont, frequencyTop, frequencyFont } = layout;
    const { pitchName, octaveText } = this.note;
    const guitarAccent = guitarColor ? `rgb(${guitarColor.join(', ')})` : undefined;

    context.fillStyle = guitarAccent ?? '#a1b0bf';
    context.font = noteFont;
    context.textBaseline = 'top';
    context.textAlign = 'left';
    context.fillText(pitchName, sideInset, noteTop);
    const octaveLeft = sideInset + context.measureText(pitchName).width + 2 * pixelRatio;
    context.fillStyle = guitarAccent ?? '#718493';
    context.font = octaveFont;
    context.fillText(octaveText, octaveLeft, noteTop + pixelRatio);
    const frequencyRight = canvas.width - sideInset;
    const noteRight = octaveLeft + context.measureText(octaveText).width;
    const frequencyWidth = frequencyRight - noteRight - 4 * pixelRatio;
    if (frequencyWidth <= 0) return;

    context.fillStyle = '#8194a3';
    context.font = frequencyFont;
    context.textAlign = 'right';
    const preciseHz = this.referenceHz.toFixed(2);
    const roundedHz = this.referenceHz.toFixed(0);
    const labelOptions = [`${preciseHz} Hz`, `${roundedHz} Hz`, preciseHz, roundedHz];
    const frequencyLabel = labelOptions.find((text) => context.measureText(text).width <= frequencyWidth) ?? roundedHz;
    context.fillText(frequencyLabel, frequencyRight, frequencyTop, frequencyWidth);
  }

  private fillStrobeRow(profile: StrobeProfile | undefined, rowPixels: ImageData, gain: number): void {
    const { data } = rowPixels;
    const pixelsPerCycle = rowPixels.width / CYCLES_PER_ROW;
    const phaseBinsPerPixel = (profile?.length ?? 0) / pixelsPerCycle;
    const [backgroundRed, backgroundGreen, backgroundBlue] = SCOPE_RGB;
    const [strobeRed, strobeGreen, strobeBlue] = this.guitarColor ?? CHROMATIC_RGB;

    // Reverse phase so sharp notes drift right and flat notes drift left.
    for (let x = 0, pixel = 0; x < pixelsPerCycle; x++, pixel += BYTES_PER_PIXEL) {
      let signalLevel = 0;
      if (profile) {
        const binPosition = x === 0 ? 0 : (pixelsPerCycle - x) * phaseBinsPerPixel;
        const bin = Math.floor(binPosition);
        const nextBin = bin + 1 === profile.length ? 0 : bin + 1;
        const fraction = binPosition - bin;
        const sample = profile[bin] + fraction * (profile[nextBin] - profile[bin]);
        signalLevel = sample * gain + BRIGHTNESS_OFFSET;
      }
      const brightness = Math.max(0, Math.min(1, signalLevel)) ** BRIGHTNESS_GAMMA;
      const opacity = Math.max(
        MIN_STROBE_OPACITY,
        ZERO_SIGNAL_OPACITY + (brightness - ZERO_SIGNAL_BRIGHTNESS) * STROBE_OPACITY_SCALE,
      );
      data[pixel] = backgroundRed + (strobeRed - backgroundRed) * opacity;
      data[pixel + 1] = backgroundGreen + (strobeGreen - backgroundGreen) * opacity;
      data[pixel + 2] = backgroundBlue + (strobeBlue - backgroundBlue) * opacity;
      data[pixel + 3] = 255;
    }

    const cycleBytes = pixelsPerCycle * BYTES_PER_PIXEL;
    for (let start = cycleBytes; start < data.length; start += cycleBytes) {
      data.copyWithin(start, 0, cycleBytes);
    }
  }
}
