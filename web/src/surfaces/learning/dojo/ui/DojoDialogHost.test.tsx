/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getDojoDialogState,
  openDojo,
  resetDojoDialogForTests,
  setDojoDialogLevel,
  subscribeDojoDialog,
} from '@/store/dojo/dojoDialogStore';

const viewportMocks = vi.hoisted(() => ({ mobile: false }));
const progressMocks = vi.hoisted(() => ({ restoring: false }));
const heapPage = vi.hoisted(() => ({ renders: 0 }));
const slowPage = vi.hoisted(() => ({ load: () => {} }));
const audio = vi.hoisted(() => ({ suspend: vi.fn() }));

const tokens = vi.hoisted(() => ({
  identityResolved: true,
  signedIn: false,
  ready: true,
  errored: false,
  unlimited: false,
  available: false,
  balance: 10,
  costOf: () => 5,
  isUnlocked: () => false,
  refresh: vi.fn(async () => undefined),
}));

vi.mock('@/hooks/useTokens', () => ({ useTokens: () => tokens }));

const engagement = vi.hoisted(() => ({ record: vi.fn() }));
vi.mock('@/lib/analytics/engagement', () => ({ recordEngagement: engagement.record }));

const planGate = vi.hoisted(() => ({ locked: new Set<string>() }));
vi.mock('@/surfaces/learning/learn/premium/featurePlanAccess', () => ({
  useFeaturePlanAccess: (feature: string) => ({
    open: !planGate.locked.has(feature),
    minPlan: 'pro',
  }),
}));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ minPlan: () => 'pro', catalog: [] }),
}));

const siteFlags = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return {
    ...actual,
    useFeatureFlag: (key: Parameters<typeof actual.useFeatureFlag>[0]) =>
      actual.useFeatureFlag(key) && !siteFlags.off.has(key),
  };
});

vi.mock('../useDojoMobileViewport', () => ({
  useDojoMobileViewport: () => viewportMocks.mobile,
}));

vi.mock('@/hooks/useDojoProgressSync', () => ({
  useDojoProgressSync: () => progressMocks.restoring,
}));

vi.mock('@/store/dojo/dojoAudio', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/dojo/dojoAudio')>()),
  suspendDojoAudio: audio.suspend,
}));

vi.mock('../dojoGamePages', async () => {
  const { lazy } = await import('react');
  const SlowPage = lazy(
    () =>
      new Promise<{ default: () => React.ReactNode }>((resolve) => {
        slowPage.load = () =>
          resolve({
            default: () => <div data-dojo-scroll-region data-testid="slow" tabIndex={0} />,
          });
      }),
  );
  const HeapPage = () => {
    heapPage.renders += 1;
    return <div data-testid="dojo-game-heap">Heap</div>;
  };
  return {
    dojoGamePageFor: (id: string) => {
      const pages: Record<string, () => React.ReactNode> = {
        vim: () => <div data-testid="dojo-game-vim">Vim Dojo</div>,
        'two-pointers': () => <div data-testid="dojo-game-two-pointers">Two Pointers</div>,
        heap: HeapPage,
      };
      if (id === 'problem-arcade:slow') return SlowPage;
      if (id.startsWith('problem-arcade:')) {
        return () => <div data-testid="dojo-game-problem-arcade">Problem Arcade Dojo</div>;
      }
      return pages[id];
    },
  };
});

