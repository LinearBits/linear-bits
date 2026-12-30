// @vitest-environment happy-dom

import * as sceneRecallLoader from './sceneRecallLoader';
import type { ReactElement, ReactNode } from 'react';
import { fireEvent, render as rtlRender, screen, within } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
let testRuntime = createTestRuntime();
function render(ui: ReactElement) {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={testRuntime}>{children}</RuntimeProvider>
    ),
  });
}
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as tokenHooks from '@/hooks/useTokens';
import { readSceneChoice, resetSceneChoicesForTests } from '@/store/user-prefs/sceneChoicePrefs';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { MemorySceneRecallButton } from './MemorySceneRecall';
import type { SceneBookEntry, SceneSample, SceneSamples } from './sceneBookTypes';
import { SCENE_BOOK_TOPICS } from './sceneBookData';
import { loadSceneBookTopicEntries, seedSceneBookVolumesForTests } from './sceneBookVolumeLoaders';

const entitlementsState = { allowed: true, loading: false };
const billing = vi.hoisted(() => ({ includeMe: false, me: null as null, meError: false }));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', async () => {
  const actual = await vi.importActual<
    typeof import('@linearbits/shared/billing/EntitlementsProvider')
  >('@linearbits/shared/billing/EntitlementsProvider');
  return {
    ...actual,
    useOptionalEntitlements: () =>
      billing.includeMe
        ? { me: billing.me, meError: billing.meError }
        : actual.useOptionalEntitlements(),
  };
});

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

// The generated thumbnail map remains mocked for any painted test fixture.
vi.mock('@/content/_generated/sceneBookThumbnails', () => ({
  SCENE_BOOK_THUMBNAILS: new Proxy(
    {},
    { get: (_target, key) => (typeof key === 'string' ? `${key}#thumb` : undefined) },
  ),
}));

const PROBLEM_ID = 'prep-arrays-move-all-zeros-to-end';

async function arraysEntry(problemId: string) {
  const entries = await loadSceneBookTopicEntries('arrays', testRuntime);
  const entry = entries.find((candidate) => candidate.problem.id === problemId);
  if (!entry) throw new Error(`test problem is missing from the arrays volume: ${problemId}`);
  return entry;
}

