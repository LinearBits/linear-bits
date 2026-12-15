/** @vitest-environment happy-dom */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useNarration, useSpokenLine } from './useNarration';

const flags = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureFlag: (key: string) => !flags.off.has(key),
}));

class FakeUtterance {
  rate = 1;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly text: string) {}
}

/**
 * Modelled on the real thing in the one way that matters: `cancel()` fires
 * `end` on whatever it killed, which is exactly how a cancelled line can be
 * mistaken for a finished one.
 */
function stubSpeech() {
  const spoken: FakeUtterance[] = [];
  let current: FakeUtterance | null = null;
  let cancels = 0;
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  vi.stubGlobal('speechSynthesis', {
    speak(utterance: FakeUtterance) {
      spoken.push(utterance);
      current = utterance;
    },
    cancel() {
      cancels += 1;
      const killed = current;
      current = null;
      killed?.onend?.();
    },
  });
  return {
    spoken,
    cancels: () => cancels,
    /** The synthesiser reaching the end of the line it is reading. */
    finish() {
      const speaking = current;
      current = null;
      act(() => speaking?.onend?.());
    },
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  flags.off.clear();
});

describe('useSpokenLine', () => {
  it('stays silent and unbroken when speechSynthesis is absent', () => {
    vi.stubGlobal('speechSynthesis', undefined);
    const onSpoken = vi.fn();
    const view = renderHook(() => useSpokenLine({ enabled: true, line: 'anchor', onSpoken }));

    expect(view.result.current.speaking).toBe(false);
    expect(onSpoken).not.toHaveBeenCalled();
    expect(() => view.unmount()).not.toThrow();
  });

  it('stays silent when the utterance constructor is missing', () => {
    vi.stubGlobal('speechSynthesis', { speak: vi.fn(), cancel: vi.fn() });
    vi.stubGlobal('SpeechSynthesisUtterance', undefined);

    expect(
      renderHook(() => useSpokenLine({ enabled: true, line: 'anchor' })).result.current.speaking,
    ).toBe(false);
  });

  it('speaks the line and reports that it is speaking', () => {
    const speech = stubSpeech();
    const view = renderHook(() => useSpokenLine({ enabled: true, line: 'Anchor: bronze turtle' }));

    expect(speech.spoken.map((utterance) => utterance.text)).toEqual(['Anchor: bronze turtle']);
    expect(speech.spoken[0]?.rate).toBeCloseTo(1.05);
    expect(view.result.current.speaking).toBe(true);
  });

  it('calls onSpoken when the line finishes', () => {
    const speech = stubSpeech();
    const onSpoken = vi.fn();
    const view = renderHook(() => useSpokenLine({ enabled: true, line: 'anchor', onSpoken }));

    speech.finish();
    expect(onSpoken).toHaveBeenCalledTimes(1);
    expect(view.result.current.speaking).toBe(false);
  });

  it('never calls onSpoken for a line it cancelled', () => {
    const speech = stubSpeech();
    const onSpoken = vi.fn();
    const view = renderHook(
      ({ enabled }: { enabled: boolean }) => useSpokenLine({ enabled, line: 'anchor', onSpoken }),
      { initialProps: { enabled: true } },
    );

    view.rerender({ enabled: false });
    expect(speech.cancels()).toBeGreaterThan(0);
    expect(onSpoken).not.toHaveBeenCalled();
    expect(view.result.current.speaking).toBe(false);
  });

  it('cancels on unmount', () => {
    const speech = stubSpeech();
    const onSpoken = vi.fn();
    const view = renderHook(() => useSpokenLine({ enabled: true, line: 'anchor', onSpoken }));

    const before = speech.cancels();
    view.unmount();
    expect(speech.cancels()).toBeGreaterThan(before);
    expect(onSpoken).not.toHaveBeenCalled();
  });

  it('reads a new line instead of queueing it behind the old one', () => {
    const speech = stubSpeech();
    const onSpoken = vi.fn();
    const view = renderHook(
      ({ line }: { line: string }) => useSpokenLine({ enabled: true, line, onSpoken }),
      { initialProps: { line: 'anchor' } },
    );

    view.rerender({ line: 'oddity' });
    expect(speech.spoken.map((utterance) => utterance.text)).toEqual(['anchor', 'oddity']);
    expect(onSpoken).not.toHaveBeenCalled();
  });

  it('does not restart the line when only the callback identity changes', () => {
    const speech = stubSpeech();
    const view = renderHook(
      ({ onSpoken }: { onSpoken: () => void }) =>
        useSpokenLine({ enabled: true, line: 'anchor', onSpoken }),
      { initialProps: { onSpoken: vi.fn() } },
    );

    const second = vi.fn();
    view.rerender({ onSpoken: second });
    expect(speech.spoken).toHaveLength(1);

    speech.finish();
    expect(second).toHaveBeenCalledTimes(1);
  });
});

describe('useNarration', () => {
  it('speaks the caption it is given', () => {
    const speech = stubSpeech();
    renderHook(() => useNarration(true, 'Two pointers close in'));

    expect(speech.spoken.map((utterance) => utterance.text)).toEqual(['Two pointers close in']);
  });

  it('stops mid-caption when narration is switched off', () => {
    const speech = stubSpeech();
    const view = renderHook(
      ({ narrate }: { narrate: boolean }) => useNarration(narrate, 'Two pointers close in'),
      { initialProps: { narrate: true } },
    );

    const before = speech.cancels();
    view.rerender({ narrate: false });
    expect(speech.cancels()).toBeGreaterThan(before);
  });

  it('says nothing while the narration flag is off', () => {
    flags.off.add('narration');
    const speech = stubSpeech();
    renderHook(() => useNarration(true, 'Two pointers close in'));

    expect(speech.spoken).toHaveLength(0);
  });

  it('says nothing without a caption', () => {
    const speech = stubSpeech();
    renderHook(() => useNarration(true, undefined));

    expect(speech.spoken).toHaveLength(0);
  });
});
