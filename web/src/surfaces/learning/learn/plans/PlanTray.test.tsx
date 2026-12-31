// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
} from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  recordGalleryPagerSession,
  clearGalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
let testRuntime = createTestRuntime();
function render(ui: ReactElement) {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={testRuntime}>{children}</RuntimeProvider>
    ),
  });
}
import type { CatalogLockVerdict } from '@/content/catalogLock';

const openProblem = vi.fn();
const toggleComplete = vi.fn();
const stopRun = vi.fn();
const goToItem = vi.fn();
const verdicts = new Map<string, CatalogLockVerdict>();
const serverLocked = new Set<string>();
const planItemIds = vi.hoisted(() => ({ current: ['two-sum', 'two-sum-sorted'] }));
const mockCatalog = vi.hoisted(() => ({
  current: {
    getItem: (id: string) =>
      id === 'two-sum' ? { id, title: 'Two sum' } : { id, title: 'Two sum II (sorted)' },
  } as { getItem: (id: string) => { id: string; title: string } | undefined },
}));
const catalogStatus = vi.hoisted(() => ({ source: 'api' as 'api' | 'static', loading: false }));
const mockFreeSet = vi.hoisted(() => ({ current: null as unknown }));
const chrome = vi.hoisted(() => ({ isMobile: false }));
const workspace = vi.hoisted(() => ({ problemFocused: true, activeItemId: 'two-sum' }));
const compactViewport = { current: false };

vi.mock('./PlanContext', () => ({
  usePlan: () => ({
    activePlan: {
      id: 'plan-1',
      title: 'Arrays sprint',
      items: planItemIds.current.map((itemId) => ({
        itemId,
        locked: serverLocked.has(itemId),
      })),
    },
    itemIds: planItemIds.current,
    completed: new Set<string>(),
    completedCount: 0,
    saving: false,
    isBuilding: true,
    isRunning: false,
    toggleComplete,
    save: vi.fn(async () => undefined),
    resumeRun: vi.fn(() => 0),
    goToItem,
    stopRun,
    closePlan: vi.fn(),
  }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ openProblem, ...workspace }),
  useWorkspaceChrome: () => ({ isMobile: chrome.isMobile }),
}));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({
    catalog: mockCatalog.current,
    source: catalogStatus.source,
    loading: catalogStatus.loading,
  }),
}));

vi.mock('@/hooks/useFreeSetConfig', () => ({
  useFreeSetConfig: () => mockFreeSet.current,
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemVerdict: () => (id: string) => verdicts.get(id) ?? { locked: false },
}));

import { buildCatalog } from '@/content/catalog';
import { NO_FREE_SET } from '@/content/catalogLock';
import { PlanTray } from './PlanTray';
import {
  resetPlanProblemAccessForTests,
  usePlanProblemAccessRequest,
} from './planProblemAccessRequest';

function AccessProbe() {
  const request = usePlanProblemAccessRequest();
  return request ? (
    <output data-testid="access-request">{`${request.itemId}:${request.reason}`}</output>
  ) : null;
}

