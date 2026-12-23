// @vitest-environment happy-dom

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { writeDojoHash } from '@/lib/navigation';
import {
  getDojoDialogState,
  resetDojoDialogForTests,
  setDojoDialogIdentity,
} from '@/store/dojo/dojoDialogStore';
import { DOJO_HUB_PROMISE, DOJO_HUB_TITLE } from './dojoHubCopy';

const openDojoMock = vi.hoisted(() => vi.fn());
const goHome = vi.hoisted(() => vi.fn());
const useAppHeader = vi.hoisted(() => vi.fn());
const viewportMocks = vi.hoisted(() => ({ mobile: false }));
const billingHold = vi.hoisted(() => ({ signedIn: false, unread: false }));
const walletSheet = vi.hoisted(() => ({
  unlimited: false,
  live: false,
  dojoCost: null as number | null,
}));

vi.mock('@/hooks/tokenPriceSheet', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/hooks/tokenPriceSheet')>();
  return {
    ...actual,
    useTokenPriceSheet: () => {
      const sheet = actual.useTokenPriceSheet();
      if (!walletSheet.unlimited && !walletSheet.live) return sheet;
      return {
        ...sheet,
        unlimited: walletSheet.unlimited,
        live: walletSheet.live || sheet.live,
        rows: sheet.rows.map((row) =>
          row.actionKey === 'dojo_session' && walletSheet.dojoCost != null
            ? { ...row, cost: walletSheet.dojoCost }
            : row,
        ),
      };
    },
  };
});

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    billingHold.signedIn ? { profile: { id: 'learner-1' }, isAnonymous: false } : null,
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', async () => {
  const actual = await vi.importActual<
    typeof import('@linearbits/shared/billing/EntitlementsProvider')
  >('@linearbits/shared/billing/EntitlementsProvider');
  return {
    ...actual,
    useOptionalEntitlements: () =>
      billingHold.unread ? { me: null, meError: false } : actual.useOptionalEntitlements(),
  };
});

vi.mock('./useDojoMobileViewport', () => ({
  useDojoMobileViewport: () => viewportMocks.mobile,
}));

vi.mock('@/store/dojo/dojoShell', () => ({
  useDojoShell: () => ({
    goHome,
    density: 'cozy',
    theme: 'light',
    accentId: 'mint',
    setTheme: vi.fn(),
    setAccent: vi.fn(),
    enterDojo: vi.fn(),
    enterVim: vi.fn(),
  }),
  DojoShellProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: (...args: unknown[]) => useAppHeader(...args),
  AppHeaderActions: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('@/store/dojo/dojoDialogStore', async () => {
  const actual = await vi.importActual<typeof import('@/store/dojo/dojoDialogStore')>(
    '@/store/dojo/dojoDialogStore',
  );
  return {
    ...actual,
    openDojo: (...args: unknown[]) => {
      openDojoMock(...args);
      return actual.openDojo(...(args as Parameters<typeof actual.openDojo>));
    },
  };
});

const appNav = vi.hoisted(() => ({ goHome: vi.fn(), mounted: false }));
vi.mock('@/store/workspace', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/workspace')>()),
  useOptionalWorkspaceNavigation: () => (appNav.mounted ? { goHome: appNav.goHome } : null),
}));

const progressSync = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useDojoProgressSync', () => ({
  useDojoProgressSync: () => progressSync(),
}));

vi.mock('./ui/DojoSettings', () => ({
  DojoSettings: () => <p>Dojo settings</p>,
}));

vi.mock('./useDojoHubStats', () => ({
  useDojoHubStats: () => ({ byGame: {} }),
}));

vi.mock('./DojoHubBrowser', () => ({
  DojoHubBrowser: () => <section aria-label="Dojo games">Pattern catalog</section>,
}));

/** Plan decisions are FeaturePlanGate's (tested there); this pins where it wraps. */
const planGate = vi.hoisted(() => ({ locked: new Set<string>() }));
vi.mock('@/surfaces/learning/learn/premium/FeaturePlanGate', () => ({
  FeaturePlanGate: ({ feature, children }: { feature: string; children: React.ReactNode }) =>
    planGate.locked.has(feature) ? (
      <div data-testid="feature-plan-wall" data-feature={feature}>
        Plan wall
      </div>
    ) : (
      children
    ),
}));

import { DojoHubPage } from './DojoHubPage';

