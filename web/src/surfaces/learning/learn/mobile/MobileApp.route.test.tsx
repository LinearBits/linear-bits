/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { writeMobileHash } from '@/lib/navigation';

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
vi.mock('@/content/catalogLive', () => {
  const catalog = { getTopic: vi.fn() };
  return { catalog, useLiveCatalog: () => catalog };
});
vi.mock('@/content/browse', () => ({
  topicForCategory: vi.fn(),
  trackForCategory: vi.fn(),
}));
vi.mock('@/content/taxonomy', () => ({ categoryIdFromBrowseTopic: vi.fn() }));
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

afterEach(() => cleanup());

describe('MobileApp route sync', () => {
  it('tracks programmatic mobile hash writes while the route stays mounted', async () => {
    window.history.replaceState(null, '', '/learn/mobile');
    render(<MobileApp />);
    expect(screen.getByText('Mobile browse')).toBeTruthy();

    act(() => writeMobileHash({ quest: true }, { replace: false }));

    expect(await screen.findByText('Pattern quest picker')).toBeTruthy();
  });
});