vi.mock('@/content/dojo/dojoRegistry', () => ({
  // The kind → catalog game map the arcade layer derives from the registry.
  DOJO_GAME_ID_BY_ARCADE_KIND: { pincer: 'two-pointers', heap: 'heap' },
  DOJO_GAMES: [
    {
      id: 'vim',
      title: 'Vim Dojo',
      concept: 'Editor motions',
      mobileSupport: 'desktop-only',
      c1: '#f0f',
      c2: '#70f',
    },
    {
      id: 'two-pointers',
      title: 'Pincer',
      concept: 'Two pointers',
      mobileSupport: 'full',
      c1: '#f00',
      c2: '#0f0',
    },
    {
      id: 'heap',
      title: 'Heap',
      concept: 'Priority queue',
      mobileSupport: 'full',
      c1: '#0ff',
      c2: '#00f',
    },
  ],
  dojoGamesForViewport: (mobile: boolean) => {
    const games = [
      { id: 'vim', title: 'Vim Dojo', mobileSupport: 'desktop-only' },
      { id: 'two-pointers', title: 'Pincer', mobileSupport: 'full' },
      { id: 'heap', title: 'Heap', mobileSupport: 'full' },
    ];
    return mobile ? games.filter((game) => game.mobileSupport === 'full') : games;
  },
  isDojoGameAvailableOnMobile: (id: string) => id !== 'vim',
  getDojoGame: (id: string) => {
    if (id === 'two-pointers') {
      return {
        id: 'two-pointers',
        title: 'Pincer',
        concept: 'Two pointers',
        c1: '#f00',
        c2: '#0f0',
      };
    }
    if (id === 'heap') {
      return { id: 'heap', title: 'Heap', concept: 'Priority queue', c1: '#0ff', c2: '#00f' };
    }
    if (id === 'vim') {
      return {
        id: 'vim',
        title: 'Vim Dojo',
        concept: 'Editor motions',
        c1: '#f0f',
        c2: '#70f',
      };
    }
    return undefined;
  },
  getDojoGameDefinition: (id: string) => ({
    sheetSize:
      id === 'vim' ? 'canvas' : id === 'two-pointers' || id === 'heap' ? 'compact' : 'wide',
  }),
}));

vi.mock('@/store/workspace/useWorkspace', () => ({
  useWorkspaceNavigation: () => ({ enterProfile: vi.fn() }),
  useWorkspaceAppearance: () => ({ setTheme: vi.fn() }),
}));

vi.mock('@/store/workspace/workspace', () => ({
  applyStoredAppearanceBeforePaint: vi.fn(),
  normalizeTheme: (t: string) => t,
  readStorageDefaults: () => ({ theme: 'light' }),
}));

import { applyStoredAppearanceBeforePaint } from '@/store/workspace/workspace';
import {
  DOJO_ACCENTS,
  DojoShellProvider,
  resetDojoShellForTests,
  useDojoShell,
} from '@/store/dojo/dojoShell';
import { DojoDialogHost } from './DojoDialogHost';

function AccentProbe() {
  const { accentId, setAccent } = useDojoShell();
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={() => setAccent(accentId === 'violet' ? 'mint' : 'violet')}
    >
      Accent {accentId}
    </button>
  );
}

