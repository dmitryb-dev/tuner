import captureProcessorUrl from './AudioCaptureProcessor.ts?worker&url';

type SampleHandler = (samples: Float32Array, sampleRate: number) => void;

type CaptureSession = {
  context: AudioContext;
  ready?: Promise<void>;
  stream?: MediaStream;
  microphoneSource?: MediaStreamAudioSourceNode;
  captureNode?: AudioWorkletNode;
};

export class AudioInput {
  private session: CaptureSession | undefined;

  get running(): boolean {
    return this.session?.captureNode !== undefined;
  }

  async start(onSamples: SampleHandler): Promise<void> {
    if (this.session) return this.session.ready;

    const session: CaptureSession = {
      context: new AudioContext({ latencyHint: 'interactive' }),
    };
    this.session = session;
    session.ready = this.connectCapture(session, onSamples).catch(async (error: unknown) => {
      if (this.session === session) await this.stop();
      throw error;
    });
    return session.ready;
  }

  async stop(): Promise<void> {
    const session = this.session;
    this.session = undefined;
    if (!session) return;

    const { captureNode, microphoneSource, stream, context } = session;
    if (captureNode) {
      captureNode.port.onmessage = null;
      captureNode.port.close();
      captureNode.disconnect();
    }
    microphoneSource?.disconnect();
    for (const track of stream?.getTracks() ?? []) track.stop();
    if (context.state !== 'closed') await context.close();
  }

  private async connectCapture(session: CaptureSession, onSamples: SampleHandler): Promise<void> {
    const { context } = session;
    const mediaDevices = navigator.mediaDevices;
    const worklet = context.audioWorklet;
    if (!mediaDevices?.getUserMedia || !worklet) {
      throw new Error('Microphone capture requires a supported browser on HTTPS or localhost.');
    }

    const [stream] = await Promise.all([
      this.openMicrophone(session, mediaDevices),
      worklet.addModule(captureProcessorUrl),
      context.resume(),
    ]);
    if (this.session !== session) {
      throw new DOMException('Audio capture was canceled.', 'AbortError');
    }

    const microphoneSource = context.createMediaStreamSource(stream);
    session.microphoneSource = microphoneSource;
    const captureNode = new AudioWorkletNode(context, 'audio-capture', {
      channelCount: 1,
      channelCountMode: 'explicit',
      outputChannelCount: [1],
    });
    session.captureNode = captureNode;

    const { sampleRate } = context;
    captureNode.port.onmessage = ({ data: samples }: MessageEvent<Float32Array>) => {
      onSamples(samples, sampleRate);
    };

    microphoneSource.connect(captureNode);
    // The destination pulls audio through the worklet, whose output stays silent.
    captureNode.connect(context.destination);
  }

  private async openMicrophone(session: CaptureSession, mediaDevices: MediaDevices): Promise<MediaStream> {
    const stream = await mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    if (this.session !== session) {
      for (const track of stream.getTracks()) track.stop();
      throw new DOMException('Audio capture was canceled.', 'AbortError');
    }

    session.stream = stream;
    return stream;
  }
}
