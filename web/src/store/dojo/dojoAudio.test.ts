/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const created = { contexts: [] as FakeAudioContext[] };

class FakeNode {
  disconnect = vi.fn();
  connect(next: FakeNode) {
    return next;
  }
}

class FakeOscillator extends FakeNode {
  type = 'sine';
  frequency = { setValueAtTime: vi.fn() };
  onended: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();
}

class FakeGain extends FakeNode {
  gain = {
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
}

class FakeAudioContext {
  state: 'running' | 'suspended' | 'closed' = 'running';
  currentTime = 0;
  destination = new FakeNode();
  oscillators: FakeOscillator[] = [];
  gains: FakeGain[] = [];
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  suspend = vi.fn(async () => {
    this.state = 'suspended';
  });
  close = vi.fn(async () => {
    this.state = 'closed';
  });
  constructor() {
    created.contexts.push(this);
  }
  createOscillator() {
    const osc = new FakeOscillator();
    this.oscillators.push(osc);
    return osc;
  }
  createGain() {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('dojoAudio', () => {
  it('detaches each note from the graph once it ends and parks the clock on close', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const { playDojoTone, suspendDojoAudio } = await import('./dojoAudio');

    playDojoTone(2);
    const ctx = created.contexts[0]!;
    const osc = ctx.oscillators[0]!;
    const gain = ctx.gains[0]!;
    expect(osc.disconnect).not.toHaveBeenCalled();
    osc.onended?.();
    expect(osc.disconnect).toHaveBeenCalledOnce();
    expect(gain.disconnect).toHaveBeenCalledOnce();

    suspendDojoAudio();
    expect(ctx.suspend).toHaveBeenCalledOnce();
    await Promise.resolve();
    suspendDojoAudio();
    expect(ctx.suspend).toHaveBeenCalledOnce();

    // The next note wakes the same context rather than building another.
    playDojoTone(3);
    expect(ctx.resume).toHaveBeenCalledOnce();
    expect(created.contexts).toHaveLength(1);

    vi.advanceTimersByTime(29_999);
    expect(ctx.close).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(ctx.close).toHaveBeenCalledOnce();

    playDojoTone(4);
    expect(created.contexts).toHaveLength(2);
  });
});
