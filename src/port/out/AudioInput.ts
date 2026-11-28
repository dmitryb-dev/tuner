import processorUrl from './AudioCaptureProcessor.ts?worker&url';

type SampleHandler = (samples: Float32Array, sampleRate: number) => void;

type CaptureSession = {
  context: AudioContext;
  stream?: MediaStream;
  source?: MediaStreamAudioSourceNode;
  processor?: AudioWorkletNode;
};

export class AudioInput {
  private session: CaptureSession | undefined;
  private starting: Promise<void> | undefined;

  get running(): boolean {
    return this.session?.processor !== undefined;
  }

  async start(onSamples: SampleHandler): Promise<void> {
    if (this.starting) return this.starting;
    if (this.session) return;

    const session = { context: new AudioContext({ latencyHint: 'interactive' }) };
    this.session = session;
    const starting = this.connect(session, onSamples).catch(async (error: unknown) => {
      if (this.session === session) await this.stop();
      throw error;
    }).finally(() => {
      if (this.starting === starting) this.starting = undefined;
    });
    this.starting = starting;
    return starting;
  }

  async stop(): Promise<void> {
    const session = this.session;
    this.session = undefined;
    this.starting = undefined;
    if (!session) return;

    if (session.processor) {
      session.processor.port.onmessage = null;
      session.processor.port.close();
      session.processor.disconnect();
    }
    session.source?.disconnect();
    if (session.stream) {
      for (const track of session.stream.getTracks()) track.stop();
    }
    if (session.context.state !== 'closed') await session.context.close();
  }

  private async connect(session: CaptureSession, onSamples: SampleHandler): Promise<void> {
    const { context } = session;
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices?.getUserMedia || !context.audioWorklet) {
      throw new Error('Microphone capture requires a supported browser on HTTPS or localhost.');
    }

    const capture = mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    }).then((stream) => {
      if (this.session !== session) {
        for (const track of stream.getTracks()) track.stop();
        throw new DOMException('Audio capture was canceled.', 'AbortError');
      }
      session.stream = stream;
      return stream;
    });

    const [stream] = await Promise.all([
      capture,
      context.audioWorklet.addModule(processorUrl),
      context.resume(),
    ]);
    if (this.session !== session) {
      throw new DOMException('Audio capture was canceled.', 'AbortError');
    }

    session.source = context.createMediaStreamSource(stream);
    session.processor = new AudioWorkletNode(context, 'audio-capture', {
      channelCount: 1,
      channelCountMode: 'explicit',
      outputChannelCount: [1],
    });
    const sampleRate = context.sampleRate;
    session.processor.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      onSamples(data, sampleRate);
    };

    // The processor sends samples over its port and leaves its audio output silent.
    session.source.connect(session.processor);
    session.processor.connect(context.destination);
  }
}
