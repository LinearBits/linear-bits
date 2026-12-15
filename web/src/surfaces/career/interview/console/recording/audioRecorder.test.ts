// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetRecorderForTests,
  __setAudioRecordingLimitsForTests,
  disposeAudioRecorder,
  fmtRecClock,
  getRecorderState,
  pauseAudioRecording,
  recorderSupported,
  resumeAudioRecording,
  startAudioRecording,
  stopAudioRecording,
  subscribeRecorder,
  takeFilename,
} from './audioRecorder';
import { clearTimeline, getRecording, startRecording, stopRecording } from '../sessionTimeline';

class FakeMediaRecorder {
  static created: FakeMediaRecorder[] = [];
  static isTypeSupported = () => true;
  /** Real MediaRecorder delivers the final chunk + stop event asynchronously. */
  static deferStop = false;
  state = 'inactive';
  mimeType = 'audio/webm';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((e: { error: Error }) => void) | null = null;
  constructor(
    public stream: MediaStream,
    public opts?: { mimeType?: string },
  ) {
    if (opts?.mimeType) this.mimeType = opts.mimeType;
    FakeMediaRecorder.created.push(this);
  }
  start() {
    this.state = 'recording';
  }
  pause() {
    this.state = 'paused';
  }
  resume() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    if (!FakeMediaRecorder.deferStop) this.flushStop();
  }
  flushStop() {
    this.ondataavailable?.({ data: new Blob(['x'.repeat(64)], { type: this.mimeType }) });
    this.onstop?.();
  }
}

const fakeTrack = { stop: vi.fn() };
const fakeStream = { getTracks: () => [fakeTrack] } as unknown as MediaStream;