describe('DojoHubPage', () => {
  beforeEach(() => {
    planGate.locked.clear();
    resetDojoDialogForTests();
    openDojoMock.mockClear();
    progressSync.mockClear();
    goHome.mockClear();
    useAppHeader.mockClear();
    viewportMocks.mobile = false;
    billingHold.signedIn = false;
    billingHold.unread = false;
    walletSheet.unlimited = false;
    walletSheet.live = false;
    walletSheet.dojoCost = null;
    window.history.replaceState(null, '', '/learn/dojo');
  });

  it('renders the pattern game catalog on empty /learn/dojo without auto-opening a game', async () => {
    render(<DojoHubPage />);

    expect(await screen.findByLabelText('Dojo games')).toBeTruthy();
    expect(openDojoMock).not.toHaveBeenCalled();
    expect(getDojoDialogState().open).toBe(false);
    expect(document.title).toBe(`${DOJO_HUB_TITLE} · LinearBits`);
    expect(screen.getByRole('heading', { name: DOJO_HUB_TITLE })).toBeTruthy();
    expect(screen.getByText(DOJO_HUB_PROMISE)).toBeTruthy();
    // The cards read local stores: the hub itself pulls the account's progress,
    // not only an open game.
    expect(progressSync).toHaveBeenCalled();
    expect(screen.queryByRole('tab', { name: 'Problem Dojos' })).toBeNull();
  });

  it('labels the catalog as a region, not a tab panel, while there are no tabs', async () => {
    render(<DojoHubPage />);
    await screen.findByLabelText('Dojo games');
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tabpanel')).toBeNull();
    const catalog = screen.getByRole('region', { name: 'Algorithm dojo catalog' });
    expect(catalog.getAttribute('aria-labelledby')).toBeNull();
  });

  it('walls the pattern games panel, not the hub, once games leave the plan', async () => {
    planGate.locked.add('games');
    render(<DojoHubPage />);

    expect((await screen.findByTestId('feature-plan-wall')).getAttribute('data-feature')).toBe(
      'games',
    );
    expect(screen.queryByLabelText('Dojo games')).toBeNull();
    expect(screen.getByRole('heading', { name: DOJO_HUB_TITLE })).toBeTruthy();
  });

  it('opens free practice while the plan has not loaded', async () => {
    billingHold.signedIn = true;
    billingHold.unread = true;
    render(<DojoHubPage />);
    expect(await screen.findByText(DOJO_HUB_PROMISE)).toBeTruthy();
    expect(screen.queryByText('Checking your plan…')).toBeNull();
  });

  it('ignores old wallet prices for free sessions', async () => {
    walletSheet.live = true;
    walletSheet.dojoCost = 4;
    render(<DojoHubPage />);
    expect(await screen.findByText(DOJO_HUB_PROMISE)).toBeTruthy();
    expect(screen.queryByText(/tokens start a session/)).toBeNull();
  });

  it('opens Vim in the shared dialog from #g/vim while keeping the hub mounted', async () => {
    window.history.replaceState(null, '', '/learn/dojo#g/vim');
    render(<DojoHubPage />);

    expect(await screen.findByLabelText('Dojo games')).toBeTruthy();
    expect(openDojoMock).toHaveBeenCalledWith(
      { gameId: 'vim', levelId: undefined },
      expect.anything(),
    );
    expect(getDojoDialogState()).toMatchObject({ open: true, gameId: 'vim' });
  });

  it('canonicalizes a desktop-only Vim deep link instead of opening it on a phone', async () => {
    viewportMocks.mobile = true;
    window.history.replaceState(null, '', '/learn/dojo#g/vim');
    render(<DojoHubPage />);

    await waitFor(() => expect(location.hash).toBe(''));
    expect(openDojoMock).not.toHaveBeenCalled();
    expect(getDojoDialogState().open).toBe(false);
  });

  it('switches a leftover game dialog to Vim when landing on #g/vim', async () => {
    const { openDojo } = await import('@/store/dojo/dojoDialogStore');
    openDojo({ gameId: 'two-pointers' });
    expect(getDojoDialogState().open).toBe(true);

    window.history.replaceState(null, '', '/learn/dojo#g/vim');
    render(<DojoHubPage />);

    expect(await screen.findByLabelText('Dojo games')).toBeTruthy();
    expect(getDojoDialogState()).toMatchObject({ open: true, gameId: 'vim' });
  });

  it('opens a pattern game dialog from a deep-link hash', () => {
    window.history.replaceState(null, '', '/learn/dojo#g/two-pointers');
    render(<DojoHubPage />);

    expect(openDojoMock).toHaveBeenCalledWith(
      { gameId: 'two-pointers', levelId: undefined },
      expect.anything(),
    );
    expect(getDojoDialogState()).toMatchObject({
      open: true,
      mode: 'game',
      gameId: 'two-pointers',
    });
  });

  it('does not open a retired problem recall dojo from an encoded deep-link hash', async () => {
    window.history.replaceState(null, '', '/learn/dojo#g/problem%3Abinary-search');
    render(<DojoHubPage />);

    await waitFor(() => expect(location.hash).toBe(''));
    expect(openDojoMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ gameId: 'problem:binary-search' }),
    );
    expect(getDojoDialogState().open).toBe(false);
  });

  it('does not open a retired Flow Forge drill from an encoded deep-link hash', async () => {
    window.history.replaceState(null, '', '/learn/dojo#g/problem-game%3Abinary-search');
    render(<DojoHubPage />);

    await waitFor(() => expect(location.hash).toBe(''));
    expect(openDojoMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ gameId: 'problem-game:binary-search' }),
    );
    expect(getDojoDialogState().open).toBe(false);
  });

  it('opens an exact per-problem arcade game from an encoded deep-link hash', () => {
    window.history.replaceState(null, '', '/learn/dojo#g/problem-arcade%3Atwo-sum-sorted');
    render(<DojoHubPage />);

    expect(openDojoMock).toHaveBeenCalledWith(
      {
        gameId: 'problem-arcade:two-sum-sorted',
        levelId: undefined,
      },
      expect.anything(),
    );
    expect(getDojoDialogState()).toMatchObject({
      open: true,
      mode: 'game',
      gameId: 'problem-arcade:two-sum-sorted',
    });
  });

  it('keeps a per-problem arcade identity when its level hash changes', () => {
    window.history.replaceState(null, '', '/learn/dojo#g/problem-arcade%3Atwo-sum-sorted');
    render(<DojoHubPage />);
    act(() => {
      setDojoDialogIdentity({ title: 'Two Sum II', concept: 'Game Dojo · Easy' });
    });
    act(() => {
      writeDojoHash({ gameId: 'problem-arcade:two-sum-sorted', levelId: 'arcade-2' });
    });

    expect(getDojoDialogState()).toMatchObject({
      open: true,
      gameId: 'problem-arcade:two-sum-sorted',
      levelId: 'arcade-2',
      identity: { title: 'Two Sum II', concept: 'Game Dojo · Easy' },
    });
  });

  it('closes the dialog when Back returns to the hub URL', () => {
    window.history.replaceState(null, '', '/learn/dojo#g/vim');
    render(<DojoHubPage />);
    expect(getDojoDialogState().open).toBe(true);

    window.history.replaceState(null, '', '/learn/dojo');
    window.dispatchEvent(new PopStateEvent('popstate'));

    expect(getDojoDialogState().open).toBe(false);
  });

  it('closes the settings panel from its own toggle', () => {
    render(<DojoHubPage />);
    const toggle = screen.getByRole('button', { name: 'Settings' });
    fireEvent.mouseDown(toggle);
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    // The outside-press listener must not close the panel on the toggle's own
    // press, or the click that follows reopens it.
    fireEvent.mouseDown(toggle);
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('wires Home back to dojo shell navigation on the hub', () => {
    render(<DojoHubPage />);
    expect(useAppHeader).toHaveBeenCalledWith(
      expect.objectContaining({
        onBack: goHome,
        backLabel: 'Home',
        title: DOJO_HUB_TITLE,
      }),
    );
  });

  // With no game open the Dojo shell's goHome only rewrote the hub's own URL.
  it('sends Home back to the app home, and closes an open game first', () => {
    appNav.mounted = true;
    try {
      render(<DojoHubPage />);
      expect(useAppHeader).toHaveBeenLastCalledWith(
        expect.objectContaining({ onBack: appNav.goHome, backLabel: 'Home' }),
      );

      act(() => writeDojoHash({ gameId: 'two-pointers' }));
      expect(getDojoDialogState().open).toBe(true);
      expect(useAppHeader).toHaveBeenLastCalledWith(expect.objectContaining({ onBack: goHome }));
    } finally {
      appNav.mounted = false;
    }
  });
});
