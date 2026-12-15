/** @vitest-environment happy-dom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetMemoryAlphabetPrefsForTests } from '@/store/user-prefs/memoryAlphabetPrefs';

// Counted through functions each hidden tab calls on every render of its own.
const renders = vi.hoisted(() => ({ stories: 0, house: 0 }));

vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog: vi.fn() }));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => null }));
vi.mock('@/platform/api/userSettingsApi', () => ({
  getUserSettings: vi.fn(async () => ({ ok: true, data: {} })),
  mergeUserSettings: vi.fn(async (patch: unknown) => patch),
}));
vi.mock('./storyStudioModel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./storyStudioModel')>();
  return {
    ...actual,
    storyFrames: (...args: Parameters<typeof actual.storyFrames>) => {
      renders.stories += 1;
      return actual.storyFrames(...args);
    },
  };
});
vi.mock('./memoryHouseModel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./memoryHouseModel')>();
  return {
    ...actual,
    memoryHouseRoomName: (...args: Parameters<typeof actual.memoryHouseRoomName>) => {
      renders.house += 1;
      return actual.memoryHouseRoomName(...args);
    },
  };
});

const { MemoryAlphabetContent } = await import('./MemoryAlphabetContent');

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetMemoryAlphabetPrefsForTests();
  renders.stories = 0;
  renders.house = 0;
});
afterEach(() => vi.restoreAllMocks());

describe('Memory Alphabet studio renders', () => {
  it('searches and resizes the alphabet grid without re-rendering the hidden tabs', async () => {
    render(<MemoryAlphabetContent />);
    // Panels load on first show, so the default tab never renders them.
    expect(renders).toEqual({ stories: 0, house: 0 });
    for (const name of ['Number stories', 'Memory House']) {
      const tab = screen.getByRole('tab', { name });
      fireEvent.click(tab);
      const panel = document.getElementById(tab.getAttribute('aria-controls')!)!;
      await waitFor(() => expect(panel.firstElementChild).toBeTruthy());
    }
    fireEvent.click(screen.getByRole('tab', { name: 'My alphabet' }));
    expect(renders.stories).toBeGreaterThan(0);
    expect(renders.house).toBeGreaterThan(0);
    const mounted = { ...renders };

    fireEvent.change(screen.getByRole('searchbox', { name: 'Find a symbol, picture, or memory' }), {
      target: { value: 'an' },
    });
    fireEvent.change(screen.getByRole('slider', { name: 'Picture size' }), {
      target: { value: '136' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Recall' }));

    expect(renders).toEqual(mounted);
  });
});
