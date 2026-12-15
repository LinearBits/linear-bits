/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';

const audio = vi.hoisted(() => {
  const node = () => ({
    type: '',
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
  });
  const ctx = {
    currentTime: 0,
    destination: {},
    createOscillator: vi.fn(node),
    createGain: vi.fn(node),
  };
  return { ctx, getAudioContext: vi.fn(() => ctx), closeAudioWhenIdle: vi.fn() };
});
vi.mock('@/lib/utils/webAudio', () => ({
  getAudioContext: audio.getAudioContext,
  closeAudioWhenIdle: audio.closeAudioWhenIdle,
}));

import { playCue, setAudioEnabled } from './chrome';

describe('playCue', () => {
  it("plays on the app's shared audio context and lets it close once idle", () => {
    setAudioEnabled(true);
    playCue('lock');
    expect(audio.getAudioContext).toHaveBeenCalledTimes(1);
    expect(audio.ctx.createOscillator).toHaveBeenCalledTimes(1);
    expect(audio.closeAudioWhenIdle).toHaveBeenCalledWith(audio.ctx, 700);
  });
});
