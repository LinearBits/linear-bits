/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { writeMobileHash } from '@/lib/navigation';

// Stateful setters: exitDeck reads the selection back to rewrite the category
// hash, which is exactly the URL shape that used to reopen the deck.
const workspace = vi.hoisted(() => {
  const state = {
    theme: 'light',
    setTheme: vi.fn(),
    density: 'compact',
    goHome: vi.fn(),
    activeTopicId: null as string | null,
    setActiveTopicId: (id: string | null) => {
      state.activeTopicId = id;
    },
    activeTrackId: null as string | null,
    setActiveTrackId: (id: string | null) => {
      state.activeTrackId = id;
    },
    activeCategoryId: null as string | null,
    setActiveCategoryId: (id: string | null) => {
      state.activeCategoryId = id;
    },
  };
  return state;
});

vi.mock('@/store/workspace', () => ({
  useWorkspace: () => workspace,
  useWorkspaceNavigation: () => workspace,
  useWorkspaceChrome: () => workspace,
  useWorkspaceAppearance: () => workspace,
}));
vi.mock('@/content/catalogLive', () => {
  const catalog = { getTopic: vi.fn() };
  return { catalog, useLiveCatalog: () => catalog };
});
vi.mock('@/content/browse', () => ({
  topicForCategory: () => ({ id: 'browse-arrays', title: 'Arrays', items: [] }),
  trackForCategory: () => ({ id: 'interview-prep' }),
}));
vi.mock('@/content/taxonomy', () => ({ categoryIdFromBrowseTopic: () => null }));
vi.mock('@/surfaces/learning/learn/plans/PlanContext', () => ({
  PlanProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('./install/usePwaInstall', () => ({ usePwaInstall: () => ({}) }));
vi.mock('./install/InstallAppBanner', () => ({ InstallAppBanner: () => null }));
vi.mock('@/shell/BrandLogo', () => ({ BrandLogo: () => null, BrandWordmark: () => null }));
vi.mock('@/shell/auth', () => ({ AuthButton: () => null }));
vi.mock('@/shell/chrome/GlobalCodeLanguageSelect', () => ({
  GlobalCodeLanguageSelect: () => null,
}));
vi.mock('./MobileBrowse', () => ({ MobileBrowse: () => <div>Mobile browse</div> }));
vi.mock('./deck/MobileDeck', () => ({
  MobileDeck: ({ onExit }: { onExit: () => void }) => (
    <button tabIndex={0} type="button" onClick={onExit}>
      Mobile deck
    </button>
  ),
}));
vi.mock('./quest/PatternQuestPicker', () => ({
  PatternQuestPicker: () => <div>Pattern quest picker</div>,
}));
vi.mock('./quest/PatternQuestSessionGate', () => ({
  PatternQuestSessionGate: () => <div>Pattern quest session</div>,
}));

import { MobileApp } from './MobileApp';

afterEach(() => {
  cleanup();
  workspace.activeTopicId = null;
  workspace.activeTrackId = null;
  workspace.activeCategoryId = null;
});

describe('MobileApp deck exit', () => {
  it('stays on browse after exiting a category deck', async () => {
    window.history.replaceState(null, '', '/learn/mobile');
    render(<MobileApp />);
    expect(screen.getByText('Mobile browse')).toBeTruthy();

    act(() =>
      writeMobileHash({ trackId: 'interview-prep', categoryId: 'arrays' }, { replace: false }),
    );
    expect(await screen.findByText('Mobile deck')).toBeTruthy();

    // Exiting rewrites the same category hash in place — the deep-link
    // re-resolve effect must not treat it as a fresh link and reopen the deck.
    fireEvent.click(screen.getByText('Mobile deck'));
    expect(await screen.findByText('Mobile browse')).toBeTruthy();
    expect(screen.queryByText('Mobile deck')).toBeNull();
  });

  it('reopens the deck when the same category is picked again after an exit', async () => {
    window.history.replaceState(null, '', '/learn/mobile');
    render(<MobileApp />);

    act(() =>
      writeMobileHash({ trackId: 'interview-prep', categoryId: 'arrays' }, { replace: false }),
    );
    expect(await screen.findByText('Mobile deck')).toBeTruthy();
    fireEvent.click(screen.getByText('Mobile deck'));
    expect(await screen.findByText('Mobile browse')).toBeTruthy();

    // A real navigation (hash change) ends the exited window.
    act(() => writeMobileHash(null, { replace: false }));
    act(() =>
      writeMobileHash({ trackId: 'interview-prep', categoryId: 'arrays' }, { replace: false }),
    );
    expect(await screen.findByText('Mobile deck')).toBeTruthy();
  });

  it('stays on browse when exiting an item deep link', async () => {
    workspace.activeTrackId = 'interview-prep';
    workspace.activeCategoryId = 'arrays';
    window.history.replaceState(
      null,
      '',
      '/learn/mobile#track/interview-prep/category/arrays/item/two-sum',
    );
    render(<MobileApp />);
    expect(await screen.findByText('Mobile deck')).toBeTruthy();

    fireEvent.click(screen.getByText('Mobile deck'));

    expect(await screen.findByText('Mobile browse')).toBeTruthy();
    await vi.waitFor(() => expect(screen.queryByText('Mobile deck')).toBeNull());
    expect(location.hash).toBe('#track/interview-prep/category/arrays');
  });
});