describe('DojoDialogHost', () => {
  beforeEach(() => {
    planGate.locked.clear();
    siteFlags.off.clear();
    resetDojoDialogForTests();
    resetDojoShellForTests();
    viewportMocks.mobile = false;
    progressMocks.restoring = false;
    tokens.signedIn = false;
    tokens.available = false;
    tokens.errored = false;
    tokens.refresh.mockClear();
    audio.suspend.mockClear();
    engagement.record.mockClear();
  });

  it('waits for saved progress before a linked game resolves its starting level', async () => {
    progressMocks.restoring = true;
    openDojo({ gameId: 'two-pointers', levelId: 'tp-02' });
    const view = render(<DojoDialogHost />);
    expect(screen.getByText('Restoring Game Dojo progress…')).toBeTruthy();
    expect(screen.queryByTestId('dojo-game-two-pointers')).toBeNull();
    expect(getDojoDialogState().levelId).toBe('tp-02');

    progressMocks.restoring = false;
    view.rerender(<DojoDialogHost />);
    expect(await screen.findByTestId('dojo-game-two-pointers')).toBeTruthy();
  });

  // Recorded through a dynamic import, so a play lands a little later; a walled
  // open never starts that import at all.
  const startedIds = () =>
    engagement.record.mock.calls
      .filter(([name]) => name === 'dojo_started')
      .map(([, meta]) => (meta as { contentId: string }).contentId);
  const expectStarted = (ids: string[]) => vi.waitFor(() => expect(startedIds()).toEqual(ids));

  it('counts a dojo play only once the game mounts past the plan wall', async () => {
    planGate.locked.add('games');
    act(() => openDojo({ gameId: 'two-pointers' }));
    const walled = render(<DojoDialogHost />);
    expect(screen.getByTestId('feature-plan-gate-games')).toBeTruthy();
    walled.unmount();

    // A problem's own game is counted by its page, past its catalog gate.
    planGate.locked.clear();
    act(() => openDojo({ gameId: 'problem-arcade:two-sum', identity: { title: 'Two Sum' } }));
    const arcade = render(<DojoDialogHost />);
    expect(screen.getByTestId('dojo-game-problem-arcade')).toBeTruthy();
    arcade.unmount();

    act(() => openDojo({ gameId: 'vim' }));
    const view = render(<DojoDialogHost />);
    expect(screen.getByTestId('dojo-game-vim')).toBeTruthy();
    act(() => setDojoDialogLevel('vim-2'));
    view.rerender(<DojoDialogHost />);
    await expectStarted(['vim']);
  });

  // Problem game Dojos stay playable without session or wallet access.
  it('opens the problem arcade dojo without session access', () => {
    tokens.signedIn = true;
    tokens.available = true;
    act(() => openDojo({ gameId: 'problem-arcade:two-sum', identity: { title: 'Two Sum' } }));
    render(<DojoDialogHost />);

    expect(screen.queryByTestId('dojo-token-gate')).toBeNull();
    expect(screen.getByTestId('dojo-game-problem-arcade')).toBeTruthy();
  });

  it('follows the game details link without leaving the guest wall over the destination', () => {
    planGate.locked.add('games');
    openDojo({ gameId: 'problem-arcade:two-sum', identity: { title: 'Two Sum' } });
    render(<DojoDialogHost />);
    const link = screen.getByRole('link', { name: 'See how it works' });
    expect(link.getAttribute('href')).toContain('game-dojos');
    fireEvent.click(link, { metaKey: true });
    expect(getDojoDialogState().open).toBe(true);
    fireEvent.click(link);
    expect(getDojoDialogState().open).toBe(false);
    expect(screen.queryByRole('button', { name: 'Close dojo' })).toBeNull();
  });

  it('walls a game inside the dialog once the catalog takes games off the plan', () => {
    planGate.locked.add('games');
    act(() => openDojo({ gameId: 'problem-arcade:two-sum', identity: { title: 'Two Sum' } }));
    render(<DojoDialogHost />);

    expect(screen.getByTestId('feature-plan-gate-games')).toBeTruthy();
    expect(screen.queryByTestId('dojo-game-problem-arcade')).toBeNull();
    // The chrome stays, so the learner can still close the dialog.
    expect(screen.getByRole('button', { name: 'Close dojo' })).toBeTruthy();
  });

  it('keeps the game open when the old token balance cannot be read', () => {
    tokens.signedIn = true;
    tokens.errored = true;
    act(() => openDojo({ gameId: 'problem-arcade:binary-search' }));
    render(<DojoDialogHost />);

    expect(screen.getByTestId('dojo-game-problem-arcade')).toBeTruthy();
    expect(screen.queryByTestId('dojo-token-gate')).toBeNull();
    expect(tokens.refresh).not.toHaveBeenCalled();
  });

  it('moves focus to the playfield once a slow game loads', async () => {
    render(<DojoDialogHost />);
    act(() => openDojo({ gameId: 'problem-arcade:slow' }));
    await screen.findByText('Loading dojo…');
    expect(document.activeElement).toBe(screen.getByRole('status'));
    await act(async () => slowPage.load());

    expect(document.activeElement).toBe(await screen.findByTestId('slow'));
  });

  it('does not re-render the game page when only the played level changes', () => {
    act(() => openDojo({ gameId: 'heap' }));
    render(<DojoDialogHost />);
    expect(screen.getByTestId('dojo-game-heap')).toBeTruthy();
    const renders = heapPage.renders;

    act(() => setDojoDialogLevel('heap-2'));

    expect(getDojoDialogState().levelId).toBe('heap-2');
    expect(heapPage.renders).toBe(renders);
  });

  it('parks the dojo audio when the dialog closes, and not while it stays open', () => {
    act(() => openDojo({ gameId: 'heap' }));
    render(<DojoDialogHost />);
    act(() => setDojoDialogLevel('heap-2'));
    expect(audio.suspend).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Close dojo' }));
    expect(screen.queryByTestId('dojo-dialog')).toBeNull();
    expect(audio.suspend).toHaveBeenCalledOnce();
  });

  // `dojo` has no server gate: a `?game=` link or an unflagged launcher must not
  // reopen a Dojo the admin switched off.
  it('closes instead of playing a game while the dojo kill switch is off', () => {
    siteFlags.off.add('dojo');
    act(() => openDojo({ gameId: 'two-pointers' }));
    const { container } = render(<DojoDialogHost />);

    expect(container.innerHTML).toBe('');
    expect(screen.queryByTestId('dojo-game-two-pointers')).toBeNull();
    expect(getDojoDialogState().open).toBe(false);
    expect(startedIds()).toEqual([]);
  });

  it('renders nothing when closed', () => {
    const { container } = render(<DojoDialogHost />);
    expect(container.innerHTML).toBe('');
  });

  it('opens a pattern game dialog with a game switcher and closes from the chrome button', () => {
    act(() => {
      openDojo({ gameId: 'two-pointers' });
    });
    render(<DojoDialogHost />);

    expect(screen.getByTestId('dojo-dialog')).toBeTruthy();
    expect(screen.getByTestId('dojo-game-two-pointers')).toBeTruthy();
    expect(screen.getByLabelText('Switch dojo')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'All dojos' })).toBeNull();
    expect(screen.getByRole('option', { name: 'Vim Dojo' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Pincer' })).toBeTruthy();
    expect(screen.getByRole('dialog').className).not.toContain('dojo-dialog--sheet');
    expect(screen.getByRole('dialog').getAttribute('data-sheet-size')).toBe('compact');

    fireEvent.click(screen.getByRole('button', { name: 'Close dojo' }));
    expect(screen.queryByTestId('dojo-dialog')).toBeNull();
  });

  it('clears the hub game hash before closing the dialog', () => {
    const originalUrl = location.pathname + location.search + location.hash;
    window.history.replaceState(null, '', '/learn/dojo#g/vim');
    let hashOnClose: string | null = null;
    const unsubscribe = subscribeDojoDialog(() => {
      if (!getDojoDialogState().open) hashOnClose = location.hash;
    });
    try {
      act(() => openDojo({ gameId: 'vim' }));
      render(<DojoDialogHost />);

      fireEvent.click(screen.getByRole('button', { name: 'Close dojo' }));
      expect(hashOnClose).toBe('');
      expect(location.hash).toBe('');
      expect(screen.queryByTestId('dojo-dialog')).toBeNull();
    } finally {
      unsubscribe();
      window.history.replaceState(null, '', originalUrl);
    }
  });

  it('opens Vim in the shared canvas dialog', () => {
    act(() => {
      openDojo({ gameId: 'vim' });
    });
    render(<DojoDialogHost />);
    expect(getDojoDialogState()).toMatchObject({ open: true, gameId: 'vim' });
    expect(screen.getByTestId('dojo-game-vim')).toBeTruthy();
    expect(screen.getByRole('dialog').getAttribute('data-sheet-size')).toBe('canvas');
  });

  it('never mounts desktop-only Vim or offers it in the phone switcher', async () => {
    viewportMocks.mobile = true;
    act(() => {
      openDojo({ gameId: 'vim' });
    });
    const { rerender } = render(<DojoDialogHost />);

    await waitFor(() => expect(getDojoDialogState().open).toBe(false));
    expect(screen.queryByTestId('dojo-game-vim')).toBeNull();

    act(() => {
      openDojo({ gameId: 'two-pointers' });
    });
    rerender(<DojoDialogHost />);
    expect(screen.getByTestId('dojo-game-two-pointers')).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'Vim Dojo' })).toBeNull();
    expect(screen.getByRole('option', { name: 'Pincer' })).toBeTruthy();
  });

  it('closes immediately when a retired problem recall id is opened', () => {
    act(() => {
      openDojo({
        gameId: 'problem:binary-search',
        identity: {
          title: 'Binary Search',
          concept: 'Problem Dojo · Easy · binary search',
          c1: '#0f766e',
          c2: '#15803d',
        },
      });
    });
    render(<DojoDialogHost />);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(getDojoDialogState().open).toBe(false);
  });

  it('closes immediately when a retired Flow Forge problem-game id is opened', () => {
    act(() => {
      openDojo({
        gameId: 'problem-game:binary-search',
        identity: {
          title: 'Binary Search',
          concept: 'Flow Forge drill · Easy · binary search',
          c1: '#0f766e',
          c2: '#15803d',
        },
      });
    });
    render(<DojoDialogHost />);

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(getDojoDialogState().open).toBe(false);
  });

  it('opens an isolated problem arcade game with its identity, no pattern switcher, and no mode tabs', () => {
    act(() => {
      openDojo({
        gameId: 'problem-arcade:binary-search',
        identity: {
          title: 'Binary Search',
          concept: 'Game Dojo · Easy · binary search',
          c1: '#0f766e',
          c2: '#15803d',
        },
      });
    });
    render(<DojoDialogHost />);

    expect(screen.getByTestId('dojo-game-problem-arcade')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Binary Search' })).toBeTruthy();
    expect(screen.getByText('Game Dojo · Easy · binary search')).toBeTruthy();
    expect(screen.queryByLabelText('Switch dojo')).toBeNull();
    expect(screen.queryByLabelText('Switch dojo mode')).toBeNull();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.getByRole('dialog').getAttribute('data-game-id')).toBe(
      'problem-arcade:binary-search',
    );
  });

  it('opens a problem arcade game with no mode tabs', () => {
    act(() => {
      openDojo({
        gameId: 'problem-arcade:two-sum-sorted',
        identity: { title: 'Two Sum II', concept: 'Game Dojo · Easy · array' },
      });
    });
    render(<DojoDialogHost />);

    expect(screen.getByTestId('dojo-game-problem-arcade')).toBeTruthy();
    expect(screen.queryByLabelText('Switch dojo')).toBeNull();
    expect(screen.queryByLabelText('Switch dojo mode')).toBeNull();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.getByRole('dialog').getAttribute('data-game-id')).toBe(
      'problem-arcade:two-sum-sorted',
    );
    expect(screen.getByText(/Game Dojo/).textContent).toMatch(/Game Dojo/);
  });

  it('lets games claim their own keys while preserving scroll and form-control keys', () => {
    act(() => {
      openDojo({ gameId: 'two-pointers' });
    });
    render(<DojoDialogHost />);
    const windowKey = vi.fn((event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') event.preventDefault();
    });
    window.addEventListener('keydown', windowKey);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' });
    expect(windowKey).toHaveBeenCalledOnce();
    expect(windowKey.mock.calls[0]?.[0].defaultPrevented).toBe(true);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'PageDown' });
    expect(windowKey).toHaveBeenCalledTimes(2);
    expect(windowKey.mock.calls[1]?.[0].defaultPrevented).toBe(false);

    fireEvent.keyDown(screen.getByLabelText('Switch dojo'), { key: 'ArrowDown' });
    expect(windowKey).toHaveBeenCalledTimes(2);
    window.removeEventListener('keydown', windowKey);
  });

  it('closes on Escape', () => {
    act(() => {
      openDojo({ gameId: 'two-pointers' });
    });
    render(<DojoDialogHost />);
    expect(screen.getByTestId('dojo-dialog')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('dojo-dialog')).toBeNull();
  });

  it('restores focus to the exact per-problem game launcher after closing', () => {
    render(
      <>
        <button tabIndex={0} type="button">
          Launch Binary Search game
        </button>
        <DojoDialogHost />
      </>,
    );
    const launcher = screen.getByRole('button', { name: 'Launch Binary Search game' });
    launcher.focus();

    act(() => {
      openDojo({ gameId: 'problem-arcade:binary-search' });
    });
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('dojo-dialog')).toBeNull();
    expect(document.activeElement).toBe(launcher);
  });

  it('keeps the hub accent when a game dialog opens and closes over it', () => {
    vi.mocked(applyStoredAppearanceBeforePaint).mockClear();
    render(
      <>
        <DojoShellProvider>
          <AccentProbe />
        </DojoShellProvider>
        <DojoDialogHost />
      </>,
    );
    const violet = DOJO_ACCENTS.find((accent) => accent.id === 'violet')!.color;
    fireEvent.click(screen.getByRole('button', { name: 'Accent mint' }));
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe(violet);

    act(() => openDojo({ gameId: 'two-pointers' }));
    expect(screen.getByTestId('dojo-dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close dojo' }));
    expect(screen.queryByTestId('dojo-dialog')).toBeNull();

    expect(document.documentElement.style.getPropertyValue('--accent')).toBe(violet);
    expect(applyStoredAppearanceBeforePaint).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Accent violet' }));
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('');
  });
});
