/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

const workspace = vi.hoisted(() => ({
  theme: 'light',
  setTheme: vi.fn(),
  density: 'compact',
  goHome: vi.fn(),
  activeTopicId: null,
  setActiveTopicId: vi.fn(),
  activeTrackId: null,
  setActiveTrackId: vi.fn(),
  activeCategoryId: null,
  setActiveCategoryId: vi.fn(),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspace: () => workspace,
  useWorkspaceNavigation: () => workspace,
  useWorkspaceChrome: () => workspace,
  useWorkspaceAppearance: () => workspace,
}));

// A cold load starts with an empty catalog, then the API catalog swaps in. The
// fake mirrors that: getTopic returns nothing until `ready` flips, and
// useLiveCatalog re-renders subscribers on the swap.
const catalogState = vi.hoisted(() => ({
  ready: false,
  listeners: new Set<() => void>(),
  version: 0,
}));

vi.mock('@/content/catalogLive', async () => {
  const { useEffect, useState } = await import('react');
  const catalog = {
    getTopic: (id: string) => (catalogState.ready ? { id, title: 'Arrays', items: [] } : undefined),
  };
  return {
    catalog,
    useLiveCatalog: () => {
      const [, force] = useState(0);
      useEffect(() => {
        const listener = () => force((n) => n + 1);
        catalogState.listeners.add(listener);
        return () => {
          catalogState.listeners.delete(listener);
        };
      }, []);
      return catalog;
    },
  };
});
vi.mock('@/content/browse', () => ({
  topicForCategory: vi.fn(),
  trackForCategory: vi.fn(),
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
vi.mock('./deck/MobileDeck', () => ({ MobileDeck: () => <div>Mobile deck</div> }));
vi.mock('./quest/PatternQuestPicker', () => ({
  PatternQuestPicker: () => <div>Pattern quest picker</div>,
}));
vi.mock('./quest/PatternQuestSessionGate', () => ({
  PatternQuestSessionGate: () => <div>Pattern quest session</div>,
}));

import { MobileApp } from './MobileApp';

afterEach(() => {
  cleanup();
  catalogState.ready = false;
  catalogState.listeners.clear();
});

describe('MobileApp deep links', () => {
  it('opens the deck once the catalog arrives after a cold load', async () => {
    window.history.replaceState(null, '', '/learn/mobile#topic/arrays');
    render(<MobileApp />);

    // The catalog is still empty, so the link cannot resolve yet.
    expect(screen.getByText('Mobile browse')).toBeTruthy();

    act(() => {
      catalogState.ready = true;
      catalogState.listeners.forEach((listener) => listener());
    });

    expect(await screen.findByText('Mobile deck')).toBeTruthy();
  });
});