describe('PlanTray', () => {
  beforeEach(() => {
    verdicts.clear();
    serverLocked.clear();
    planItemIds.current = ['two-sum', 'two-sum-sorted'];
    mockCatalog.current = {
      getItem: (id: string) =>
        id === 'two-sum' ? { id, title: 'Two sum' } : { id, title: 'Two sum II (sorted)' },
    };
    mockFreeSet.current = NO_FREE_SET;
    catalogStatus.source = 'api';
    catalogStatus.loading = false;
    chrome.isMobile = false;
    compactViewport.current = false;
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation(() => ({
        matches: compactViewport.current,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    openProblem.mockReset();
    toggleComplete.mockReset();
    stopRun.mockReset();
    goToItem.mockReset();
    resetPlanProblemAccessForTests(testRuntime);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('gives the open collection the solver width while keeping its own saved tray available', () => {
    recordGalleryPagerSession(
      { source: 'practice', itemIds: ['two-sum', 'valid-palindrome'], filterDescription: 'Google' },
      testRuntime,
    );
    try {
      render(<PlanTray />);
      expect(document.querySelector('.plan-tray-desktop')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Start run' })).toBeNull();
      act(() =>
        recordGalleryPagerSession(
          { source: 'practice', planId: 'plan-1', itemIds: planItemIds.current },
          testRuntime,
        ),
      );
      expect(screen.getByRole('button', { name: 'Start run' })).toBeTruthy();
    } finally {
      act(() => clearGalleryPagerSession(testRuntime));
    }
  });

  it('opens the compact plan sheet at tablet width without docking beside Studio', () => {
    compactViewport.current = true;
    render(<PlanTray />);
    expect(document.querySelector('.plan-tray-desktop')).toBeNull();
    expect(document.querySelector('[data-plan-tray-layout="tablet"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Expand plan tray' }));
    expect(screen.getByRole('dialog', { name: 'Arrays sprint plan' })).toBeTruthy();
  });

  it('counts the collapsed pill over the steps this viewer can open, like the sheet', () => {
    compactViewport.current = true;
    verdicts.set('two-sum-sorted', { locked: true, reason: 'plan' });
    render(<PlanTray />);
    const pill = screen.getByRole('button', { name: 'Expand plan tray' });
    expect(pill.textContent).toContain('0/1');
    expect(pill.textContent).not.toContain('0/2');
    fireEvent.click(pill);
    expect(screen.getByText('0 / 1 done')).toBeTruthy();
  });

  it('leaves a server-locked step out of the count', () => {
    compactViewport.current = true;
    serverLocked.add('two-sum-sorted');
    render(<PlanTray />);
    expect(screen.getByRole('button', { name: 'Expand plan tray' }).textContent).toContain('0/1');
  });

  it('still counts a step the static catalog has not loaded yet', () => {
    compactViewport.current = true;
    catalogStatus.source = 'static';
    mockCatalog.current = {
      getItem: (id: string) => (id === 'two-sum' ? { id, title: 'Two sum' } : undefined),
    };
    render(<PlanTray />);
    expect(screen.getByRole('button', { name: 'Expand plan tray' }).textContent).toContain('0/2');
  });

  it('opens a problem when its title is clicked', () => {
    render(<PlanTray />);
    fireEvent.click(screen.getByRole('button', { name: 'Open Two sum II (sorted)' }));
    expect(openProblem).toHaveBeenCalledWith('two-sum-sorted');
    expect(toggleComplete).not.toHaveBeenCalled();
  });

  it('toggles completion without opening the problem', () => {
    render(<PlanTray />);
    const toggles = screen.getAllByRole('button', { name: 'Mark complete' });
    fireEvent.click(toggles[0]!);
    expect(toggleComplete).toHaveBeenCalledWith('two-sum');
    expect(openProblem).not.toHaveBeenCalled();
  });

  it('shows a sign-in chip and lock suffix for auth-gated Easy rows and Pro label for Pro rows', () => {
    verdicts.set('two-sum', { locked: true, reason: 'sign-in' });
    verdicts.set('two-sum-sorted', { locked: true, reason: 'plan' });
    render(
      <>
        <PlanTray />
        <AccessProbe />
      </>,
    );
    expect(screen.getAllByTestId('plan-tray-lock')).toHaveLength(2);
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Open Two sum, locked — sign in to unlock',
      }),
    );
    expect(screen.getByTestId('access-request').textContent).toBe('two-sum:sign-in');
    expect(openProblem).not.toHaveBeenCalled();
    expect(
      (
        screen.getByRole('button', {
          name: 'Unlock Two sum to mark it complete',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      screen.getByRole('button', {
        name: 'Open Two sum II (sorted), locked — Pro plan',
      }),
    ).toBeTruthy();
  });

  it('opens and completes a problem despite a historical plan lock', () => {
    serverLocked.add('two-sum-sorted');
    render(
      <>
        <PlanTray />
        <AccessProbe />
      </>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open Two sum II (sorted)' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Mark complete' })[1]!);

    expect(openProblem).toHaveBeenCalledWith('two-sum-sorted');
    expect(toggleComplete).toHaveBeenCalledWith('two-sum-sorted');
    expect(screen.queryByTestId('access-request')).toBeNull();
    expect(screen.queryByTestId('plan-tray-lock')).toBeNull();
  });

  it('shows a removed problem as unavailable and resumes at the next published one', async () => {
    planItemIds.current = ['retired-problem', 'two-sum'];
    mockCatalog.current = {
      getItem: (id: string) => (id === 'two-sum' ? { id, title: 'Two sum' } : undefined),
    };
    render(
      <>
        <PlanTray />
        <AccessProbe />
      </>,
    );

    expect(
      (
        screen.getByRole('button', {
          name: 'Unavailable problem: Retired problem',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Retired problem is unavailable' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(screen.getByText('Unavailable')).toBeTruthy();
    expect(screen.queryByTestId('plan-tray-lock')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Start run' }));
    await waitFor(() => expect(openProblem).toHaveBeenCalledWith('two-sum'));
    expect(goToItem).toHaveBeenCalledWith(1);
    expect(screen.queryByTestId('access-request')).toBeNull();
  });

  it('does not start a plan whose problems are all unavailable', () => {
    planItemIds.current = ['retired-problem'];
    mockCatalog.current = { getItem: () => undefined };
    render(<PlanTray />);

    expect(
      (screen.getByRole('button', { name: 'No available problems' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(openProblem).not.toHaveBeenCalled();
  });

  it('does not sell a problem that the catalog is still loading', () => {
    planItemIds.current = ['new-problem'];
    mockCatalog.current = { getItem: () => undefined };
    catalogStatus.source = 'static';
    catalogStatus.loading = true;
    render(<PlanTray />);

    expect(
      (screen.getByRole('button', { name: 'Checking problem: New problem' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(screen.getByText('Checking')).toBeTruthy();
    expect(screen.queryByTestId('plan-tray-lock')).toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Checking plan problems' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it('keeps authored order even when stale lock metadata remains', () => {
    planItemIds.current = ['two-sum', 'valid-palindrome'];
    mockCatalog.current = buildCatalog([
      {
        id: 'arrays',
        title: 'Arrays',
        topics: [
          {
            id: 'arrays-all',
            title: 'Arrays',
            items: [
              {
                id: 'valid-palindrome',
                kind: 'problem',
                title: 'Valid palindrome',
                pluginId: 'valid-palindrome',
              },
              { id: 'two-sum', kind: 'problem', title: 'Two sum', pluginId: 'two-sum' },
            ],
          },
        ],
      },
    ]);
    verdicts.set('two-sum', { locked: true, reason: 'sign-in' });

    render(<PlanTray />);

    const titles = screen
      .getAllByRole('button', { name: /^Open / })
      .map((button) => button.getAttribute('aria-label'));
    expect(titles).toEqual(['Open Two sum, locked — sign in to unlock', 'Open Valid palindrome']);
    expect(screen.getByRole('button', { name: 'Open Valid palindrome' }).textContent).toMatch(
      /^2\./,
    );
  });

  it('keeps plan order even when an earlier problem needs Pro', () => {
    planItemIds.current = ['pro-step', 'free-step'];
    mockCatalog.current = {
      getItem: (id: string) =>
        id === 'pro-step'
          ? ({
              id,
              title: 'Pro step',
              kind: 'problem',
              unlock: { required_entitlement: 'premium_content', required_plan: 'pro' },
            } as { id: string; title: string })
          : ({ id, title: 'Free step', kind: 'problem' } as { id: string; title: string }),
    };

    render(<PlanTray />);

    const rows = screen.getAllByRole('button', { name: /^Open / });
    expect(rows.map((row) => row.textContent?.replace(/^\d+\.\s*/, ''))).toEqual([
      'Pro step',
      'Free step',
    ]);
    expect(rows[0]!.textContent).toMatch(/^1\./);
    expect(rows[1]!.textContent).toMatch(/^2\./);
  });

  describe('on a phone', () => {
    beforeEach(() => {
      chrome.isMobile = true;
    });

    it('expands the sheet as a modal dialog and closes it on Escape', () => {
      render(<PlanTray />);
      expect(screen.queryByRole('dialog')).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Expand plan tray' }));
      const sheet = screen.getByRole('dialog', { name: 'Arrays sprint plan' });
      expect(sheet.getAttribute('aria-modal')).toBe('true');
      expect(screen.getByRole('button', { name: 'Open Two sum' })).toBeTruthy();

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByRole('button', { name: 'Expand plan tray' })).toBeTruthy();
    });

    it('gives keyboard focus back to the expand pill when the sheet closes', () => {
      render(<PlanTray />);
      const pill = screen.getByRole('button', { name: 'Expand plan tray' });
      pill.focus();
      fireEvent.click(pill);
      expect(screen.getByRole('dialog', { name: 'Arrays sprint plan' })).toBeTruthy();

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Expand plan tray' }));
    });

    it('names the sheet header control for what it does: collapsing, not closing', () => {
      render(<PlanTray />);
      fireEvent.click(screen.getByRole('button', { name: 'Expand plan tray' }));
      fireEvent.click(screen.getByRole('button', { name: 'Collapse plan' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(stopRun).not.toHaveBeenCalled();
    });

    it('collapses the sheet after opening a problem from it', () => {
      render(<PlanTray />);
      fireEvent.click(screen.getByRole('button', { name: 'Expand plan tray' }));
      fireEvent.click(screen.getByRole('button', { name: 'Open Two sum' }));
      expect(openProblem).toHaveBeenCalledWith('two-sum');
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });
});
