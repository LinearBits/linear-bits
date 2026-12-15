// @vitest-environment happy-dom

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as tokenHooks from '@/hooks/useTokens';
import { resetSceneChoicesForTests } from '@/store/user-prefs/sceneChoicePrefs';
import { resetSceneNotesForTests } from '@/store/user-prefs/sceneNotesPrefs';
import { SCENE_BOOK_TOPICS } from './sceneBookData';
import { SceneBookContent } from './SceneBookContent';
import { SceneBookPage } from './SceneBookPage';
import { seedSceneBookVolumesForTests } from './sceneBookVolumeLoaders';
import type { SceneMotifId } from './sceneMotifs';

// The page publishes its chrome through the app header rather than rendering it.
const appHeader = vi.fn();

// Volumes come from the gated API now, and `requestTopic` throws on anything
// that is not a denial — so a 5xx or a dead connection reaches this component
// as a rejected load, exactly as modelled here.
const loaderState = vi.hoisted(() => ({ failVolume: false, emptyVolume: false }));
const billingHold = vi.hoisted(() => ({ signedIn: false, unread: false }));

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

vi.mock('./sceneBookVolumeLoaders', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./sceneBookVolumeLoaders')>();
  return {
    ...actual,
    loadSceneBookTopicEntries: (topicId: Parameters<typeof actual.loadSceneBookTopicEntries>[0]) =>
      loaderState.failVolume
        ? Promise.reject(new Error('chunk load failed'))
        : loaderState.emptyVolume
          ? Promise.resolve([])
          : actual.loadSceneBookTopicEntries(topicId),
  };
});

vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: (config: unknown) => appHeader(config),
}));

vi.mock('@/store/user-prefs/bookAppearancePrefs', () => ({
  useBookAppearancePrefs: () => [{ theme: 'paper', typeSize: 2 }],
}));

const entitlementsState = { allowed: true, loading: false };

vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    planId: 'pro',
    effectivePlanId: 'pro',
    subscriptionStatus: 'active',
    hasAdminAccess: false,
    isAdmin: false,
    catalog: [],
    billingEnabled: true,
    loading: entitlementsState.loading,
    entitlements: {},
    can: () => entitlementsState.allowed,
    minPlan: () => 'pro' as const,
    ensureCatalog: vi.fn(),
  }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ enterProfile: vi.fn() }),
}));

