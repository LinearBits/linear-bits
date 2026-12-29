/** @vitest-environment happy-dom */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Item } from '@/content';
import { staticCatalog as realStaticCatalog } from '@/content';
import { authoringCatalog as staticCatalog } from '@/plugins/authoringCatalog.testSupport';
import { UNSORTED_TWO_SUM_ID } from '@/content/unsortedTwoSumMemory';
import {
  PracticeAccessContext,
  type CatalogItemAccessState,
} from '@/surfaces/learning/learn/premium/practiceAccess';
import { SCENE_BOOK_TOPICS } from '@/surfaces/learning/learn/scenes/sceneBookData';
import { listFocusables } from '@linearbits/shared/ui/focusable';
import { CodeStudioContentContext } from '@/surfaces/learning/learn/studio/hooks/codeStudioContextStore';
import { seedSceneBookVolumesForTests } from '@/surfaces/learning/learn/scenes/sceneBookVolumeLoaders';
import { loadProblemStudioMemory } from './problemStudioMemory';
import { buildProblemMemoryWidgets } from './aside-widgets/ProblemMemoryWidgets';
import { IllustrationPhotoGallery } from './IllustrationPhotoGallery';
import { pagePath } from '@/lib/navigation/appRoute';
import { IDEA_BOARD_INBOX_KEY, registerIdeaBoardReceiver } from '@/lib/navigation/ideaBoardInbox';
import {
  clearPendingCanvasAddition,
  peekPendingCanvasAddition,
} from '@/store/canvas/pendingProblemDrop';
import { WorkspaceNavigationContext } from '@/store/workspace/workspaceContextStore';
import type { WorkspaceNavigationCtx } from '@/store/workspace/workspaceContextTypes';
import { ProblemAnimationDialog } from './ProblemAnimationDialog';
import { ProblemAnimationOpenButton } from './ProblemAnimationOpenButton';
import { listProblemAnimations } from '@/content/problemAnimations';

const billing = vi.hoisted(() => ({
  meError: false,
  includeMe: false,
  me: null as null,
  refresh: vi.fn(async () => undefined),
}));
const flagsOff = vi.hoisted(() => new Set<string>());
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return { ...actual, useFeatureFlag: (key: string) => !flagsOff.has(key) };
});
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billing.includeMe
      ? { meError: billing.meError, me: billing.me, refresh: billing.refresh }
      : { meError: billing.meError, refresh: billing.refresh },
}));

const accessPrompt = vi.hoisted(() => ({
  promptLockedAccess: vi.fn(),
  reloadWallet: vi.fn(async () => undefined),
  planLabel: 'Pro',
  offer: {
    ask: 'sign-in' as 'sign-in' | 'token' | 'plan',
    cost: null as number | null,
    balance: 0,
    target: null as null | { action: string; targetKind: string; targetId: string },
  },
}));
const flowCss = vi.hoisted(() => ({ load: vi.fn(() => Promise.resolve()) }));
const keyedAccess = vi.hoisted(() => ({
  current: { state: 'open' } as CatalogItemAccessState,
  itemIds: [] as string[],
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async () => {
  const actual = await vi.importActual<
    typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')
  >('@/surfaces/learning/learn/premium/CatalogItemGate');
  return {
    ...actual,
    useCatalogItemAccess: (itemId: string) => {
      keyedAccess.itemIds.push(itemId);
      return keyedAccess.current;
    },
  };
});

vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => accessPrompt,
}));

// Provider-less, a signed-in useEntitlements() loads the billing catalog itself.
const canvasPlan = vi.hoisted(() => ({ locked: false, prompt: vi.fn() }));
vi.mock('@/surfaces/learning/learn/premium/featurePlanAccess', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/featurePlanAccess')>()),
  useFeaturePlanPrompt: () => ({
    locked: canvasPlan.locked,
    prompt: canvasPlan.prompt,
    planName: 'Pro',
  }),
}));

const pluginLoad = vi.hoisted(() => {
  const plugins = new Map<string, any>();
  function pluginFor(id: string) {
    const cached = plugins.get(id);
    if (cached) return cached;
    const plugin = {
      meta: {
        id,
        title: id,
        static: false,
        designHybrid: id === 'hybrid-anim',
        timeComplexity: 'O(log n)',
        summary: 'Halve the window each step.',
      },
      // Keys the runner-verified filter recognises for `binary-search`, so the
      // code column resolves exactly as it does in the app.
      code: { text: 'func search() int { return -1 }\n', lang: 'go', file: 'solution.go' },
      extraCode: [
        {
          text: `class Solution {
    int search(int[] nums, int target) {
        int lo = 0;
        int hi = nums.length - 1;
        while (lo <= hi) {
            int mid = lo + (hi - lo) / 2;
            if (nums[mid] == target) return mid;
            if (nums[mid] < target) lo = mid + 1;
            else hi = mid - 1;
        }
        return -1;
    }
}
`,
          lang: 'java',
          file: 'solution.java',
        },
      ],
      inputs: [{ id: 'sample', label: 'Sample', value: { n: 1 } }],
      record: () => [
        {
          move: { type: 'start', caption: 'Start', note: '', tone: 'neutral' },
          state: { n: 1 },
        },
        {
          move: { type: 'done', caption: 'Done', note: '', tone: 'good' },
          state: { n: 2 },
        },
      ],
      View: () => <div data-testid={`anim-view-${id}`}>view:{id}</div>,
    };
    plugins.set(id, plugin);
    return plugin;
  }
  return {
    loading: false,
    error: null as string | null,
    lastId: '' as string,
    pluginFor,
  };
});

vi.mock('@/styles/ensureWorkspaceCss', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/styles/ensureWorkspaceCss')>()),
  ensureReactFlowCssLoaded: flowCss.load,
}));

vi.mock('@/surfaces/learning/learn/studio/components/typealong/useMemoryRoomNotes', () => ({
  useMemoryRoomNotes: () => undefined,
}));

vi.mock('@/hooks/useWorkspacePlugin', () => ({
  useWorkspacePlugin: (id: string | undefined) => {
    pluginLoad.lastId = id ?? '';
    return {
      plugin: id ? pluginLoad.pluginFor(id) : undefined,
      pluginLoading: pluginLoad.loading,
      pluginError: pluginLoad.error,
    };
  },
}));

vi.mock('@/surfaces/learning/panels/visualize/VizPanelBody', () => ({
  VizPanelBody: ({
    stretchStage,
    maxFitUpscale,
    fitPad,
    showDeltaStrip,
  }: {
    stretchStage?: boolean;
    maxFitUpscale?: number;
    fitPad?: number;
    showDeltaStrip?: boolean;
  }) => {
    const id = pluginLoad.lastId || 'unknown';
    return (
      <div
        data-testid="viz-panel"
        data-stretch-stage={String(stretchStage)}
        data-max-fit-upscale={String(maxFitUpscale)}
        data-fit-pad={String(fitPad)}
        data-show-delta-strip={String(showDeltaStrip)}
      >
        viz:{id}
      </div>
    );
  },
}));

