import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { StrobeController, type CaptureChange } from '../../../src/port/in/StrobeController.ts';
import { AudioInput } from '../../../src/port/out/AudioInput.ts';

class MicrophoneTrack extends EventTarget {
  readyState: MediaStreamTrackState = 'live';
  stopCalls = 0;

  stop(): void {
    this.stopCalls++;
    this.readyState = 'ended';
  }

  endFromDevice(): void {
    this.readyState = 'ended';
    this.dispatchEvent(new Event('ended'));
  }
}

function mockBrowserAudio(
  context: TestContext,
  delays: { permission?: Promise<void>; worklet?: Promise<void> } = {},
) {
  const track = new MicrophoneTrack();
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  const port = {
    onmessage: null as ((event: { data: Float32Array }) => void) | null,
    close: context.mock.fn(),
  };
  const closeContext = context.mock.fn(async () => {});
  const source = { connect: context.mock.fn(), disconnect: context.mock.fn() };
  const disconnectCapture = context.mock.fn();

  const mocks = {
    navigator: {
      mediaDevices: {
        async getUserMedia() {
          await delays.permission;
          return stream;
        },
      },
    },
    AudioContext: class {
      state = 'running';
      sampleRate = 48_000;
      destination = {};
      audioWorklet = { addModule: async () => { await delays.worklet; } };

      async resume(): Promise<void> {}
      async close(): Promise<void> {
        this.state = 'closed';
        await closeContext();
      }
      createMediaStreamSource() { return source; }
    },
    AudioWorkletNode: class {
      port = port;
      connect() {}
      disconnect = disconnectCapture;
    },
  };

  for (const [name, value] of Object.entries(mocks)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    context.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  return { track, port, closeContext, source, disconnectCapture };
}

function createController() {
  const controller = new StrobeController(new AudioInput('audio-capture.js'), [440]);
  const changes: CaptureChange[] = [];
  controller.observeCapture((change) => changes.push(change));
  return { controller, changes };
}

test('clears the strobe and closes capture when the input track ends', async (context) => {
  const browser = mockBrowserAudio(context);
  const { controller, changes } = createController();

  await Promise.all([controller.start(), controller.start()]);
  browser.port.onmessage?.({ data: new Float32Array(2_048).fill(0.5) });
  assert.equal(controller.running, true);
  assert.equal(controller.displayGain, 0.8);
  assert.ok(controller.profileFor(440));

  browser.track.endFromDevice();

  assert.equal(controller.running, false);
  assert.equal(controller.displayGain, 0);
  assert.equal(controller.profileFor(440), undefined);
  assert.equal(browser.port.onmessage, null);
  assert.equal(browser.port.close.mock.callCount(), 1);
  assert.equal(browser.disconnectCapture.mock.callCount(), 1);
  assert.equal(browser.source.disconnect.mock.callCount(), 1);
  assert.equal(browser.closeContext.mock.callCount(), 1);
  assert.deepEqual(changes, ['running', 'disconnected']);

  browser.track.endFromDevice();
  assert.deepEqual(changes, ['running', 'disconnected']);
});

test('stops promptly during permission and drops a stream delivered after cancellation', { timeout: 1_000 }, async (context) => {
  const permission = Promise.withResolvers<void>();
  const browser = mockBrowserAudio(context, { permission: permission.promise });
  const { controller, changes } = createController();
  const starting = controller.start();

  await controller.stop();
  await starting;
  assert.equal(controller.running, false);
  assert.equal(browser.closeContext.mock.callCount(), 1);

  permission.resolve();
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(browser.track.stopCalls, 1);
  assert.equal(browser.source.connect.mock.callCount(), 0);
  assert.deepEqual(changes, ['stopped']);
});

test('reports a disconnected track during worklet startup', { timeout: 1_000 }, async (context) => {
  const worklet = Promise.withResolvers<void>();
  const browser = mockBrowserAudio(context, { worklet: worklet.promise });
  const { controller, changes } = createController();
  const starting = controller.start();

  await new Promise<void>((resolve) => setImmediate(resolve));
  browser.track.endFromDevice();
  await starting;

  assert.equal(controller.running, false);
  assert.equal(browser.closeContext.mock.callCount(), 1);
  assert.equal(browser.source.connect.mock.callCount(), 0);
  assert.deepEqual(changes, ['disconnected']);
  worklet.resolve();
});
