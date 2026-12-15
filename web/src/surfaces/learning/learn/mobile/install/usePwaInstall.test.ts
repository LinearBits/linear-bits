// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePwaInstall } from './usePwaInstall';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function installEvent(prompt: () => Promise<void>) {
  const event = new Event('beforeinstallprompt') as Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  };
  event.prompt = prompt;
  event.userChoice = new Promise(() => {});
  return event;
}

describe('usePwaInstall', () => {
  it('prompts once and swallows a rejected prompt', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const prompt = vi.fn(() => Promise.reject(new Error('InvalidStateError')));
    const { result } = renderHook(() => usePwaInstall());
    act(() => {
      window.dispatchEvent(installEvent(prompt));
    });
    const state = result.current;
    expect(state.kind).toBe('android');
    await act(async () => {
      if (state.kind === 'android') state.prompt();
    });
    expect(prompt).toHaveBeenCalledOnce();
    // The single-use event is spent: the banner stops offering it.
    expect(result.current.kind).toBe('hidden');
  });
});