const animProblem = vi.hoisted(() => ({
  id: 'binary-search',
  solutions: [
    {
      language: 'go',
      file: 'solution.go',
      code: 'func search() int { return -1 }\n',
      role: 'primary',
      isPrimary: true,
    },
    {
      language: 'java',
      file: 'solution.java',
      code: 'class Solution { int search() { return -1; } }\n',
      role: 'primary',
    },
    {
      language: 'python',
      file: 'solution.py',
      code: 'def search():\n    return -1\n',
      role: 'primary',
    },
    {
      language: 'java',
      file: 'variants/half-open-lower-bound.java',
      code: 'class Solution { int lowerBound() { return 0; } }\n',
      approachId: 'half-open-lower-bound',
      approachLabel: 'Half-open lower bound',
      methodTimeComplexity: 'O(log n) half-open',
    },
  ],
}));
const alternateReplay = vi.hoisted(() => ({ listed: false }));
const recursiveAnimProblem = vi.hoisted(() => ({
  id: 'binary-search-recursive',
  solutions: [
    {
      language: 'go',
      file: 'solution.go',
      code: 'func searchRecursive() int { return -1 }\n',
      role: 'primary',
      isPrimary: true,
    },
  ],
}));

const animAuth = vi.hoisted(() => ({
  auth: null as { userId: string | null; isAnonymous: boolean } | null,
}));
const pullProblemSolutionsMock = vi.hoisted(() => vi.fn());
vi.mock('@/platform/session/authContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/session/authContext')>()),
  useAuthOptional: () => animAuth.auth,
}));

vi.mock('@/platform/api/contentApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/contentApi')>()),
  pullContentProblem: (id: string) =>
    Promise.resolve(id === recursiveAnimProblem.id ? recursiveAnimProblem : animProblem),
  pullContentProblemBrief: (id: string) =>
    Promise.resolve(id === recursiveAnimProblem.id ? recursiveAnimProblem : animProblem),
  pullContentProblemResult: (id: string) =>
    Promise.resolve({
      ok: true as const,
      status: 200,
      data: id === recursiveAnimProblem.id ? recursiveAnimProblem : animProblem,
    }),
  pullProblemSolutions: (...args: unknown[]) => pullProblemSolutionsMock(...args),
}));

vi.mock('@/store/workspace', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/workspace')>()),
  useWorkspaceChrome: () => ({ setTracePreviewOpen: () => {} }),
}));

vi.mock('@/core/registry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/registry')>();
  return {
    ...actual,
    getProblemAnimations: (problemId: string) => {
      if (problemId === 'binary-search' || problemId === 'multi-anim') {
        return [
          {
            id: 'binary-search',
            title: 'Binary search',
            variant: 'Iterative',
            difficulty: 'easy',
            tags: [],
            summary: '',
            tier: 'curated',
          },
          {
            id: 'binary-search-recursive',
            title: 'Binary search recursive',
            variant: 'Recursive',
            difficulty: 'easy',
            tags: [],
            summary: '',
            tier: 'curated',
          },
          ...(alternateReplay.listed
            ? [
                {
                  id: 'binary-search--half-open-lower-bound',
                  title: 'Binary search',
                  variant: 'Half-open lower bound',
                  difficulty: 'easy',
                  tags: [],
                  summary: '',
                  tier: 'prep',
                },
              ]
            : []),
        ];
      }
      if (problemId === 'demo-anim') {
        return [
          {
            id: 'demo-anim',
            title: 'Demo',
            difficulty: 'easy',
            tags: [],
            summary: '',
            tier: 'curated',
          },
        ];
      }
      if (problemId === 'hybrid-anim') {
        return [
          {
            id: 'hybrid-anim',
            title: 'Hybrid animation',
            difficulty: 'easy',
            tags: [],
            summary: '',
            tier: 'curated',
          },
        ];
      }
      if (problemId === 'no-plugin-item') return [];
      return actual.getProblemAnimations(problemId);
    },
  };
});

function problemItem(id: string, pluginId = id): Item {
  return {
    id,
    pluginId,
    kind: 'problem',
    title: id,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'algorithms',
    topicId: 'arrays',
    curriculumRole: 'practice',
    requiredForCompletion: false,
    skillIds: [],
    learningObjectives: [],
    contentVersion: '1',
  };
}

function seedScenes(): void {
  seedSceneBookVolumesForTests(
    SCENE_BOOK_TOPICS.filter((topic) => ['arrays', 'binary-search'].includes(topic.id)),
  );
}

