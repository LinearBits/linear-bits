import { afterEach, expect, it, vi } from 'vitest';
import { createAudioMeter, createSpeechSession, type Recognizer } from './browserMedia';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function speech() {
  vi.useFakeTimers();
  const instances: Recognizer[] = [];
  const onResult = vi.fn();
  const onPause = vi.fn();
  const onError = vi.fn();
  const session = createSpeechSession({
    create() {
      const recognition = {
        continuous: false,
        interimResults: false,
        lang: '',
        start: vi.fn(),
        stop: vi.fn(),
        onstart: null,
        onresult: null,
        onend: null,
        onerror: null,
      };
      instances.push(recognition);
      return recognition;
    },
    onStart: vi.fn(),
    onResult,
    onError,
    onPause,
    restartDelay: (attempt) => (attempt < 3 ? 250 * attempt : null),
  });
  session.start();
  return { instances, session, onResult, onPause, onError };
}

it('replays interim speech, counts finals once and resets indexes on a new session', () => {
  const { instances, session, onResult } = speech();
  session.start();
  expect(instances).toHaveLength(1);
  const first = instances[0]!;
  const send = (recognition: Recognizer, isFinal: boolean) =>
    recognition.onresult!({
      resultIndex: 0,
      results: [Object.assign([{ transcript: 'word' }], { isFinal })],
    });
  for (const final of [false, false, true, true]) send(first, final);
  expect(onResult.mock.calls.flatMap(([event]) => event.finals)).toEqual(['word']);
  first.onerror!({ error: 'no-speech' });
  first.onend!();
  vi.advanceTimersByTime(250);
  send(instances[1]!, true);
  expect(onResult.mock.calls.flatMap(([event]) => event.finals)).toEqual(['word', 'word']);
  session.stop();
  instances[1]!.onend!();
  vi.runAllTimers();
  expect(instances).toHaveLength(2);
});

it('cancels pending retries and never restarts after denial', () => {
  const { instances, session, onPause, onError } = speech();
  instances[0]!.onend!();
  session.stop();
  vi.runAllTimers();
  expect(instances).toHaveLength(1);
  session.start();
  instances[1]!.onerror!({ error: 'not-allowed' });
  instances[1]!.onend!();
  vi.runAllTimers();
  expect(instances).toHaveLength(2);
  expect(onError).toHaveBeenCalledWith('not-allowed');
  expect(onPause).toHaveBeenCalledOnce();
});

it('releases late grants, samples each meter independently and tolerates repeated stop', async () => {
  const frames = new Map<number, FrameRequestCallback>();
  let counter = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.set(++counter, cb);
    return counter;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  const stop = [vi.fn(), vi.fn(), vi.fn()];
  const grant = (id: number) => {
    const track = { stop: stop[id], addEventListener: vi.fn() };
    return { getTracks: () => [track], getAudioTracks: () => [track] };
  };
  let resolveLate!: (value: ReturnType<typeof grant>) => void;
  const late = new Promise<ReturnType<typeof grant>>((resolve) => {
    resolveLate = resolve;
  });
  const request = vi
    .fn()
    .mockReturnValueOnce(late)
    .mockResolvedValueOnce(grant(1))
    .mockResolvedValueOnce(grant(2));
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: request } });
  const close = vi.fn(async () => {});
  vi.stubGlobal('window', {
    AudioContext: class {
      close = close;
      createAnalyser = () => ({ frequencyBinCount: 16, getByteFrequencyData: vi.fn() });
      createMediaStreamSource = () => ({ connect: vi.fn() });
    },
  });
  const onSample = vi.fn();
  const onError = vi.fn();
  const a = createAudioMeter({ fftSize: 32, onSample, onError });
  const b = createAudioMeter({ fftSize: 64, onSample, onError });
  const first = a.start();
  await a.start();
  a.stop();
  await Promise.all([a.start(), b.start()]);
  resolveLate(grant(0));
  await first;
  expect(request).toHaveBeenCalledTimes(3);
  expect(stop[0]).toHaveBeenCalledOnce();
  expect(onSample).toHaveBeenCalledTimes(2);
  expect(frames.size).toBe(2);
  a.stop();
  a.stop();
  expect(stop[1]).toHaveBeenCalledOnce();
  expect(stop[2]).not.toHaveBeenCalled();
  expect(frames.size).toBe(1);
  b.stop();
  expect(frames.size).toBe(0);
  expect(close).toHaveBeenCalledTimes(2);
  expect(onError).not.toHaveBeenCalled();
});