beforeEach(() => {
  entitlementsState.allowed = true;
  entitlementsState.loading = false;
  loaderState.failVolume = false;
  loaderState.emptyVolume = false;
  billingHold.signedIn = false;
  billingHold.unread = false;
  // The book keeps the open spread in the URL; start every test at the first one.
  window.history.replaceState(null, '', '/learn/scenes');
  localStorage.clear();
  resetSceneChoicesForTests();
  resetSceneNotesForTests();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SceneBookContent', () => {
  beforeEach(() => {
    seedSceneBookVolumesForTests(
      SCENE_BOOK_TOPICS.filter((topic) => topic.id === 'arrays' || topic.id === 'dp'),
    );
  });

  it('starts with the first two memory problems on facing pages', async () => {
    render(<SceneBookContent />);

    expect(
      await screen.findByRole('heading', { name: 'Coding problems in pictures' }),
    ).toBeTruthy();
    expect(await screen.findByText(/Browse every published scene for free/)).toBeTruthy();
    const firstPage = await screen.findByRole('region', { name: 'Unsorted Two Sum scene page' });
    const secondPage = await screen.findByRole('region', { name: 'Sorted Two Sum scene page' });
    expect(within(firstPage).queryByRole('figure')).toBeNull();
    expect(within(secondPage).queryByRole('figure')).toBeNull();
    expect(screen.queryAllByRole('button', { name: /^Choose / })).toHaveLength(0);
    expect(
      (await screen.findByRole('button', { name: 'Previous scene spread' })).hasAttribute(
        'disabled',
      ),
    ).toBe(true);
    expect(
      (await screen.findByRole('button', { name: 'Next scene spread' })).hasAttribute('disabled'),
    ).toBe(false);
    expect(await screen.findByText('1 / 21')).toBeTruthy();
  });

  it('skips a motif id this bundle does not know instead of blanking the book', async () => {
    const [arrays] = SCENE_BOOK_TOPICS.filter((topic) => topic.id === 'arrays');
    const [first, ...rest] = arrays!.entries;
    seedSceneBookVolumesForTests([
      {
        id: 'arrays',
        entries: [
          {
            ...first!,
            requiredMotifIds: [
              ...first!.requiredMotifIds,
              'motif-from-a-newer-export' as SceneMotifId,
            ],
          },
          ...rest,
        ],
      },
    ]);
    render(<SceneBookContent />);
    expect(await screen.findByRole('region', { name: 'Unsorted Two Sum scene page' })).toBeTruthy();
    expect(await screen.findByText('1 / 21')).toBeTruthy();
  });

  it('does not mention a token while the plan has not loaded', async () => {
    billingHold.signedIn = true;
    billingHold.unread = true;
    render(<SceneBookContent />);
    expect(await screen.findByText('Checking your plan…')).toBeTruthy();
    expect(screen.queryByText(/without spending a token/)).toBeNull();
  });

  it('ends a family on a single page rather than pairing across families', async () => {
    render(<SceneBookContent />);
    await screen.findByText('1 / 21');

    fireEvent.click(await screen.findByRole('button', { name: 'Next scene spread' }));

    // The lookup-gate family has three problems, so its last page stands alone.
    expect(
      await screen.findByRole('region', { name: 'Intersection of Two Sorted Arrays scene page' }),
    ).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'Empty scene page' })).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: /^Choose / })).toHaveLength(0);
    expect(await screen.findByText('2 / 21')).toBeTruthy();
    expect(await screen.findByText('Problem 3')).toBeTruthy();

    fireEvent.click(await screen.findByRole('button', { name: 'Next scene spread' }));
    expect(
      await screen.findByRole('region', { name: 'Merge Two Sorted Arrays scene page' }),
    ).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'Move Zeroes scene page' })).toBeTruthy();
    expect(await screen.findAllByRole('button', { name: /^Choose / })).toHaveLength(3);
    expect(
      (await screen.findByRole('button', { name: 'Previous scene spread' })).hasAttribute(
        'disabled',
      ),
    ).toBe(false);
    expect(
      (await screen.findByRole('button', { name: 'Next scene spread' })).hasAttribute('disabled'),
    ).toBe(false);
  });

  it('navigates spreads with arrow keys and clamps at the edges', async () => {
    render(<SceneBookContent />);

    const spread = await screen.findByLabelText('Scene Book spread 1 of 21');
    fireEvent.keyDown(spread, { key: 'ArrowRight' });
    expect(await screen.findByLabelText('Scene Book spread 2 of 21')).toBeTruthy();

    fireEvent.keyDown(await screen.findByLabelText('Scene Book spread 2 of 21'), {
      key: 'ArrowLeft',
    });
    expect(await screen.findByLabelText('Scene Book spread 1 of 21')).toBeTruthy();

    fireEvent.keyDown(await screen.findByLabelText('Scene Book spread 1 of 21'), {
      key: 'ArrowLeft',
    });
    expect(await screen.findByLabelText('Scene Book spread 1 of 21')).toBeTruthy();
  });

  it('leaves modified arrows to the browser', async () => {
    render(<SceneBookContent />);
    const spread = await screen.findByLabelText('Scene Book spread 1 of 21');
    // Alt+Arrow / Cmd+Arrow are history navigation: not cancelled, no page turn.
    expect(fireEvent.keyDown(spread, { key: 'ArrowRight', altKey: true })).toBe(true);
    expect(fireEvent.keyDown(spread, { key: 'ArrowRight', metaKey: true })).toBe(true);
    await act(async () => {});
    expect(screen.queryByLabelText('Scene Book spread 2 of 21')).toBeNull();
  });

  it('moves focus across the volume tabs without opening them', async () => {
    render(<SceneBookContent />);
    const spread = await screen.findByLabelText('Scene Book spread 1 of 21');
    const tabs = screen.getAllByRole('tab');
    const first = tabs[0]!;
    const second = tabs[1]!;
    expect(screen.getByRole('tabpanel')).toBe(spread);
    expect(first.getAttribute('aria-controls')).toBe(spread.id);
    expect(first.getAttribute('aria-selected')).toBe('true');
    expect(first.tabIndex).toBe(0);
    expect(second.tabIndex).toBe(-1);

    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(second);
    expect(first.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(second, { key: 'Home' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(tabs[tabs.length - 1]);
  });

  it('starts each turned spread at the top', async () => {
    render(<SceneBookContent />);
    const spread = await screen.findByLabelText('Scene Book spread 1 of 21');
    spread.scrollTop = 180;
    fireEvent.click(await screen.findByRole('button', { name: 'Next scene spread' }));
    expect(await screen.findByLabelText('Scene Book spread 2 of 21')).toBe(spread);
    expect(spread.scrollTop).toBe(0);
  });

  it('reaches the last spread of the volume and draws code-drawn scene art', async () => {
    const { container } = render(<SceneBookContent />);
    await screen.findByText('1 / 21');

    for (let spread = 1; spread < 21; spread += 1) {
      fireEvent.click(await screen.findByRole('button', { name: 'Next scene spread' }));
    }

    expect(await screen.findByText('21 / 21')).toBeTruthy();
    // The sorting algorithms close the memory palace; the sort-application
    // family rides after them, so the volume now ends past Heap Sort.
    expect(
      await screen.findByRole('region', { name: 'Sort Integers by The Power Value scene page' }),
    ).toBeTruthy();
    expect(
      (await screen.findByRole('button', { name: 'Next scene spread' })).hasAttribute('disabled'),
    ).toBe(true);
    expect(container.querySelectorAll('svg[data-scene-archetype]').length).toBeGreaterThan(0);
  });

  it('rolls the notes up across both leaves and remembers the choice', async () => {
    const first = render(<SceneBookContent />);
    await screen.findByText('1 / 21');
    for (let turn = 0; turn < 3; turn += 1)
      fireEvent.click(await screen.findByRole('button', { name: 'Next scene spread' }));
    const leftPage = await screen.findByRole('region', {
      name: 'Remove Duplicates in Place scene page',
    });
    expect(within(leftPage).getByText('Reusable scene code')).toBeTruthy();

    const toggles = await screen.findAllByRole('button', { name: 'Roll up the notes' });
    expect(toggles).toHaveLength(2);
    expect(toggles[0]!.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(toggles[0]!);

    // One click rolls the whole book — both leaves flip to the rolled scroll.
    const unrollToggles = await screen.findAllByRole('button', { name: 'Unroll the notes' });
    expect(unrollToggles).toHaveLength(2);
    expect(unrollToggles[0]!.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Roll up the notes' })).toBeNull();
    expect(leftPage.querySelector('.scene-book__columns')?.hasAttribute('data-notes-rolled')).toBe(
      true,
    );

    // The choice is a persisted pref, so a fresh mount opens rolled.
    first.unmount();
    render(<SceneBookContent />);
    await screen.findByRole('region', { name: 'Remove Duplicates in Place scene page' });
    expect(await screen.findAllByRole('button', { name: 'Unroll the notes' })).toHaveLength(2);

    fireEvent.click((await screen.findAllByRole('button', { name: 'Unroll the notes' }))[0]!);
    expect(await screen.findAllByRole('button', { name: 'Roll up the notes' })).toHaveLength(2);
  });

  it('shows the reusable visual vocabulary for every problem', async () => {
    render(<SceneBookContent />);

    const sorted = await screen.findByRole('region', { name: 'Sorted Two Sum scene page' });
    expect(within(sorted).getByText('Pointer penguins')).toBeTruthy();
    expect(within(sorted).getByText('Ordered path')).toBeTruthy();

    fireEvent.click(await screen.findByRole('button', { name: 'Next scene spread' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Next scene spread' }));
    const merge = await screen.findByRole('region', { name: 'Merge Two Sorted Arrays scene page' });
    expect(within(merge).getByText('Rear-loading crane')).toBeTruthy();
    expect(within(merge).getByText('Empty rear slots')).toBeTruthy();
    expect(within(merge).getByText('Guarded cargo')).toBeTruthy();
  });

  it('selects scene samples independently on each problem page', async () => {
    const arrays = SCENE_BOOK_TOPICS.find((topic) => topic.id === 'arrays')!;
    const leftEntry = arrays.entries.find(
      (entry) => entry.problem.id === 'prep-arrays-remove-duplicates-in-place',
    )!;
    const rightEntry = arrays.entries.find(
      (entry) => entry.problem.id === 'prep-arrays-reverse-array',
    )!;
    render(<SceneBookContent />);

    await screen.findByText('1 / 21');
    for (let turn = 0; turn < 3; turn += 1)
      fireEvent.click(await screen.findByRole('button', { name: 'Next scene spread' }));
    const left = await screen.findByRole('region', {
      name: 'Remove Duplicates in Place scene page',
    });
    const right = await screen.findByRole('region', { name: 'Reverse Array scene page' });
    const chosen = within(left).getByRole('button', {
      name: `Choose ${leftEntry.samples[1]!.title} for ${leftEntry.problem.title}`,
    });

    fireEvent.click(chosen);

    expect(chosen.getAttribute('aria-pressed')).toBe('true');
    expect(
      within(left)
        .getByRole('button', {
          name: `Choose ${leftEntry.samples[0]!.title} for ${leftEntry.problem.title}`,
        })
        .getAttribute('aria-pressed'),
    ).toBe('false');
    expect(
      within(right)
        .getByRole('button', {
          name: `Choose ${rightEntry.samples[0]!.title} for ${rightEntry.problem.title}`,
        })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('re-reads the wallet when a locked scene is chosen and the balance could not be read', async () => {
    const targetId = 'prep-arrays-move-all-zeros-to-end';
    const target = SCENE_BOOK_TOPICS.find((topic) => topic.id === 'arrays')!.entries.find(
      (entry) => entry.problem.id === targetId,
    )!;
    const lockedSample = target.samples[1]!;
    const topics = SCENE_BOOK_TOPICS.filter((topic) => topic.id === 'arrays').map((topic) => ({
      ...topic,
      entries: topic.entries.map((entry) => ({
        ...entry,
        samples: entry.samples.map((sample) =>
          entry.problem.id === targetId && sample.id === lockedSample.id
            ? { ...sample, locked: true as const }
            : sample,
        ),
      })),
    }));
    seedSceneBookVolumesForTests(
      topics as unknown as Parameters<typeof seedSceneBookVolumesForTests>[0],
    );
    const refresh = vi.fn(async () => undefined);
    vi.spyOn(tokenHooks, 'useTokens').mockReturnValue({
      identityResolved: true,
      ready: true,
      loading: false,
      errored: true,
      signedIn: true,
      available: false,
      unlimited: false,
      balance: 0,
      allowance: 1000,
      cap: 3000,
      periodEnd: null,
      costOf: () => 1,
      canAfford: () => false,
      isUnlocked: () => false,
      spend: async () => ({
        ok: false,
        reason: 'error',
        error: 'unread',
      }),
      refresh,
      noteCharged: async () => undefined,
    });

    render(<SceneBookContent />);
    await screen.findByText('1 / 21');
    for (let turn = 0; turn < 2; turn += 1)
      fireEvent.click(await screen.findByRole('button', { name: 'Next scene spread' }));
    const right = await screen.findByRole('region', { name: 'Move Zeroes scene page' });
    fireEvent.click(
      within(right).getByRole('button', {
        name: `${lockedSample.title} — token balance could not be read`,
      }),
    );
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('links each leaf back to its canonical Studio problem', async () => {
    render(<SceneBookContent />);

    const links = await screen.findAllByRole('link', { name: /Open problem/ });
    expect(links[0]?.getAttribute('href')).toContain('item=prep-arrays-two-sum');
    expect(links[1]?.getAttribute('href')).toContain('item=two-sum-sorted');

    fireEvent.click(await screen.findByRole('button', { name: 'Next scene spread' }));
    const soloLinks = await screen.findAllByRole('link', { name: /Open problem/ });
    expect(soloLinks).toHaveLength(1);
    expect(soloLinks[0]?.getAttribute('href')).toContain(
      'item=prep-arrays-find-intersection-of-two-sorted',
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Next scene spread' }));
    const nextLinks = await screen.findAllByRole('link', { name: /Open problem/ });
    expect(nextLinks[0]?.getAttribute('href')).toContain(
      'item=prep-arrays-merge-two-sorted-arrays',
    );
    expect(nextLinks[1]?.getAttribute('href')).toContain('item=prep-arrays-move-all-zeros-to-end');
  });

  it('drops the link on a spread no course ships', async () => {
    window.history.replaceState(null, '', '/learn/scenes#p/house-robber');
    render(<SceneBookContent />);

    // House Robber lives in the DP palace but in no course, and an unresolvable
    // ?item= silently opens some other lesson — so there must be no link at all.
    const leaf = await screen.findByRole('region', { name: 'House Robber scene page' });
    expect(within(leaf).queryByRole('link', { name: /Open problem/ })).toBeNull();
  });

  it('reports a volume whose chunk never arrives instead of loading forever', async () => {
    loaderState.failVolume = true;
    render(<SceneBookContent />);

    expect(
      await screen.findByText("Couldn't load this volume — pick any volume to retry"),
    ).toBeTruthy();
    expect(screen.queryByText('Loading volume')).toBeNull();
    expect(screen.queryByText('Loading…')).toBeNull();

    // Reselecting the failed volume's own tab retries it in place — no detour
    // through a different volume.
    loaderState.failVolume = false;
    fireEvent.click(screen.getByRole('tab', { name: 'Arrays' }));
    expect(await screen.findByText(/^Problems 1–2$/)).toBeTruthy();
  });

  it('retries a volume that came back closed from its own tab', async () => {
    loaderState.emptyVolume = true;
    render(<SceneBookContent />);

    expect(
      await screen.findByText("Couldn't load this volume — pick any volume to retry"),
    ).toBeTruthy();

    loaderState.emptyVolume = false;
    fireEvent.click(screen.getByRole('tab', { name: 'Arrays' }));
    expect(await screen.findByText(/^Problems 1–2$/)).toBeTruthy();
  });

  it('opens the catalog item a memory-palace spread stands for', async () => {
    window.history.replaceState(null, '', '/learn/scenes#p/coin-change');
    render(<SceneBookContent />);

    await screen.findByRole('region', { name: /Coin Change scene page/ });
    // `coin-change` names the DP palace record; the catalog ships imp-59-coin-change.
    const link = (await screen.findAllByRole('link', { name: /Open problem/ })).find((candidate) =>
      candidate.getAttribute('href')?.includes('coin-change'),
    );
    expect(link?.getAttribute('href')).toContain('item=imp-59-coin-change');
  });
});

describe('SceneBookPage', () => {
  it('opens the scene book without the problem_scenes entitlement', async () => {
    entitlementsState.allowed = false;
    seedSceneBookVolumesForTests(SCENE_BOOK_TOPICS.filter((topic) => topic.id === 'arrays'));
    render(<SceneBookPage />);

    expect(appHeader).toHaveBeenCalledWith({ title: 'Scene Book' });
    expect(await screen.findByRole('region', { name: 'Unsorted Two Sum scene page' })).toBeTruthy();
    expect(screen.queryByText('Problem scenes are a Pro feature')).toBeNull();
    expect(screen.queryByTestId('problem-scenes-gate-preview')).toBeNull();
  });
});