describe('ProblemAnimationDialog', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/learn/studio');
    pluginLoad.loading = false;
    pluginLoad.error = null;
    pluginLoad.lastId = '';
    keyedAccess.current = { state: 'open' };
    keyedAccess.itemIds = [];
    accessPrompt.promptLockedAccess.mockReset();
    accessPrompt.offer = { ask: 'sign-in', cost: null, balance: 0, target: null };
    billing.meError = false;
    billing.includeMe = false;
    billing.me = null;
    billing.refresh.mockClear();
    seedScenes();
    clearPendingCanvasAddition();
    flagsOff.clear();
    canvasPlan.locked = false;
    canvasPlan.prompt.mockClear();
  });

  it('lists animations for a known problem and none for an empty plugin', () => {
    const twoSum = problemItem(UNSORTED_TWO_SUM_ID);
    expect(listProblemAnimations(twoSum).length).toBeGreaterThan(0);
    expect(listProblemAnimations(problemItem('no-plugin-item', 'no-plugin-item'))).toEqual([]);
  });

  it('paints a loading state before recording replay frames', async () => {
    const item = problemItem('binary-search');
    const record = vi.spyOn(pluginLoad.pluginFor(item.id), 'record');
    try {
      render(
        <ProblemAnimationDialog
          item={item}
          animations={[{ id: item.id, title: 'Binary search' }]}
          onClose={() => {}}
        />,
      );

      expect(screen.getByText('Loading animation…')).toBeTruthy();
      expect(record).not.toHaveBeenCalled();
      expect(await screen.findByText('Start')).toBeTruthy();
      expect(record).toHaveBeenCalled();
    } finally {
      record.mockRestore();
    }
  });

  it('replays the example input picked from the input dropdown', async () => {
    const item = problemItem('demo-anim');
    const plugin = pluginLoad.pluginFor(item.id);
    const original = { inputs: plugin.inputs, record: plugin.record };
    plugin.inputs = [
      { id: 'small', label: '[1,2]', value: { n: 2 } },
      { id: 'large', label: '[1,2,3,4,5]', value: { n: 5 } },
    ];
    plugin.record = ({ n }: { n: number }) =>
      Array.from({ length: n }, (_, step) => ({
        move: { type: 'step', caption: `n=${n} step ${step}`, note: '', tone: 'neutral' },
        state: { n },
      }));
    try {
      render(
        <ProblemAnimationDialog
          item={item}
          animations={[{ id: item.id, title: 'Demo' }]}
          onClose={() => {}}
        />,
      );

      const select = (await screen.findByRole('combobox', {
        name: 'Example input',
      })) as HTMLSelectElement;
      expect(select.value).toBe('small');
      expect([...select.options].map((option) => option.textContent)).toEqual([
        '[1,2]',
        '[1,2,3,4,5]',
      ]);
      expect(screen.getByText('n=2 step 0')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
      await waitFor(() => expect(screen.getByText('step 1 / 1')).toBeTruthy());

      fireEvent.change(select, { target: { value: 'large' } });

      expect(await screen.findByText('n=5 step 0')).toBeTruthy();
      expect(screen.getByText('step 0 / 4')).toBeTruthy();
      // The dropdown stays mounted while the new input records.
      expect(screen.getByRole('combobox', { name: 'Example input' })).toBe(select);
      expect(select.value).toBe('large');
    } finally {
      Object.assign(plugin, original);
    }
  });

  it('hides the input dropdown for a single-input replay', async () => {
    const item = problemItem('binary-search');
    render(
      <ProblemAnimationDialog
        item={item}
        animations={[{ id: item.id, title: 'Binary search' }]}
        onClose={() => {}}
      />,
    );
    expect(await screen.findByText('Start')).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: 'Example input' })).toBeNull();
  });

  it('pins the open animation onto the collaborative board through the board inbox', () => {
    const item = problemItem('binary-search');
    const enterCanvas = vi.fn();
    const onClose = vi.fn();
    localStorage.removeItem(IDEA_BOARD_INBOX_KEY);
    render(
      <WorkspaceNavigationContext.Provider
        value={{ enterCanvas } as unknown as WorkspaceNavigationCtx}
      >
        <ProblemAnimationDialog
          item={item}
          animations={[{ id: item.id, title: 'Binary search' }]}
          onClose={onClose}
        />
      </WorkspaceNavigationContext.Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Pin Animation to Collaborative Canvas' }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(enterCanvas).toHaveBeenCalledOnce();
    expect(peekPendingCanvasAddition()).toBeNull();
    const inbox = JSON.parse(localStorage.getItem(IDEA_BOARD_INBOX_KEY) ?? '[]') as {
      ref: unknown;
    }[];
    expect(inbox.map((entry) => entry.ref)).toEqual([
      { kind: 'animation', id: item.id, animationId: item.id, title: undefined },
    ]);
    localStorage.removeItem(IDEA_BOARD_INBOX_KEY);
  });

  it('asks for the canvas plan instead of pinning while boards are locked', () => {
    const item = problemItem('binary-search');
    const enterCanvas = vi.fn();
    const onClose = vi.fn();
    canvasPlan.locked = true;
    localStorage.removeItem(IDEA_BOARD_INBOX_KEY);
    try {
      render(
        <WorkspaceNavigationContext.Provider
          value={{ enterCanvas } as unknown as WorkspaceNavigationCtx}
        >
          <ProblemAnimationDialog
            item={item}
            animations={[{ id: item.id, title: 'Binary search' }]}
            onClose={onClose}
          />
        </WorkspaceNavigationContext.Provider>,
      );
      const pin = screen.getByRole('button', {
        name: 'Pin Animation to Collaborative Canvas (locked)',
      });
      // The pin keeps its own layers icon and carries the corner lock.
      expect(pin.querySelector('svg.lucide-layers')).toBeTruthy();
      expect(pin.querySelector('[data-pro-lock="lock"]')).toBeTruthy();
      expect((pin as HTMLButtonElement).disabled).toBe(false);
      fireEvent.click(pin);
      expect(canvasPlan.prompt).toHaveBeenCalledOnce();
      expect(onClose).not.toHaveBeenCalled();
      expect(enterCanvas).not.toHaveBeenCalled();
      expect(localStorage.getItem(IDEA_BOARD_INBOX_KEY)).toBeNull();
    } finally {
      canvasPlan.locked = false;
    }
  });

  it('offers Pin to Board only while the interview board is switched on', () => {
    const item = problemItem('binary-search');
    const dialog = (
      <ProblemAnimationDialog
        item={item}
        animations={[{ id: item.id, title: 'Binary search' }]}
        onClose={() => {}}
      />
    );
    const pin = { name: 'Pin Animation to Collaborative Canvas' };
    const on = render(dialog);
    expect(screen.getByRole('button', pin)).toBeTruthy();
    on.unmount();

    flagsOff.add('interview_canvas');
    render(dialog);
    expect(screen.queryByRole('button', pin)).toBeNull();
  });

  it('hands the animation straight to a board open in this tab and stays put', () => {
    const item = problemItem('binary-search');
    const enterCanvas = vi.fn();
    const receiver = vi.fn(() => true);
    const unregister = registerIdeaBoardReceiver(receiver);
    try {
      render(
        <WorkspaceNavigationContext.Provider
          value={{ enterCanvas } as unknown as WorkspaceNavigationCtx}
        >
          <ProblemAnimationDialog
            item={item}
            animations={[{ id: item.id, title: 'Binary search' }]}
            onClose={() => {}}
          />
        </WorkspaceNavigationContext.Provider>,
      );
      fireEvent.click(
        screen.getByRole('button', { name: 'Pin Animation to Collaborative Canvas' }),
      );
      expect(receiver).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'animation', id: item.id }),
      );
      expect(enterCanvas).not.toHaveBeenCalled();
    } finally {
      unregister();
    }
  });

  it('opens the collaborative canvas when pinning without workspace navigation', () => {
    const item = problemItem('binary-search');
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
    try {
      render(
        <ProblemAnimationDialog
          item={item}
          animations={[{ id: item.id, title: 'Binary search' }]}
          onClose={() => {}}
        />,
      );

      fireEvent.click(
        screen.getByRole('button', { name: 'Pin Animation to Collaborative Canvas' }),
      );

      expect(assign).toHaveBeenCalledWith(`${pagePath('interview')}?view=ideas`);
      expect(localStorage.getItem(IDEA_BOARD_INBOX_KEY)).toContain('"animation"');
    } finally {
      assign.mockRestore();
      localStorage.removeItem(IDEA_BOARD_INBOX_KEY);
    }
  });

  it('opens the existing animation widgets and closes on Escape', async () => {
    const item = problemItem('demo-anim');
    render(<ProblemAnimationOpenButton item={item} preferredInput={{ n: 1 }} />);

    const trigger = screen.getByRole('button', { name: /show animation/i });
    expect(trigger.querySelector('svg')?.classList.contains('lucide-film')).toBe(true);
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('status').textContent).toBe('Loading animation…');
    const dialog = await screen.findByRole('dialog', { name: 'demo-anim' });
    const vizPanel = await screen.findByTestId('viz-panel');
    expect(dialog.querySelector('.anim-replay')).toBeTruthy();
    expect(vizPanel.textContent).toContain('viz:demo-anim');
    expect(vizPanel.getAttribute('data-stretch-stage')).toBe('false');
    expect(vizPanel.getAttribute('data-max-fit-upscale')).toBe('2.5');
    expect(vizPanel.getAttribute('data-fit-pad')).toBe('6');
    expect(vizPanel.getAttribute('data-show-delta-strip')).toBe('false');
    expect(screen.getByRole('button', { name: 'Previous step' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(screen.getByRole('button', { name: 'Play replay' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restart replay' }).hasAttribute('disabled')).toBe(
      true,
    );
    // Frame 0 is the setup the walk starts from, so the readout counts moves.
    expect(screen.getByText('step 0 / 1')).toBeTruthy();
    expect(screen.getByText('Start')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
    expect(screen.getByText('step 1 / 1')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next step' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: 'Restart replay' }).hasAttribute('disabled')).toBe(
      false,
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'demo-anim' })).toBeNull();
    });
  });

  it('reopens the replay a refreshed URL names and drops it from the URL on close', async () => {
    window.history.replaceState(null, '', '/learn/studio?item=demo-anim&anim=demo-anim');
    render(<ProblemAnimationOpenButton item={problemItem('demo-anim')} />);
    await screen.findByRole('dialog', { name: 'demo-anim' });

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(window.location.search).toBe('?item=demo-anim');
  });

  it('closes a replay that fails to render instead of taking the panel down', async () => {
    window.history.replaceState(null, '', '/learn/studio?item=demo-anim&anim=demo-anim');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const pluginFor = vi.spyOn(pluginLoad, 'pluginFor').mockImplementation(() => {
      throw new Error('replay chunk failed');
    });
    try {
      render(<ProblemAnimationOpenButton item={problemItem('demo-anim')} />);
      await waitFor(() => expect(window.location.search).toBe('?item=demo-anim'));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByRole('button', { name: /show animation/i })).toBeTruthy();
    } finally {
      pluginFor.mockRestore();
      error.mockRestore();
    }
  });

  it('closes an open replay when navigation selects another problem', async () => {
    const view = render(<ProblemAnimationOpenButton item={problemItem('demo-anim')} />);
    fireEvent.click(screen.getByRole('button', { name: /show animation/i }));
    await screen.findByRole('dialog', { name: 'demo-anim' });

    view.rerender(<ProblemAnimationOpenButton item={problemItem('binary-search')} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(new URLSearchParams(window.location.search).get('anim')).toBeNull();
    expect(
      screen.getByRole('button', { name: /show animation/i }).getAttribute('aria-expanded'),
    ).toBe('false');
  });

  it('paginates across problems inside the open dialog without closing it', async () => {
    const startItem =
      realStaticCatalog.getItem('prep-arrays-max-profit-selling-stocks') ??
      problemItem('prep-arrays-max-profit-selling-stocks');
    const view = render(<ProblemAnimationOpenButton item={startItem} />);

    fireEvent.click(screen.getByRole('button', { name: /show animation/i }));
    const dialog = await screen.findByRole('dialog', { name: startItem.title });
    const pager = dialog.querySelector('.problem-animation-dialog__pager');
    expect(pager).toBeTruthy();

    const nextBtn = screen.getByRole('button', { name: /^Next:/i });
    const nextTitle = nextBtn
      .getAttribute('aria-label')
      ?.replace(/^Next:\s*/, '')
      .replace(/\s*\(→\)$/, '')
      .trim();
    expect(nextTitle).toBeTruthy();

    fireEvent.click(nextBtn);
    expect(await screen.findByRole('dialog', { name: nextTitle! })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: /show animation/i }).getAttribute('aria-expanded'),
    ).toBe('true');

    const prevBtn = screen.getByRole('button', {
      name: new RegExp(
        `^Previous:.*${startItem.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`,
        'i',
      ),
    });
    fireEvent.click(prevBtn);
    expect(await screen.findByRole('dialog', { name: startItem.title })).toBeTruthy();

    // If the host also syncs its item prop to the paged problem, the dialog stays open.
    fireEvent.click(screen.getByRole('button', { name: /^Next:/i }));
    const nextItem = realStaticCatalog.items.find((entry) => entry.title === nextTitle);
    if (nextItem) {
      view.rerender(<ProblemAnimationOpenButton item={nextItem} />);
      expect(await screen.findByRole('dialog', { name: nextItem.title })).toBeTruthy();
      expect(
        screen.getByRole('button', { name: /show animation/i }).getAttribute('aria-expanded'),
      ).toBe('true');
    }

    // Keyboard pagination steps problems when focus is outside the replay transport.
    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    expect(await screen.findByRole('dialog', { name: startItem.title })).toBeTruthy();
    fireEvent.keyDown(document, { key: ']' });
    expect(await screen.findByRole('dialog', { name: nextTitle! })).toBeTruthy();
    fireEvent.keyDown(document, { key: '[' });
    expect(await screen.findByRole('dialog', { name: startItem.title })).toBeTruthy();

    // Jump to last and back to first.
    const lastBtn = screen.getByRole('button', { name: /^Last problem:/i });
    const lastTitle = lastBtn
      .getAttribute('aria-label')
      ?.replace(/^Last problem:\s*/, '')
      .trim();
    expect(lastTitle).toBeTruthy();
    fireEvent.click(lastBtn);
    expect(await screen.findByRole('dialog', { name: lastTitle! })).toBeTruthy();

    const firstBtn = screen.getByRole('button', { name: /^First problem:/i });
    fireEvent.click(firstBtn);
    expect(await screen.findByRole('dialog', { name: startItem.title })).toBeTruthy();
  });

  it('closes from the close control without passing the click through the portal', async () => {
    const parentClick = vi.fn();
    render(
      <div onClick={parentClick}>
        <ProblemAnimationOpenButton item={problemItem('demo-anim')} />
      </div>,
    );
    fireEvent.click(screen.getByRole('button', { name: /show animation/i }));
    await screen.findByRole('dialog', { name: 'demo-anim' });

    fireEvent.click(screen.getByRole('button', { name: /^Close$/ }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'demo-anim' })).toBeNull();
    });
    expect(parentClick).not.toHaveBeenCalled();
  });

  it('loads the React Flow stylesheet for boards drawn on a flow canvas', async () => {
    // Memory rooms open the replay without ever mounting the workspace, which is
    // the only other place that loads it; unstyled flow nodes stack into a staircase.
    flowCss.load.mockClear();
    render(<ProblemAnimationOpenButton item={problemItem('demo-anim')} />);
    fireEvent.click(screen.getByRole('button', { name: /show animation/i }));
    await screen.findByRole('dialog', { name: 'demo-anim' });
    expect(flowCss.load).toHaveBeenCalled();
  });

  it.each([388, 875])(
    'keeps the replay scrollable at %i × 480 with and without a notice',
    async (width) => {
      const { happyDOM } = window as unknown as import('happy-dom').Window;
      const original = { width: window.innerWidth, height: window.innerHeight };
      const style = document.createElement('style');
      style.textContent = readFileSync(import.meta.dirname + '/ProblemAnimationDialog.css', 'utf8');
      try {
        happyDOM.setViewport({ width, height: 480 });
        document.head.append(style);
        const item = problemItem('binary-search');
        render(
          <ProblemAnimationDialog
            item={item}
            animations={listProblemAnimations(item)}
            onClose={() => {}}
          />,
        );
        for (const name of [/recursive/i, /iterative/i]) {
          fireEvent.click(screen.getByRole('tab', { name }));
          const body = screen.getByRole('tabpanel', { name });
          const controls = await within(body).findByRole('toolbar', { name: /replay transport/i });
          expect(getComputedStyle(body).overflowY).toBe('auto');
          expect(getComputedStyle(controls.closest('.anim-replay')!).flexShrink).toBe('0');
          expect(getComputedStyle(controls).flexWrap).toBe('wrap');
        }
      } finally {
        style.remove();
        happyDOM.setViewport(original);
      }
    },
  );

  it('shows tabs for multiple animations and remounts the player on switch', async () => {
    const item = problemItem('binary-search');
    const animations = listProblemAnimations(item);
    expect(animations).toHaveLength(2);

    render(<ProblemAnimationDialog item={item} animations={animations} onClose={() => {}} />);

    const tablist = screen.getByRole('tablist', { name: /animation variants/i });
    const tabpanel = screen.getByRole('tabpanel', { name: /iterative/i });
    expect(tablist).toBeTruthy();
    for (const tab of within(tablist).getAllByRole('tab')) {
      expect(tab.getAttribute('aria-controls')).toBe(tabpanel.id);
    }
    expect((await screen.findByTestId('viz-panel')).textContent).toContain('viz:binary-search');

    fireEvent.click(screen.getByRole('tab', { name: /recursive/i }));
    expect((await screen.findByTestId('viz-panel')).textContent).toContain(
      'viz:binary-search-recursive',
    );
    expect(
      screen.getByText('This replay teaches Recursive. The Code Studio reference uses Iterative.'),
    ).toBeTruthy();
    expect(await screen.findByText('Recursive method')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Walk Through' }));
    expect(
      screen.getByRole('group', { name: 'solution.go — recursive method source' }).textContent,
    ).toContain('searchRecursive');
  });

  it("walks an alternate solution's own code beside its replay", async () => {
    alternateReplay.listed = true;
    try {
      const item = problemItem('binary-search');
      const animations = listProblemAnimations(item);
      expect(animations.at(-1)).toMatchObject({ approachId: 'half-open-lower-bound' });

      render(<ProblemAnimationDialog item={item} animations={animations} onClose={() => {}} />);
      fireEvent.click(screen.getByRole('tab', { name: /half-open lower bound/i }));
      expect((await screen.findByTestId('viz-panel')).textContent).toContain(
        'viz:binary-search--half-open-lower-bound',
      );
      fireEvent.click(screen.getByRole('tab', { name: 'Walk Through' }));
      const source = await screen.findByRole('group', {
        name: 'variants/half-open-lower-bound.java — half-open lower bound method source',
      });
      expect(source.textContent).toContain('lowerBound');
      expect(source.textContent).not.toContain('int search');
      // The method's own Big-O, not the reference's.
      expect(screen.getByText('O(log n) half-open')).toBeTruthy();
    } finally {
      alternateReplay.listed = false;
    }
  });

  it('opens the replay for the selected code method when that animation exists', async () => {
    const item = problemItem('binary-search');
    const variants = [
      { lang: 'go', file: 'solution.go', text: 'func search() {}' },
      {
        lang: 'go',
        file: 'variants/recursive.go',
        text: 'func search() {}',
        approachId: 'binary-search-recursive',
        approachLabel: 'Recursive',
        methodSummary: 'Search the remaining half recursively.',
      },
    ];
    render(
      <CodeStudioContentContext.Provider
        value={{
          variants,
          active: 1,
          setActive: vi.fn(),
          code: variants[1],
          reference: variants[0]!.text,
          sourceState: 'ready',
          retrySource: vi.fn(),
          hasReassemble: false,
          timeLabel: undefined,
          spaceLabel: undefined,
          streak: 0,
          theme: 'light',
        }}
      >
        <ProblemAnimationDialog
          item={item}
          animations={listProblemAnimations(item)}
          onClose={() => {}}
        />
      </CodeStudioContentContext.Provider>,
    );

    expect((await screen.findByTestId('viz-panel')).textContent).toContain(
      'viz:binary-search-recursive',
    );
    expect(screen.getByRole('tab', { name: /recursive/i }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(
      screen.getByText('This replay follows your selected code method: Recursive.'),
    ).toBeTruthy();
    expect(screen.queryByText('Ref O(log n)')).toBeNull();
    expect(screen.getByText('How Recursive works')).toBeTruthy();
  });

  it('scopes replay narration and Big-O when another code method is selected', async () => {
    const item = problemItem('binary-search');
    const variants = [
      { lang: 'go', file: 'solution.go', text: 'func search() {}' },
      {
        lang: 'go',
        file: 'variants/pair-scan.go',
        text: 'func search() {}',
        approachId: 'pair-scan',
        approachLabel: 'Pair scan',
        methodSummary: 'Compare each pair until the target is found.',
        methodTimeComplexity: 'O(n²)',
        methodSpaceComplexity: 'O(1)',
      },
    ];
    render(
      <CodeStudioContentContext.Provider
        value={{
          variants,
          active: 1,
          setActive: vi.fn(),
          code: variants[1],
          reference: variants[0]!.text,
          sourceState: 'ready',
          retrySource: vi.fn(),
          hasReassemble: false,
          timeLabel: undefined,
          spaceLabel: undefined,
          streak: 0,
          theme: 'light',
        }}
      >
        <ProblemAnimationDialog
          item={item}
          animations={listProblemAnimations(item)}
          onClose={() => {}}
        />
      </CodeStudioContentContext.Provider>,
    );

    expect(await screen.findByText('Ref O(log n)')).toBeTruthy();
    expect(
      screen.getByText(/This replay and its Big-O teach the reference method/).textContent,
    ).toContain('Selected code method: Pair scan.');
    const guide = screen.getByText('How Pair scan works').closest('details');
    const dialog = screen.getByRole('dialog', { name: item.title });
    expect(listFocusables(dialog)).toContain(guide?.querySelector('summary'));
    expect(guide?.open).toBe(false);
    fireEvent.click(screen.getByText('How Pair scan works'));
    expect(guide?.open).toBe(true);
    expect(guide?.textContent).toContain('Compare each pair until the target is found.');
    expect(guide?.textContent).toContain('O(n²)');
    expect(guide?.textContent).toContain('O(1)');

    fireEvent.click(screen.getByRole('tab', { name: /recursive/i }));
    expect(await screen.findByText('O(log n)')).toBeTruthy();
    expect(screen.queryByText('Ref O(log n)')).toBeNull();
    expect(screen.getByText(/This replay teaches .*recursive/i).textContent).toContain(
      'Selected code method: Pair scan.',
    );
  });

  it('drives the replay from the keyboard', async () => {
    const item = problemItem('demo-anim');
    render(
      <ProblemAnimationDialog
        item={item}
        animations={[{ id: 'demo-anim', title: 'Demo' }]}
        onClose={() => {}}
      />,
    );

    const toolbar = await screen.findByRole('toolbar', { name: /replay transport/i });
    // The accessible name carries the shortcuts, so they are discoverable.
    expect(toolbar.getAttribute('aria-label')).toMatch(/Space play\/pause/);

    fireEvent.keyDown(toolbar, { key: 'ArrowRight' });
    expect(screen.getByText('step 1 / 1')).toBeTruthy();
    fireEvent.keyDown(toolbar, { key: 'ArrowLeft' });
    expect(screen.getByText('step 0 / 1')).toBeTruthy();
    fireEvent.keyDown(toolbar, { key: 'End' });
    expect(screen.getByText('step 1 / 1')).toBeTruthy();
    fireEvent.keyDown(toolbar, { key: 'Home' });
    expect(screen.getByText('step 0 / 1')).toBeTruthy();

    // Space on a focused button is the button's own activation — the toolbar
    // must not also toggle, or one press would play and pause.
    fireEvent.keyDown(screen.getByRole('button', { name: 'Next step' }), { key: ' ' });
    expect(screen.getByRole('button', { name: 'Play replay' })).toBeTruthy();
    fireEvent.keyDown(toolbar, { key: ' ' });
    expect(screen.getByRole('button', { name: 'Pause replay' })).toBeTruthy();
  });

  it('starts with Java and switches the same replay to Go and Python code', async () => {
    const item = problemItem('binary-search');
    render(
      <ProblemAnimationDialog
        item={item}
        animations={[{ id: 'binary-search', title: 'Binary search' }]}
        onClose={() => {}}
      />,
    );

    expect(await screen.findByText('solution.java')).toBeTruthy();
    const languages = screen.getByRole('group', { name: 'Animation code language' });
    expect(
      within(languages).getByRole('button', { name: 'Java' }).getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.click(within(languages).getByRole('button', { name: 'Go' }));
    expect(await screen.findByText('solution.go')).toBeTruthy();
    fireEvent.click(within(languages).getByRole('button', { name: 'Python' }));
    expect(await screen.findByText('solution.py')).toBeTruthy();
    expect(screen.getByText('O(log n)')).toBeTruthy();
    expect(screen.queryByText('Halve the window each step.')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Walk Through' }));
    // 'start' / 'done' are the mock plugin's move types — neither is mapped, so
    // the source renders without an active line until a mapped move arrives.
    expect(document.querySelector('.anim-code__line[data-active]')).toBeNull();
  });

  it('opens Type-along first and selects Walk Through when replay playback starts', async () => {
    const item = problemItem('binary-search');
    render(
      <ProblemAnimationDialog
        item={item}
        animations={[{ id: item.id, title: 'Binary search' }]}
        onClose={() => {}}
      />,
    );

    const typeAlong = await screen.findByRole('tab', { name: 'Type-along' });
    const walkthrough = screen.getByRole('tab', { name: 'Walk Through' });
    expect(typeAlong.getAttribute('aria-selected')).toBe('true');
    expect(
      (await screen.findByRole('tabpanel', { name: 'Type-along' })).querySelector('.tal-snippet'),
    ).toBeTruthy();
    expect(screen.queryByTestId('animation-code')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Play replay' }));
    await waitFor(() => expect(walkthrough.getAttribute('aria-selected')).toBe('true'));
    expect(
      screen
        .getByRole('tabpanel', { name: 'Walk Through' })
        .querySelector('[data-testid="animation-code"]'),
    ).toBeTruthy();
    fireEvent.click(typeAlong);
    expect(typeAlong.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(typeAlong, { key: 'ArrowRight' });
    expect(walkthrough.getAttribute('aria-selected')).toBe('true');
  });

  it('blurs and collapses either pane from the animation header', async () => {
    const item = problemItem('binary-search');
    render(
      <ProblemAnimationDialog
        item={item}
        animations={[{ id: 'binary-search', title: 'Binary search' }]}
        onClose={() => {}}
      />,
    );

    expect(await screen.findByText('solution.java')).toBeTruthy();
    const replay = document.querySelector('.anim-replay');
    fireEvent.click(screen.getByRole('button', { name: 'Blur code' }));
    expect(replay?.getAttribute('data-blur')).toBe('');
    expect(screen.getByRole('button', { name: 'Unblur code' }).getAttribute('aria-pressed')).toBe(
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Collapse code' }));
    expect(screen.queryByText('solution.java')).toBeNull();
    expect(replay?.getAttribute('data-focus')).toBe('animation');
    fireEvent.click(screen.getByRole('button', { name: 'Expand code' }));
    expect(await screen.findByText('solution.java')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Collapse animation' }));
    expect(replay?.getAttribute('data-focus')).toBe('code');
    expect(document.querySelector('.anim-replay__board')).toBeNull();
    expect(screen.getByRole('group', { name: 'Focus' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Expand animation' }));
    expect(document.querySelector('.anim-replay__board')).toBeTruthy();
  });

  it('keeps locked animations out of the replay runtime and opens the access prompt', () => {
    const item = problemItem('binary-search');
    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'sign-in', read: true }}>
        <ProblemAnimationOpenButton item={item} />
      </PracticeAccessContext.Provider>,
    );

    const trigger = screen.getByRole('button', { name: 'Show animation — sign in free' });
    expect(trigger.getAttribute('data-animation-locked')).toBe('');
    fireEvent.click(trigger);

    expect(accessPrompt.promptLockedAccess).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'sign-in',
        feature: 'the animation',
        source: 'locked-problem-animation',
      }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(pluginLoad.lastId).toBe('');
  });

  it('waits for the wallet instead of saying the plan opens the animation', () => {
    const item = problemItem('binary-search');
    accessPrompt.offer = {
      ask: 'plan',
      cost: 1,
      balance: 0,
      target: null,
      walletPending: true,
      walletKnown: false,
    } as typeof accessPrompt.offer;
    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <ProblemAnimationOpenButton item={item} />
      </PracticeAccessContext.Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Show animation — checking your tokens' }));
    expect(accessPrompt.promptLockedAccess).not.toHaveBeenCalled();
    expect(accessPrompt.reloadWallet).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('re-reads the wallet when a locked animation is opened and the balance could not be read', () => {
    const item = problemItem('binary-search');
    accessPrompt.offer = {
      ask: 'plan',
      cost: 1,
      balance: 0,
      target: null,
      walletPending: false,
      walletKnown: false,
    } as typeof accessPrompt.offer;
    accessPrompt.reloadWallet.mockClear();
    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <ProblemAnimationOpenButton item={item} />
      </PracticeAccessContext.Provider>,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Show animation — token balance could not be read' }),
    );
    expect(accessPrompt.reloadWallet).toHaveBeenCalledOnce();
    expect(accessPrompt.promptLockedAccess).not.toHaveBeenCalled();
  });

  it('does not sell the animation while the plan has not loaded', () => {
    const item = problemItem('binary-search');
    billing.includeMe = true;
    billing.me = null;
    accessPrompt.offer = {
      ask: 'token',
      signedIn: true,
      cost: 1,
      balance: 4,
      target: { action: 'problem_unlock', targetKind: 'problem', targetId: 'binary-search' },
      walletPending: false,
      walletKnown: true,
    } as typeof accessPrompt.offer;
    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <ProblemAnimationOpenButton item={item} />
      </PracticeAccessContext.Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Show animation — checking your plan' }));
    expect(accessPrompt.promptLockedAccess).not.toHaveBeenCalled();
    expect(billing.refresh).not.toHaveBeenCalled();
  });

  it('checks the plan again when billing could not be read and the wallet has answered', () => {
    const item = problemItem('binary-search');
    billing.meError = true;
    accessPrompt.offer = {
      ask: 'plan',
      signedIn: true,
      cost: 1,
      balance: 900,
      target: null,
      walletPending: false,
      walletKnown: false,
    } as typeof accessPrompt.offer;
    accessPrompt.reloadWallet.mockClear();
    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <ProblemAnimationOpenButton item={item} />
      </PracticeAccessContext.Provider>,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Show animation — we could not confirm your plan' }),
    );
    expect(billing.refresh).toHaveBeenCalledOnce();
    expect(accessPrompt.reloadWallet).not.toHaveBeenCalled();
    expect(accessPrompt.promptLockedAccess).not.toHaveBeenCalled();
  });

  it.each([
    {
      viewer: 'guest',
      access: { state: 'locked', reason: 'sign-in', read: true } as const,
      label: 'Show animation — sign in free',
    },
    {
      viewer: 'Free',
      access: { state: 'locked', reason: 'plan', read: true } as const,
      label: 'Show animation — Pro opens it',
    },
  ])(
    'keeps the Memory Room opener locked for an outside-provider $viewer viewer',
    ({ access, label }) => {
      const item = problemItem(UNSORTED_TWO_SUM_ID);
      keyedAccess.current = access;
      accessPrompt.offer = { ...accessPrompt.offer, ask: access.reason };
      render(<ProblemAnimationOpenButton item={item} />);

      expect(keyedAccess.itemIds).toContain(item.id);
      const trigger = screen.getByRole('button', { name: label });
      fireEvent.click(trigger);

      expect(accessPrompt.promptLockedAccess).toHaveBeenCalledWith(
        expect.objectContaining({ reason: access.reason, feature: 'the animation' }),
      );
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(pluginLoad.lastId).toBe('');
    },
  );

  it('quotes the server price on a locked animation when a problem costs more than one token', () => {
    const item = problemItem('binary-search');
    keyedAccess.current = { state: 'locked', reason: 'plan', read: true };
    accessPrompt.offer = {
      ask: 'plan',
      cost: 4,
      balance: 0,
      target: null,
      signedIn: true,
      walletPending: false,
      walletKnown: true,
    } as typeof accessPrompt.offer;
    render(<ProblemAnimationOpenButton item={item} />);
    expect(
      screen.getByRole('button', {
        name: 'Show animation — 4 tokens open this problem, and Pro opens it',
      }),
    ).toBeTruthy();
  });

  it('names a leftover that cannot cover the animation’s problem', () => {
    const item = problemItem('binary-search');
    keyedAccess.current = { state: 'locked', reason: 'plan', read: true };
    accessPrompt.offer = {
      ask: 'plan',
      cost: 4,
      balance: 1,
      target: null,
      signedIn: true,
      walletPending: false,
      walletKnown: true,
    } as typeof accessPrompt.offer;
    render(<ProblemAnimationOpenButton item={item} />);
    expect(
      screen.getByRole('button', {
        name: 'Show animation — 1 token left cannot cover it. 4 tokens open this problem, and Pro opens it',
      }),
    ).toBeTruthy();
  });

  it('offers a token spend that opens the replay once the problem unlocks', async () => {
    const item = problemItem('demo-anim');
    const target = { action: 'problem_unlock', targetKind: 'problem', targetId: 'demo-anim' };
    accessPrompt.offer = { ask: 'token', cost: 1, balance: 4, target };
    const locked = {
      state: 'locked',
      reason: 'plan',
      read: true,
      tokenTargetId: 'demo-anim',
    } as const;
    const view = render(
      <PracticeAccessContext.Provider value={locked}>
        <ProblemAnimationOpenButton item={item} />
      </PracticeAccessContext.Provider>,
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Show animation — opens this problem for 1 token, 4 left',
      }),
    );
    const request = accessPrompt.promptLockedAccess.mock.calls[0]?.[0];
    expect(request).toMatchObject({ reason: 'token', token: target });
    expect(screen.queryByRole('dialog')).toBeNull();

    // The spend lands: the prompt reports it, then entitlements reopen the item.
    act(() => request.onUnlocked());
    view.rerender(
      <PracticeAccessContext.Provider value={{ state: 'open' }}>
        <ProblemAnimationOpenButton item={item} />
      </PracticeAccessContext.Provider>,
    );
    expect(await screen.findByRole('dialog', { name: 'demo-anim' })).toBeTruthy();
  });

  it('keeps an outside-provider opener inert while keyed access is resolving', () => {
    const item = problemItem('demo-anim');
    keyedAccess.current = { state: 'resolving' };
    render(<ProblemAnimationOpenButton item={item} />);

    const trigger = screen.getByRole('button', { name: 'Checking animation access' });
    expect(trigger.hasAttribute('disabled')).toBe(true);
    fireEvent.click(trigger);
    expect(accessPrompt.promptLockedAccess).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(pluginLoad.lastId).toBe('');
  });

  it('fails closed when a locked animation dialog is mounted directly', () => {
    const item = problemItem('binary-search');
    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <ProblemAnimationDialog
          item={item}
          animations={[{ id: 'binary-search', title: 'Binary search' }]}
          onClose={() => {}}
        />
      </PracticeAccessContext.Provider>,
    );

    expect(screen.queryByTestId('viz-panel')).toBeNull();
    expect(screen.queryByText('solution.java')).toBeNull();
    expect(document.querySelector('.anim-replay__code')).toBeNull();
    expect(screen.queryByText('O(log n)')).toBeNull();
    expect(pluginLoad.lastId).toBe('');
  });

  it('fails closed without a provider when item-keyed dialog access is locked', () => {
    const item = problemItem('binary-search');
    keyedAccess.current = { state: 'locked', reason: 'plan', read: true };
    render(
      <ProblemAnimationDialog
        item={item}
        animations={listProblemAnimations(item)}
        onClose={() => {}}
      />,
    );

    expect(keyedAccess.itemIds).toContain(item.id);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByTestId('viz-panel')).toBeNull();
    expect(pluginLoad.lastId).toBe('');
  });

  it('rejects a direct dialog animation that does not belong to its item', () => {
    const item = problemItem('demo-anim');
    render(
      <ProblemAnimationDialog
        item={item}
        animations={[{ id: 'binary-search', title: 'Foreign animation' }]}
        onClose={() => {}}
      />,
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByTestId('viz-panel')).toBeNull();
    expect(pluginLoad.lastId).toBe('');
  });

  it('closes an open animation when access is withdrawn and does not reopen it later', async () => {
    const item = problemItem('demo-anim');
    const view = render(
      <PracticeAccessContext.Provider value={{ state: 'open' }}>
        <ProblemAnimationOpenButton item={item} />
      </PracticeAccessContext.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show animation' }));
    expect(await screen.findByRole('dialog', { name: 'demo-anim' })).toBeTruthy();

    accessPrompt.offer = { ...accessPrompt.offer, ask: 'plan' };
    view.rerender(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <ProblemAnimationOpenButton item={item} />
      </PracticeAccessContext.Provider>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      screen
        .getByRole('button', { name: 'Show animation — Pro opens it' })
        .getAttribute('aria-expanded'),
    ).toBe('false');

    view.rerender(
      <PracticeAccessContext.Provider value={{ state: 'open' }}>
        <ProblemAnimationOpenButton item={item} />
      </PracticeAccessContext.Provider>,
    );
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(
      screen.getByRole('button', { name: 'Show animation' }).getAttribute('aria-expanded'),
    ).toBe('false');
  });

  it('does not reserve an empty transport footer for design-hybrid animations', async () => {
    const item = problemItem('hybrid-anim');
    render(
      <ProblemAnimationDialog
        item={item}
        animations={[{ id: 'hybrid-anim', title: 'Hybrid animation' }]}
        onClose={() => {}}
      />,
    );

    expect(await screen.findByTestId('viz-panel')).toBeTruthy();
    expect(screen.queryByRole('toolbar', { name: /replay transport/i })).toBeNull();
  });

  it('fits a design-hybrid scene to the replay stage once the recording mounts it', async () => {
    const observed: Element[] = [];
    const Original = globalThis.ResizeObserver;
    class RecordingObserver {
      observe(target: Element) {
        observed.push(target);
      }
      unobserve() {}
      disconnect() {}
    }
    globalThis.ResizeObserver = RecordingObserver as unknown as typeof ResizeObserver;
    try {
      const item = problemItem('hybrid-anim');
      render(
        <ProblemAnimationDialog
          item={item}
          animations={[{ id: 'hybrid-anim', title: 'Hybrid animation' }]}
          onClose={() => {}}
        />,
      );
      expect(await screen.findByTestId('viz-panel')).toBeTruthy();
      const stage = document.querySelector('.problem-animation-dialog__stage');
      expect(stage).toBeTruthy();
      expect(observed).toContain(stage);
    } finally {
      globalThis.ResizeObserver = Original;
    }
  });

  it('omits the open button when the item has no animations', () => {
    const { container } = render(
      <ProblemAnimationOpenButton item={problemItem('no-plugin-item', 'no-plugin-item')} />,
    );
    expect(container.querySelector('.two-sum-steps__anim-btn')).toBeNull();
    expect(screen.queryByRole('button', { name: /show animation/i })).toBeNull();
  });
});

// The opener moved to the problem masthead, beside the memory-room brain, so
// no aside gallery carries one of its own any more.
describe('aside galleries leave Show animation to the masthead', () => {
  beforeEach(seedScenes);

  it('omits the button on the standalone illustration gallery', () => {
    const item = staticCatalog.getItem(UNSORTED_TWO_SUM_ID) ?? problemItem(UNSORTED_TWO_SUM_ID);
    render(<IllustrationPhotoGallery item={item} input={{ nums: [2, 7], target: 9 }} />);
    expect(screen.queryByRole('button', { name: /show animation/i })).toBeNull();
  });

  it('keeps the memory scene gallery free of the opener', async () => {
    const item = problemItem(UNSORTED_TWO_SUM_ID);
    const widgets = buildProblemMemoryWidgets(item, await loadProblemStudioMemory(item), false, {
      nums: [2, 7, 11, 15],
      target: 9,
    });
    expect(widgets[0]).toBeDefined();
    render(<>{widgets[0]!.body}</>);
    await waitFor(() => {
      expect(document.querySelector('[data-illustration-photo-gallery]')).toBeTruthy();
    });
    expect(screen.queryAllByRole('button', { name: /show animation/i })).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /step 2 of 2/i })).toBeNull();
    expect(document.querySelector('[data-front-scene]')).toBeTruthy();
    expect(screen.queryAllByRole('button', { name: /show animation/i })).toHaveLength(0);
  });
});

