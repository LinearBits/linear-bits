/**
 * @vitest-environment happy-dom
 */
import { afterEach, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { playOneShotTone } from './webAudio';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('disconnects one-shot nodes and closes the context after an idle gap', () => {
  vi.useFakeTimers();
  const oscillators: Array<{
    stop: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  }> = [];
  const gain = {
    gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
  const contexts: FakeAudioContext[] = [];
  class FakeAudioContext {
    state = 'running';
    currentTime = 0;
    destination = {};
    constructor() {
      contexts.push(this);
    }
    createOscillator = () => {
      const oscillator = {
        type: 'sine',
        frequency: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null as (() => void) | null,
      };
      oscillators.push(oscillator);
      return oscillator;
    };
    createGain = () => gain;
    close = vi.fn(async () => {
      this.state = 'closed';
    });
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);

  const runtime = createTestRuntime();
  playOneShotTone({ frequency: 440, durationMs: 120, type: 'sine', peak: 0.06, runtime });

  expect(oscillators[0]!.stop).toHaveBeenCalledWith(0.14);
  expect(oscillators[0]!.disconnect).not.toHaveBeenCalled();
  oscillators[0]!.onended?.();
  expect(oscillators[0]!.disconnect).toHaveBeenCalledOnce();
  expect(gain.disconnect).toHaveBeenCalledOnce();

  vi.advanceTimersByTime(29_000);
  expect(contexts[0]!.close).not.toHaveBeenCalled();
  playOneShotTone({ frequency: 660, durationMs: 120, type: 'sine', peak: 0.06, runtime });
  expect(contexts).toHaveLength(1);
  vi.advanceTimersByTime(29_999);
  expect(contexts[0]!.close).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(contexts[0]!.close).toHaveBeenCalledOnce();

  playOneShotTone({ frequency: 880, durationMs: 120, type: 'sine', peak: 0.06, runtime });
  expect(contexts).toHaveLength(2);
  runtime.dispose();
});
