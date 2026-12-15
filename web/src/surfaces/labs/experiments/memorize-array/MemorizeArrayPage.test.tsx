/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/content/catalogLive', async () => {
  const { staticCatalog } =
    await vi.importActual<typeof import('@/content/staticCatalog')>('@/content/staticCatalog');
  return { useCatalog: () => ({ catalog: staticCatalog }) };
});
vi.mock('@/store/persistence/srs', () => ({
  useSrsData: () => ({ cards: {} }),
  useSrsCards: () => ({}),
}));
vi.mock('@/store/study', () => ({
  useMasteryPort: () => ({
    proficiencyFor: () => 0,
    bandFor: () => 'New',
  }),
}));
vi.mock('@/store/user-prefs/programmingLanguage', () => ({
  useProgrammingLanguage: () => ['python', vi.fn()],
}));
vi.mock('@/store/workspace/useWorkspace', () => {
  const workspace = { enterWorkspace: vi.fn() };
  return {
    useWorkspace: () => workspace,
    useWorkspaceNavigation: () => workspace,
    useWorkspaceChrome: () => workspace,
    useWorkspaceAppearance: () => workspace,
  };
});
vi.mock('@/store/learn/memorizeArrayState', async () => {
  const actual = await vi.importActual<typeof import('@/store/learn/memorizeArrayState')>(
    '@/store/learn/memorizeArrayState',
  );
  return {
    ...actual,
    useMemorizeArrayState: () => actual.createEmptyMemorizeArrayState(),
    setMemorizeArrayLocation: vi.fn(),
  };
});
vi.mock('./memorizeArraySolution', () => ({
  loadMemorizeArraySolution: vi.fn(),
  prefetchMemorizeArraySolution: vi.fn(),
  retryMemorizeArraySolution: vi.fn(),
}));
vi.mock('./MemorizeArrayCanvases', () => ({
  MemorizeArrayCanvases: ({ canvas }: { canvas: string }) => <div>Active canvas: {canvas}</div>,
}));

import { clearContentBodyCaches } from '@/platform/api/contentBodyCache';
import { MemorizeArrayPage } from './MemorizeArrayPage';
import { loadMemorizeArraySolution } from './memorizeArraySolution';

describe('MemorizeArrayPage routes', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/experiments/memorize-array');
  });

  it('supports direct inner routes and browser history', () => {
    window.history.replaceState({}, '', '/experiments/memorize-array/story');
    render(<MemorizeArrayPage onBack={vi.fn()} />);
    expect(screen.getByText('Active canvas: story')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Review/ }));
    expect(window.location.pathname).toBe('/experiments/memorize-array/review');
    expect(screen.getByText('Active canvas: review')).toBeTruthy();

    act(() => {
      window.history.back();
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByText('Active canvas: story')).toBeTruthy();
  });

  it('reloads the open solution when cached bodies are dropped', async () => {
    vi.mocked(loadMemorizeArraySolution).mockResolvedValue({
      code: null,
      pieces: [],
      source: 'unavailable',
    });
    window.history.replaceState({}, '', '/experiments/memorize-array/flashcards');
    render(<MemorizeArrayPage onBack={vi.fn()} />);
    await waitFor(() => expect(loadMemorizeArraySolution).toHaveBeenCalledTimes(1));

    act(() => {
      clearContentBodyCaches();
    });
    await waitFor(() => expect(loadMemorizeArraySolution).toHaveBeenCalledTimes(2));
  });

  it('keeps the standalone Memory Hub out of the Array canvas picker', () => {
    render(<MemorizeArrayPage onBack={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /^Memory Hub/ })).toBeNull();
  });

  it('replaces an unknown inner route with the Atlas fallback', () => {
    window.history.replaceState({}, '', '/experiments/memorize-array/not-a-canvas');
    render(<MemorizeArrayPage onBack={vi.fn()} />);

    expect(screen.getByText('Active canvas: atlas')).toBeTruthy();
    expect(window.location.pathname).toBe('/experiments/memorize-array');
  });
});