describe('ProblemAnimationPlayer signed-in solution view gating', () => {
  it('plays the animation immediately while gating the reference code column behind consent', async () => {
    const { publishAccountSession, resetAccountSessionForTests } =
      await import('@/lib/session/accountSession');
    publishAccountSession({ id: 'learner-anim-dialog-1', anonymous: false });
    animAuth.auth = { userId: 'learner-anim-dialog-1', isAnonymous: false };
    pullProblemSolutionsMock.mockReset();
    pullProblemSolutionsMock.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        problemId: 'binary-search',
        recorded: true,
        solutions: [
          {
            language: 'go',
            file: 'solution.go',
            code: 'func search() int { return -1 }\n',
            isPrimary: true,
          },
        ],
      },
    });

    try {
      const item = problemItem('binary-search');
      render(
        <ProblemAnimationDialog
          item={item}
          animations={[{ id: 'binary-search', title: 'Binary search' }]}
          onClose={() => {}}
        />,
      );

      expect(await screen.findByTestId('viz-panel')).toBeTruthy();
      expect(
        screen.queryByText(/marks your next passing run on this problem as assisted/),
      ).toBeNull();
      expect(await screen.findByRole('tab', { name: 'Type-along' })).toBeTruthy();
    } finally {
      animAuth.auth = null;
      pullProblemSolutionsMock.mockReset();
      resetAccountSessionForTests();
    }
  });
});
