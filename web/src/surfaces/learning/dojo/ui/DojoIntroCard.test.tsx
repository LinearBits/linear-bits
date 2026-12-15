/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/shell/registerShellSurfaceSlots';
import { DOJO_GAME_MODULES } from '@/surfaces/learning/dojo/games/dojoGameModules';
import { getDojoProgressStore } from '@/store/dojo/dojoProgress';
import { openDojo, resetDojoDialogForTests } from '@/store/dojo/dojoDialogStore';
import { DojoShellProvider } from '@/store/dojo/dojoShell';
import { DpCoinsDojoPage } from '@/surfaces/learning/dojo/games/dp-coins/DpCoinsDojoPage';
import { FORGE_GAME_ID } from '@/surfaces/learning/dojo/games/dp-coins/ForgeGameProvider';
import { KnapsackDojoPage } from '@/surfaces/learning/dojo/games/knapsack/KnapsackDojoPage';
import {
  DojoPlayBrief,
  firstLessonSentence,
  resolveBriefNote,
  scribbleInkForLevel,
} from './DojoPlayBrief';

vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: () => undefined,
}));

vi.mock('@/store/workspace/useWorkspace', () => ({
  useWorkspaceAppearance: () => ({ setTheme: vi.fn() }),
}));

vi.mock('@/store/workspace/workspace', () => ({
  applyStoredAppearanceBeforePaint: vi.fn(),
  normalizeTheme: (t: string) => t,
  readStorageDefaults: () => ({ theme: 'light' }),
}));

vi.mock('@/store/dojo/dojoAudio', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/dojo/dojoAudio')>()),
  playDojoError: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoTone: vi.fn(),
}));

describe('DojoPlayBrief', () => {
  afterEach(() => {
    cleanup();
  });

  it('extracts the first sentence of a lesson when no detail rule is given', () => {
    expect(
      firstLessonSentence(
        'Greedy grabs the biggest coin first. The table disagrees — dp[6] forges from dp[3].',
      ),
    ).toBe('Greedy grabs the biggest coin first.');

    const resolved = resolveBriefNote(
      undefined,
      'Greedy grabs the biggest coin first. The table disagrees — dp[6] forges from dp[3].',
    );
    expect(resolved.note).toBe('Greedy grabs the biggest coin first.');
    expect(resolved.fullText).toContain('The table disagrees');
  });

  it('prefers the level detail rule when present and keeps the full lesson in the hover title', () => {
    render(
      <DojoPlayBrief
        levelNum={1}
        levelCount={5}
        title="First table"
        objective="Fill dp[0..6] for coins {1, 3, 7} and forge 6¢ in the fewest coins."
        detail="Once-only items sweep right-to-left (←)."
        lesson="Full lesson text stays available on hover."
      />,
    );

    const brief = screen.getByRole('region', { name: 'Level 1 of 5: First table' });
    expect(brief.getAttribute('title')).toContain('Once-only items sweep right-to-left (←).');
    expect(brief.getAttribute('title')).toContain('Full lesson text stays available on hover.');
    expect(screen.getByText('1 / 5')).toBeTruthy();
    expect(screen.getByText('First table')).toBeTruthy();
    expect(
      screen.getByText('Fill dp[0..6] for coins {1, 3, 7} and forge 6¢ in the fewest coins.'),
    ).toBeTruthy();
    expect(screen.getByText('Once-only items sweep right-to-left (←).')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();

    const scribble = screen.getByText('Once-only items sweep right-to-left (←).').closest('p');
    expect(scribble?.className).toContain('dojo-scribble');
    expect(scribble?.getAttribute('data-ink')).toBe('green');
    expect(scribbleInkForLevel(1)).toBe('green');
    expect(scribbleInkForLevel(2)).toBe('blue');
    expect(scribbleInkForLevel(3)).toBe('pink');
    expect(scribbleInkForLevel(4)).toBe('purple');
    expect(scribbleInkForLevel(5)).toBe('green');
  });
});

describe('DojoGamePage inline brief & immediate play', () => {
  beforeEach(() => {
    localStorage.clear();
    resetDojoDialogForTests();
    getDojoProgressStore(FORGE_GAME_ID).write({ levels: {} });
    openDojo({ gameId: FORGE_GAME_ID });
  });

  afterEach(() => {
    cleanup();
  });

  it('opens Coin Forge straight onto the board with no intro dialog and plays on the first key', () => {
    const { container } = render(
      <DojoShellProvider>
        <DpCoinsDojoPage />
      </DojoShellProvider>,
    );

    expect(container.querySelector('.dojo-intro-overlay')).toBeNull();
    expect(container.querySelector('.dojo-intro-card')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start level' })).toBeNull();

    expect(screen.getByRole('region', { name: /Level 1 of 5: Greedy's downfall/ })).toBeTruthy();
    expect(
      screen.getByText('Fill dp[0..6] for coins {1, 3, 4} and forge 6¢ in the fewest coins.'),
    ).toBeTruthy();
    expect(
      screen.getByRole('group', { name: 'Controls — press the key or click it' }),
    ).toBeTruthy();

    // First keypress immediately forges dp[1] without a Start modal step.
    fireEvent.keyDown(window, { key: '1' });
    expect(screen.getByLabelText(/^1 moves, par \d+\./)).toBeTruthy();
    expect(screen.getByLabelText('dp[1] = 1')).toBeTruthy();
  });

  it('publishes level-specific detail rules from DojoGameIntro into the stage brief', () => {
    openDojo({ gameId: 'knapsack' });
    render(
      <DojoShellProvider>
        <KnapsackDojoPage />
      </DojoShellProvider>,
    );

    expect(screen.getByText(/Once-only items: each sweeps the row right-to-left/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('every catalog dojo explains its level in a scribble', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
  });

  afterEach(() => {
    cleanup();
    resetDojoDialogForTests();
    localStorage.clear();
  });

  for (const [gameId, module] of Object.entries(DOJO_GAME_MODULES)) {
    it(`${gameId} shows a handwritten explanation`, async () => {
      const { default: Page } = await module.page();
      openDojo({ gameId });
      const { container } = render(
        <DojoShellProvider>
          <Page />
        </DojoShellProvider>,
      );
      await waitFor(() => {
        expect(container.querySelector('.dojo-scribble__line')?.textContent?.trim()).toBeTruthy();
      });
    }, 60_000);
  }
});