beforeEach(() => {
  testRuntime.dispose();
  testRuntime = createTestRuntime();
  entitlementsState.allowed = true;
  entitlementsState.loading = false;
  billing.includeMe = false;
  billing.me = null;
  billing.meError = false;
  localStorage.clear();
  resetSceneChoicesForTests();
  // The per-problem recall memo sits ABOVE the volume cache and is what the
  // component reads. Seeding volumes alone left it holding the entry an earlier
  // test resolved, so a test that re-seeds a redacted volume would silently be
  // handed the unredacted one.
  sceneRecallLoader.clearAllSceneBookCaches(testRuntime);
  seedSceneBookVolumesForTests(
    SCENE_BOOK_TOPICS.filter((topic) => topic.id === 'arrays'),
    testRuntime,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Hover the trigger the way a mouse does — focus alone deliberately does not peek. */
function hoverTrigger(name = 'Memory scene for Move Zeroes') {
  fireEvent.pointerEnter(screen.getByRole('button', { name }), { pointerType: 'mouse' });
}

describe('MemorySceneRecallButton', () => {
  it('renders nothing when the Scene Book has no spread for the problem', () => {
    const { container } = render(
      <MemorySceneRecallButton problemId="not-a-real-problem" problemTitle="Nope" />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('keeps problem notes accessible when every scene illustration was selected for removal', async () => {
    const entry = await arraysEntry('prep-arrays-two-sum');
    expect(entry.samples).toHaveLength(0);
    render(
      <MemorySceneRecallButton problemId={entry.problem.id} problemTitle={entry.problem.title} />,
    );

    hoverTrigger(`Memory scene for ${entry.problem.title}`);
    expect(await screen.findByText(entry.problem.mnemonic)).toBeTruthy();
    expect(document.querySelector('.msr-peek__plate')).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: `Memory scene for ${entry.problem.title}` }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(entry.problem.steps[0]!)).toBeTruthy();
    expect(within(dialog).queryByRole('figure')).toBeNull();
    expect(within(dialog).queryByRole('link', { name: /Open in the Scene Book/ })).toBeNull();
  });

  it('peeks the scene for a guest when the book is open', async () => {
    entitlementsState.allowed = false;
    const entry = await arraysEntry(PROBLEM_ID);
    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);

    hoverTrigger();

    expect(await screen.findByText(entry.samples[0]!.title)).toBeTruthy();
    expect(screen.getByText(entry.problem.mnemonic)).toBeTruthy();
    expect(screen.queryByText('Memory scenes are Pro')).toBeNull();
  });

  it('peeks the chosen memory scene on hover', async () => {
    const entry = await arraysEntry(PROBLEM_ID);
    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);

    hoverTrigger();

    expect(await screen.findByText(entry.samples[0]!.title)).toBeTruthy();
    expect(screen.getByText(entry.problem.mnemonic)).toBeTruthy();
    expect(document.querySelector('.msr-peek__plate .msr-art--drawn')).toBeTruthy();
    expect(screen.getByText('Click the brain for the full scene')).toBeTruthy();
  });

  it('shows the drawn scene when its illustration remains', async () => {
    const entry = await arraysEntry(PROBLEM_ID);
    const sample = entry.samples[0]!;
    expect(sample.art.kind).toBe('drawn');
    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);

    hoverTrigger();

    expect(await screen.findByText(sample.title)).toBeTruthy();
    expect(document.querySelector('.msr-peek__plate .msr-art--drawn')).toBeTruthy();
  });

  it('does not re-arm the peek layout when the open-panel load lands the same entry', async () => {
    const entry = await arraysEntry(PROBLEM_ID);
    const addListener = vi.spyOn(window, 'addEventListener');
    try {
      render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);

      hoverTrigger();
      expect(await screen.findByText(entry.samples[0]!.title)).toBeTruthy();
      await new Promise((resolve) => setTimeout(resolve, 0));

      const resizeAdds = addListener.mock.calls.filter(([type]) => String(type) === 'resize');
      expect(resizeAdds).toHaveLength(1);
    } finally {
      addListener.mockRestore();
    }
  });

  it('lets Escape cancel a peek that is still inside the hover delay', async () => {
    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);

    hoverTrigger();
    // Still inside the 150ms hover intent window — nothing is on screen yet.
    fireEvent.keyDown(document, { key: 'Escape' });
    await new Promise((resolve) => setTimeout(resolve, 400));

    // Without arming, the pending timer would pop the peek open right after
    // the reader asked it not to.
    expect(screen.queryByText('Click the brain for the full scene')).toBeNull();
  });

  it('keeps the peek through a scroll that does not move', async () => {
    const entry = await arraysEntry(PROBLEM_ID);
    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);

    hoverTrigger();
    expect(await screen.findByText(entry.samples[0]!.title)).toBeTruthy();
    fireEvent.scroll(document);
    expect(screen.getByText(entry.samples[0]!.title)).toBeTruthy();

    const previous = Object.getOwnPropertyDescriptor(window, 'scrollY');
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => 64 });
    try {
      fireEvent.scroll(document);
      expect(screen.queryByText(entry.samples[0]!.title)).toBeNull();
    } finally {
      if (previous) Object.defineProperty(window, 'scrollY', previous);
      else Reflect.deleteProperty(window, 'scrollY');
    }
  });

  it('dismisses an open peek with Escape', async () => {
    const entry = await arraysEntry(PROBLEM_ID);
    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);

    hoverTrigger();
    expect(await screen.findByText(entry.samples[0]!.title)).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByText(entry.samples[0]!.title)).toBeNull();
  });

  it('does not peek when focus lands without a keyboard (dialog close, tap)', async () => {
    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);

    fireEvent.focus(screen.getByRole('button', { name: 'Memory scene for Move Zeroes' }));
    await new Promise((resolve) => setTimeout(resolve, 250));

    expect(screen.queryByText('Click the brain for the full scene')).toBeNull();
  });

  it('peeks the sample the learner picked in the Scene Book', async () => {
    const entry = await arraysEntry(PROBLEM_ID);
    const second = entry.samples[1]!;
    localStorage.setItem(STORAGE_KEYS.SCENE_CHOICES, JSON.stringify({ [PROBLEM_ID]: second.id }));
    resetSceneChoicesForTests();

    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);
    hoverTrigger();

    expect(await screen.findByText(second.title)).toBeTruthy();
  });

  it('drops a resolution for a problem the learner has already paged away from', async () => {
    const first = await arraysEntry(PROBLEM_ID);
    const second = await arraysEntry('prep-arrays-remove-duplicates-in-place');
    const view = render(
      <MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />,
    );
    hoverTrigger();
    expect(await screen.findByText(first.samples[0]!.title)).toBeTruthy();

    // The hosts swap problemId on a mounted instance (the pagers do exactly this).
    view.rerender(
      <MemorySceneRecallButton
        problemId="prep-arrays-remove-duplicates-in-place"
        problemTitle="Remove Duplicates in Place"
      />,
    );

    // The previous problem's scene must not survive the swap.
    expect(screen.queryByText(first.samples[0]!.title)).toBeNull();
    hoverTrigger('Memory scene for Remove Duplicates in Place');
    expect(await screen.findByText(second.samples[0]!.title)).toBeTruthy();
  });

  it('opens the full scene dialog on click and closes it again', async () => {
    const entry = await arraysEntry(PROBLEM_ID);
    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);

    fireEvent.click(screen.getByRole('button', { name: 'Memory scene for Move Zeroes' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Expand memory room' })).toBeTruthy();
    expect(await screen.findByText(entry.samples[0]!.story)).toBeTruthy();
    expect(screen.getByText(entry.problem.mnemonic)).toBeTruthy();
    expect(screen.getByText(entry.problem.steps[0]!)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Open in the Scene Book/ })).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Practice recall' }));
    expect(screen.queryByText(entry.problem.mnemonic)).toBeNull();
    expect(screen.queryByText(entry.problem.steps[0]!)).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reveal next step' }));
    expect(screen.getByText(entry.problem.steps[0]!)).toBeTruthy();
    expect(screen.queryByText(entry.problem.steps[1]!)).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Practice recall' }));
    expect(screen.getByText(entry.problem.mnemonic)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Close memory scene' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  /**
   * The dialog shell is lazy, and `panelRef` is handed to it. An accent effect
   * that only reads `panelRef.current` once would find null while the chunk is
   * still in flight and never re-run, so every scene would render in the
   * default palette instead of its authored one.
   */
  it('stamps the scene accent on the dialog panel', async () => {
    const entry = await arraysEntry(PROBLEM_ID);
    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);

    fireEvent.click(screen.getByRole('button', { name: 'Memory scene for Move Zeroes' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText(entry.samples[0]!.story);

    expect(entry.accent).toBeTruthy();
    expect(dialog.getAttribute('data-scene-accent')).toBe(entry.accent);
  });

  it('switches memory scenes from the Scene Book sample picker', async () => {
    const entry = await arraysEntry(PROBLEM_ID);
    const first = entry.samples[0]!;
    const second = entry.samples[1]!;
    const third = entry.samples[2]!;
    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);

    fireEvent.click(screen.getByRole('button', { name: 'Memory scene for Move Zeroes' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(first.story)).toBeTruthy();
    expect(within(dialog).getByText('Selected scene')).toBeTruthy();

    fireEvent.click(
      within(dialog).getByRole('button', {
        name: `Choose ${second.title} for ${entry.problem.title}`,
      }),
    );
    expect(await within(dialog).findByText(second.story)).toBeTruthy();
    expect(readSceneChoice(PROBLEM_ID)).toBe(second.id);

    fireEvent.click(
      within(dialog).getByRole('button', {
        name: `Choose ${first.title} for ${entry.problem.title}`,
      }),
    );
    expect(await within(dialog).findByText(first.story)).toBeTruthy();
    expect(readSceneChoice(PROBLEM_ID)).toBe(first.id);

    fireEvent.click(
      within(dialog).getByRole('button', {
        name: `Choose ${third.title} for ${entry.problem.title}`,
      }),
    );
    expect(await within(dialog).findByText(third.story)).toBeTruthy();
    expect(readSceneChoice(PROBLEM_ID)).toBe(third.id);
  });

  /**
   * A fully withheld spread — identity only. The panels now treat that as a
   * load failure, not a Pro wall: Scene Book is public, and a locked payload
   * is the defensive path if the service redacts again.
   */
  /** Keep a real sample in withheld-scene fixtures. */
  function nonEmpty(list: readonly SceneSample[]): SceneSamples {
    const [first, ...rest] = list;
    if (!first) throw new Error('a scene entry needs at least one plate');
    return [first, ...rest];
  }

  function withheldEntry(entry: SceneBookEntry): SceneBookEntry {
    return {
      ...entry,
      problem: {
        id: entry.problem.id,
        family: entry.problem.family,
        title: entry.problem.title,
        invariant: '',
        steps: [],
        mnemonic: '',
        pitfall: '',
        edgeCases: [],
        timeComplexity: '',
        spaceComplexity: '',
        locked: true,
      },
      samples: nonEmpty(
        entry.samples.map((sample) => ({
          id: sample.id,
          title: sample.title,
          trigger: '',
          story: '',
          art: { kind: 'drawn', spec: { archetype: 'rail', caption: '', values: [] } } as const,
          motifIds: [],
          locked: true as const,
        })),
      ),
    };
  }

  /** Re-seeds the arrays volume through `map`, and returns the authored entry. */
  async function reseedArrays(map: (entry: SceneBookEntry) => SceneBookEntry) {
    const entry = await arraysEntry(PROBLEM_ID);
    const arrays = SCENE_BOOK_TOPICS.find((topic) => topic.id === 'arrays')!;
    sceneRecallLoader.clearAllSceneBookCaches(testRuntime);
    seedSceneBookVolumesForTests(
      [
        {
          ...arrays,
          entries: arrays.entries.map((candidate) =>
            candidate.problem.id === PROBLEM_ID ? map(candidate) : candidate,
          ),
        },
      ],
      testRuntime,
    );
    return entry;
  }

  it('shows a load failure instead of scene copy for a withheld spread', async () => {
    const entry = await reseedArrays(withheldEntry);
    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);

    hoverTrigger();

    expect(await screen.findByText('This scene could not be loaded.')).toBeTruthy();
    expect(screen.queryByText('Memory scenes are Pro')).toBeNull();
    expect(screen.queryByText(entry.samples[0]!.title)).toBeNull();
    expect(screen.queryByText(entry.problem.mnemonic)).toBeNull();
  });

  it('keeps a withheld dialog free of authored scene copy', async () => {
    const entry = await reseedArrays(withheldEntry);
    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);

    fireEvent.click(screen.getByRole('button', { name: 'Memory scene for Move Zeroes' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Memory scene')).toBeTruthy();
    // The shell opens before the withheld entry resolves. Waiting on the
    // failure copy avoids asserting against the loading body.
    expect(await within(dialog).findByText('This scene could not be loaded.')).toBeTruthy();
    expect(within(dialog).queryByText(entry.method)).toBeNull();
    expect(within(dialog).queryByText(entry.eyebrow)).toBeNull();
    expect(within(dialog).queryByText(entry.samples[0]!.story)).toBeNull();
  });

  /**
   * A leftover redacted tail still stays in the picker so the reader can see
   * the plate exists. Choosing it must not record a locked scene.
   */
  it('opens a member on their one readable plate and labels the rest', async () => {
    const entry = await reseedArrays((source) => ({
      ...source,
      // The member allowance: the first plate stands, the tail is withheld.
      samples: nonEmpty(
        source.samples.map((sample, index) =>
          index === 0 ? sample : withheldEntry(source).samples[index]!,
        ),
      ),
    }));

    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);
    fireEvent.click(screen.getByRole('button', { name: 'Memory scene for Move Zeroes' }));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(entry.samples[0]!.story)).toBeTruthy();
    const locked = within(dialog).getByRole('button', {
      name: `${entry.samples[1]!.title} is locked — unlock it to choose this scene`,
    });
    expect(locked).toBeTruthy();

    // Clicking it must not switch the plate or record a choice the reader
    // cannot read — it asks instead.
    fireEvent.click(locked);
    expect(within(dialog).queryByText(entry.samples[1]!.story)).toBeNull();
    expect(readSceneChoice(PROBLEM_ID)).toBeUndefined();
  });

  it('re-reads the wallet when a locked scene is chosen and the balance could not be read', async () => {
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
      spend: async () => ({ ok: false, reason: 'error', error: 'unread' }),
      refresh,
      noteCharged: async () => undefined,
    });
    const entry = await reseedArrays((source) => ({
      ...source,
      samples: nonEmpty(
        source.samples.map((sample, index) =>
          index === 0 ? sample : withheldEntry(source).samples[index]!,
        ),
      ),
    }));

    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);
    fireEvent.click(screen.getByRole('button', { name: 'Memory scene for Move Zeroes' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(
      await within(dialog).findByRole('button', {
        name: `${entry.samples[1]!.title} — token balance could not be read`,
      }),
    );
    expect(refresh).toHaveBeenCalled();
    expect(readSceneChoice(PROBLEM_ID)).toBeUndefined();
  });

  it('does not offer an unlock while the plan has not loaded', async () => {
    billing.includeMe = true;
    vi.spyOn(tokenHooks, 'useTokens').mockReturnValue({
      identityResolved: true,
      ready: true,
      loading: false,
      errored: false,
      signedIn: true,
      available: true,
      unlimited: false,
      balance: 1000,
      allowance: 1000,
      cap: 3000,
      periodEnd: null,
      costOf: () => 1,
      canAfford: () => true,
      isUnlocked: () => false,
      spend: async () => ({ ok: false, reason: 'pending', error: 'checking' }),
      refresh: async () => undefined,
      noteCharged: async () => undefined,
    });
    const entry = await reseedArrays((source) => ({
      ...source,
      samples: nonEmpty(
        source.samples.map((sample, index) =>
          index === 0 ? sample : withheldEntry(source).samples[index]!,
        ),
      ),
    }));

    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);
    fireEvent.click(screen.getByRole('button', { name: 'Memory scene for Move Zeroes' }));
    const dialog = await screen.findByRole('dialog');
    const locked = await within(dialog).findByRole('button', {
      name: `${entry.samples[1]!.title} is locked — checking your plan`,
    });
    fireEvent.click(locked);
    expect(readSceneChoice(PROBLEM_ID)).toBeUndefined();
    expect(within(dialog).queryByText(/Unlock with/)).toBeNull();
  });

  it('does not offer an unlock when the plan could not be read', async () => {
    billing.includeMe = true;
    billing.meError = true;
    vi.spyOn(tokenHooks, 'useTokens').mockReturnValue({
      identityResolved: true,
      ready: true,
      loading: false,
      errored: false,
      signedIn: true,
      available: true,
      unlimited: false,
      balance: 1000,
      allowance: 1000,
      cap: 3000,
      periodEnd: null,
      costOf: () => 1,
      canAfford: () => true,
      isUnlocked: () => false,
      spend: async () => ({ ok: true, balance: 999, alreadyUnlocked: false, unlimited: false }),
      refresh: async () => undefined,
      noteCharged: async () => undefined,
    });
    const entry = await reseedArrays((source) => ({
      ...source,
      samples: nonEmpty(
        source.samples.map((sample, index) =>
          index === 0 ? sample : withheldEntry(source).samples[index]!,
        ),
      ),
    }));

    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);
    fireEvent.click(screen.getByRole('button', { name: 'Memory scene for Move Zeroes' }));
    const dialog = await screen.findByRole('dialog');
    const locked = await within(dialog).findByRole('button', {
      name: `${entry.samples[1]!.title} is locked — plan could not be confirmed`,
    });
    fireEvent.click(locked);
    expect(readSceneChoice(PROBLEM_ID)).toBeUndefined();
    expect(within(dialog).queryByText(/unlock it|1 token/i)).toBeNull();
  });

  it('says so when the scene could not be fetched', async () => {
    vi.spyOn(sceneRecallLoader, 'loadSceneBookEntry').mockRejectedValue(new Error('offline'));
    render(<MemorySceneRecallButton problemId={PROBLEM_ID} problemTitle="Move Zeroes" />);
    hoverTrigger();
    await screen.findByText('This scene could not be loaded.');
  });
});