beforeEach(() => {
  FakeMediaRecorder.created = [];
  FakeMediaRecorder.deferStop = false;
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder as unknown as typeof MediaRecorder);
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue(fakeStream) },
  });
  vi.stubGlobal(
    'URL',
    Object.assign(URL, {
      createObjectURL: vi.fn(() => 'blob:take'),
      revokeObjectURL: vi.fn(),
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  __resetRecorderForTests();
  if (getRecording()) stopRecording();
  clearTimeline();
  vi.unstubAllGlobals();
});

describe('audio recorder', () => {
  it('reports support with MediaRecorder + getUserMedia present', () => {
    expect(recorderSupported()).toBe(true);
  });

  // Embedded with no allow="microphone", getUserMedia logs a policy violation
  // and rejects with NotAllowedError — which reads as "the user blocked the
  // mic". Recording has to be off the menu before it gets that far.
  it('reports no support when the document forbids the microphone', () => {
    vi.stubGlobal('document', {
      featurePolicy: {
        features: () => ['microphone'],
        allowsFeature: (feature: string) => feature !== 'microphone',
      },
    });
    expect(recorderSupported()).toBe(false);
  });

  it('records → pauses → resumes → stops into a downloadable take', async () => {
    expect(await startAudioRecording()).toBe(true);
    expect(getRecorderState().status).toBe('recording');
    // Starting audio also arms the beat timeline (one shared clock).
    expect(getRecording()).toBe(true);

    pauseAudioRecording();
    expect(getRecorderState().status).toBe('paused');
    resumeAudioRecording();
    expect(getRecorderState().status).toBe('recording');

    stopAudioRecording();
    const s = getRecorderState();
    expect(s.status).toBe('idle');
    expect(s.take?.url).toBe('blob:take');
    expect(s.take?.mimeType).toContain('audio/');
    expect(s.take?.blob).toBeInstanceOf(Blob);
    // Audio armed the beat timeline itself, so there is no offset.
    expect(s.take?.beatOffsetSec).toBe(0);
    expect(getRecording()).toBe(false);
    expect(fakeTrack.stop).toHaveBeenCalled();
  });

  it('keeps the previous unsaved take if a new recorder fails to start', async () => {
    expect(await startAudioRecording()).toBe(true);
    stopAudioRecording();
    const previous = getRecorderState().take;
    expect(previous).toBeTruthy();
    const start = vi.spyOn(FakeMediaRecorder.prototype, 'start').mockImplementationOnce(() => {
      throw new Error('Microphone became unavailable');
    });
    try {
      expect(await startAudioRecording()).toBe(false);
      expect(getRecorderState().take).toBe(previous);
      expect(getRecorderState().error).toMatch(/could not start/);
    } finally {
      start.mockRestore();
    }
  });

  it('seals collected audio when native Stop throws', async () => {
    expect(await startAudioRecording()).toBe(true);
    const recorder = FakeMediaRecorder.created[0]!;
    recorder.ondataavailable?.({ data: new Blob(['retained audio']) });
    vi.spyOn(recorder, 'stop').mockImplementation(() => {
      throw new Error('Recorder already stopping');
    });
    stopAudioRecording();
    expect(getRecorderState().status).toBe('idle');
    expect(await getRecorderState().take?.blob.text()).toBe('retained audio');
  });

  it('keeps the pending final audio when Stop is pressed twice', async () => {
    FakeMediaRecorder.deferStop = true;
    expect(await startAudioRecording()).toBe(true);
    const recorder = FakeMediaRecorder.created[0]!;
    stopAudioRecording();
    stopAudioRecording();
    recorder.flushStop();
    expect(getRecorderState().take?.sizeBytes).toBe(64);
  });

  it('closes the beat timeline when the microphone stops itself', async () => {
    expect(await startAudioRecording()).toBe(true);
    expect(getRecording()).toBe(true);
    FakeMediaRecorder.created[0]!.stop();
    expect(getRecorderState().take?.sizeBytes).toBe(64);
    expect(getRecording()).toBe(false);
  });

  it('anchors the take to the beat timeline when beats started first', async () => {
    const nowSpy = vi.spyOn(performance, 'now');
    let clock = 1000;
    nowSpy.mockImplementation(() => clock);

    clearTimeline();
    startRecording(); // beat timeline anchored at 1000ms
    clock = 5400; // 4.4s later — audio joins an already-running beat clock

    expect(await startAudioRecording()).toBe(true);
    stopAudioRecording();

    // Beat at t maps to take position t − offset; offset is the beat second the mic joined.
    expect(getRecorderState().take?.beatOffsetSec).toBe(4);
    nowSpy.mockRestore();
  });

  it('surfaces a friendly error when the mic is blocked', async () => {
    (navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      Object.assign(new Error('denied'), { name: 'NotAllowedError' }),
    );
    expect(await startAudioRecording()).toBe(false);
    expect(getRecorderState().status).toBe('idle');
    expect(getRecorderState().error).toMatch(/blocked/i);
  });

  it('stops a microphone that resolves after its route owner is disposed', async () => {
    let resolveMic!: (stream: MediaStream) => void;
    (navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockReturnValueOnce(
      new Promise<MediaStream>((resolve) => (resolveMic = resolve)),
    );
    const starting = startAudioRecording();
    expect(getRecorderState().status).toBe('requesting');
    disposeAudioRecorder();
    resolveMic(fakeStream);

    await expect(starting).resolves.toBe(false);
    expect(fakeTrack.stop).toHaveBeenCalled();
    expect(FakeMediaRecorder.created).toHaveLength(0);
    expect(getRecorderState().status).toBe('idle');
  });

  it('disposes active recorder and beat ownership without finalizing a transient take', async () => {
    expect(await startAudioRecording()).toBe(true);
    disposeAudioRecorder();

    expect(fakeTrack.stop).toHaveBeenCalled();
    expect(getRecorderState().take).toBeNull();
    expect(getRecorderState().status).toBe('idle');
    expect(getRecording()).toBe(false);
  });

  it('finalizes an in-flight stop when the owner disposes before the stop event lands', async () => {
    // Ending the interview stops the take and unmounts the transport in the
    // same tick; the recorder's stop event arrives after the cleanup.
    FakeMediaRecorder.deferStop = true;
    expect(await startAudioRecording()).toBe(true);
    stopAudioRecording();
    expect(getRecorderState().status).toBe('recording');

    disposeAudioRecorder();
    FakeMediaRecorder.created[0]!.flushStop();

    const s = getRecorderState();
    expect(s.status).toBe('idle');
    expect(s.take?.sizeBytes).toBe(64);
    expect(s.take?.url).toBe('blob:take');
    expect(getRecording()).toBe(false);
    expect(fakeTrack.stop).toHaveBeenCalled();
  });

  it('seals the captured audio and surfaces a description when the recorder errors mid-take', async () => {
    expect(await startAudioRecording()).toBe(true);
    const fake = FakeMediaRecorder.created[0]!;
    fake.ondataavailable?.({ data: new Blob(['x'.repeat(16)], { type: 'audio/webm' }) });

    fake.onerror?.({ error: Object.assign(new Error('Device lost'), { name: 'UnknownError' }) });

    const s = getRecorderState();
    expect(s.status).toBe('idle');
    expect(s.error).toMatch(/microphone error \(Device lost\)/i);
    expect(s.take?.sizeBytes).toBe(16 + 64);
    expect(getRecording()).toBe(false);
  });

  it('finalizes directly when the browser deactivated the recorder before the error event', async () => {
    expect(await startAudioRecording()).toBe(true);
    const fake = FakeMediaRecorder.created[0]!;
    fake.ondataavailable?.({ data: new Blob(['x'.repeat(16)], { type: 'audio/webm' }) });
    fake.state = 'inactive';

    fake.onerror?.({ error: Object.assign(new Error('Device lost'), { name: 'UnknownError' }) });
    // A trailing stop event for the same recorder must not wipe the sealed take.
    fake.onstop?.();

    const s = getRecorderState();
    expect(s.status).toBe('idle');
    expect(s.error).toMatch(/microphone error/i);
    expect(s.take?.sizeBytes).toBe(16);
  });

  it('stops at the live chunk-memory limit and keeps the bounded captured take', async () => {
    __setAudioRecordingLimitsForTests({ bytes: 32 });
    expect(await startAudioRecording()).toBe(true);
    FakeMediaRecorder.created[0]?.ondataavailable?.({
      data: new Blob(['x'.repeat(16)], { type: 'audio/webm' }),
    });

    stopAudioRecording();

    expect(getRecorderState().take?.sizeBytes).toBe(16);
    expect(getRecorderState().status).toBe('idle');
    expect(getRecorderState().error).toMatch(/memory limit/i);
    expect(getRecording()).toBe(false);
  });

  it('automatically stops at the captured-duration limit', async () => {
    vi.useFakeTimers();
    const nowSpy = vi.spyOn(performance, 'now');
    let clock = 0;
    nowSpy.mockImplementation(() => clock);
    __setAudioRecordingLimitsForTests({ durationSec: 1 });
    expect(await startAudioRecording()).toBe(true);

    clock = 1000;
    await vi.advanceTimersByTimeAsync(500);

    expect(getRecorderState().take?.sizeBytes).toBe(64);
    expect(getRecorderState().error).toMatch(/duration limit/i);
    expect(getRecording()).toBe(false);
    nowSpy.mockRestore();
  });

  it('notifies subscribers only when the clock actually advances', async () => {
    vi.useFakeTimers();
    const nowSpy = vi.spyOn(performance, 'now');
    let clock = 0;
    nowSpy.mockImplementation(() => clock);
    expect(await startAudioRecording()).toBe(true);

    let notifications = 0;
    const unsubscribe = subscribeRecorder(() => {
      notifications += 1;
    });

    // Half a second in: the whole-second readout has not moved, so nothing that
    // reads this store — the timeline, the export panel, every tab sub-label —
    // has anything new to paint.
    clock = 500;
    await vi.advanceTimersByTimeAsync(500);
    expect(getRecorderState().elapsedSec).toBe(0);
    expect(notifications).toBe(0);

    clock = 1000;
    await vi.advanceTimersByTimeAsync(500);
    expect(getRecorderState().elapsedSec).toBe(1);
    expect(notifications).toBe(1);

    // Paused, the reading stays frozen without notifying subscribers.
    pauseAudioRecording();
    // Pausing banks the live segment; the reading must not also count it.
    expect(getRecorderState().elapsedSec).toBe(1);
    const afterPause = notifications;
    clock = 5000;
    await vi.advanceTimersByTimeAsync(2000);
    expect(getRecorderState().status).toBe('paused');
    expect(notifications).toBe(afterPause);

    unsubscribe();
    nowSpy.mockRestore();
  });

  it('releases paused recorder timers and the audio context until resume', async () => {
    vi.useFakeTimers();
    const contexts: Array<{ close: ReturnType<typeof vi.fn> }> = [];
    class FakeAudioContext {
      close = vi.fn().mockResolvedValue(undefined);
      constructor() {
        contexts.push(this);
      }
      createAnalyser() {
        return {
          fftSize: 0,
          frequencyBinCount: 4,
          getByteTimeDomainData: vi.fn(),
          disconnect: vi.fn(),
        };
      }
      createMediaStreamSource() {
        return { connect: vi.fn(), disconnect: vi.fn() };
      }
    }
    vi.stubGlobal('AudioContext', FakeAudioContext);

    expect(await startAudioRecording()).toBe(true);
    expect(contexts).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(2);

    pauseAudioRecording();
    expect(getRecorderState().status).toBe('paused');
    expect(vi.getTimerCount()).toBe(0);
    expect(contexts[0]?.close).toHaveBeenCalledOnce();

    resumeAudioRecording();
    expect(getRecorderState().status).toBe('recording');
    expect(contexts).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(2);

    stopAudioRecording();
    expect(vi.getTimerCount()).toBe(0);
    expect(contexts[1]?.close).toHaveBeenCalledOnce();
  });

  it('names downloads after the candidate and formats clocks', () => {
    // Local-time constructor so the derived stamp is timezone-stable.
    const at = new Date(2026, 6, 15, 14, 2, 33).getTime();
    expect(takeFilename('Ada Lovelace', 'audio/webm;codecs=opus', at)).toBe(
      'ada-lovelace-recording-20260715-140233.webm',
    );
    expect(takeFilename('', 'audio/webm', at)).toBe('interview-recording-20260715-140233.webm');
    // Extension follows the take's own mimeType (Safari records audio/mp4).
    expect(takeFilename('Ada Lovelace', 'audio/mp4', at)).toBe(
      'ada-lovelace-recording-20260715-140233.m4a',
    );
    expect(fmtRecClock(65)).toBe('1:05');
    expect(fmtRecClock(3661)).toBe('1:01:01');
  });
});
