type SampleHandler = (samples: Float32Array, sampleRate: number) => void;

type CaptureSession = {
  context: AudioContext;
  startupCancellation: AbortController;
  onMicrophoneDisconnected: () => void;
  startup?: Promise<boolean>;
  stream?: MediaStream;
  removeTrackListener?: () => void;
  microphoneSource?: MediaStreamAudioSourceNode;
  captureNode?: AudioWorkletNode;
};

export class AudioInput {
  private session: CaptureSession | undefined;

  private readonly captureProcessorUrl: string;

  constructor(captureProcessorUrl: string) {
    this.captureProcessorUrl = captureProcessorUrl;
  }

  get running(): boolean {
    return this.session?.captureNode !== undefined;
  }

  // Returns true for the caller that successfully starts a new capture session.
  async start(onSamples: SampleHandler, onMicrophoneDisconnected: () => void): Promise<boolean> {
    const existingStartup = this.session?.startup;
    if (existingStartup) {
      await existingStartup;
      return false;
    }

    const session: CaptureSession = {
      context: new AudioContext({ latencyHint: 'interactive' }),
      startupCancellation: new AbortController(),
      onMicrophoneDisconnected,
    };
    this.session = session;

    const startupCanceled = new Promise<false>((resolve) => {
      session.startupCancellation.signal.addEventListener('abort', () => resolve(false), { once: true });
    });
    session.startup = Promise.race([this.connectMicrophone(session, onSamples), startupCanceled])
      .catch(async (error: unknown) => {
        if (this.session !== session) return false;
        await this.stop().catch(console.error);
        throw error;
      });

    return session.startup;
  }

  async stop(): Promise<void> {
    const session = this.session;
    this.session = undefined;
    if (!session) return;

    const { startupCancellation, captureNode, microphoneSource, stream, context } = session;
    startupCancellation.abort();
    session.removeTrackListener?.();
    if (captureNode) {
      captureNode.port.onmessage = null;
      captureNode.port.close();
      captureNode.disconnect();
    }
    microphoneSource?.disconnect();
    for (const streamTrack of stream?.getTracks() ?? []) streamTrack.stop();
    if (context.state !== 'closed') await context.close();
  }

  private async connectMicrophone(session: CaptureSession, onSamples: SampleHandler): Promise<boolean> {
    const { context } = session;
    const mediaDevices = navigator.mediaDevices;
    const worklet = context.audioWorklet;
    if (!mediaDevices?.getUserMedia || !worklet) {
      throw new Error('Microphone capture requires a supported browser on HTTPS or localhost.');
    }

    const [stream] = await Promise.all([
      this.requestMicrophoneStream(session, mediaDevices),
      worklet.addModule(this.captureProcessorUrl),
      context.resume(),
    ]);
    if (!stream || this.session !== session) return false;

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
    return true;
  }

  private async requestMicrophoneStream(
    session: CaptureSession,
    mediaDevices: MediaDevices,
  ): Promise<MediaStream | undefined> {
    const stream = await mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    // The permission request can deliver a stream after capture was stopped.
    if (this.session !== session) {
      for (const track of stream.getTracks()) track.stop();
      return undefined;
    }

    session.stream = stream;
    const [track] = stream.getAudioTracks();
    if (!track || track.readyState !== 'live') throw new Error('Microphone disconnected before capture started.');

    const onTrackEnded = () => {
      if (this.session !== session) return;
      void this.stop().catch(console.error);
      session.onMicrophoneDisconnected();
    };
    track.addEventListener('ended', onTrackEnded, { once: true });
    session.removeTrackListener = () => track.removeEventListener('ended', onTrackEnded);
    return stream;
  }
}
