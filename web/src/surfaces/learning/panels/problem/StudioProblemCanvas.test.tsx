/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import type { Frame, Player, ProblemPlugin } from '@/core';
import type { Item } from '@/content/types';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { setCarriedStage } from '@/store/study/studioStageCarry';
import { completeStudioStage } from '@/surfaces/learning/learn/studio/studioJourney';

const inner = vi.hoisted(() => ({ mounts: [] as Array<{ itemId: string; stage: string }> }));
const viewer = vi.hoisted(() => ({
  canMark: false,
  accountBlocked: false,
  accountId: 'learner-a',
  accountScope: 'learner-a:1',
  needsSignIn: false,
}));

vi.mock('@/surfaces/learning/learn/studio/canvas/StudioCanvasInner', async () => {
  const { useCanvasStatic } = await import('@/surfaces/collaboration/canvas');
  return {
    StudioCanvasInner: ({
      activeStage,
      completedNodeIds,
    }: {
      activeStage: string;
      completedNodeIds: ReadonlySet<string>;
    }) => {
      const { item } = useCanvasStatic();
      useEffect(() => {
        inner.mounts.push({ itemId: item.id, stage: activeStage });
        // Mount-time record only: the stage a freshly keyed canvas first painted.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return (
        <div
          data-testid="studio-canvas-inner"
          data-stage={activeStage}
          data-completed={[...completedNodeIds].join(',')}
        />
      );
    },
  };
});

const ensurePanelNodeRegistered = vi.hoisted(() => vi.fn());
vi.mock('@/surfaces/learning/panels/registerPanelNode', () => ({ ensurePanelNodeRegistered }));

vi.mock('@/surfaces/learning/learn/studio/CodeStudio', () => ({
  CodeStudioProvider: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('@/surfaces/learning/learn/problems/ProblemRecallDojo', () => ({
  ProblemRecallDojoProvider: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  CanvasCollabProvider: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('@/surfaces/learning/panels/PanelNodeBody', () => ({
  preloadRunPanel: vi.fn(),
}));

vi.mock('@xyflow/react', () => ({
  ReactFlowProvider: ({ children }: { children: ReactNode }) => children,
}));

vi.mock('@/surfaces/learning/learn/studio/hooks/useProblemSourceStatus', () => ({
  useProblemSourceStatus: () => 'available',
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>()),
  useCatalogItemAccess: () => ({ state: 'open' }),
}));

vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => viewer,
}));

vi.mock('@/lib/canvas', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/canvas')>()),
  useInputFrameCounts: () => new Map(),
}));

const { StudioProblemCanvas } = await import('./StudioProblemCanvas');

const plugin = {
  meta: { id: 'two-sum', title: 'Two Sum' },
  inputs: [{ id: 'a', label: 'Example 1', value: {} }],
  record: () => [],
  View: () => null,
} as unknown as ProblemPlugin<any, any>;

const frame = { move: { type: 'INIT', caption: 'Start' }, state: {} } as Frame<any>;

function problem(id: string): Item {
  return {
    id,
    kind: 'problem',
    title: id,
    pluginId: id,
    tags: [],
    status: 'todo',
    prereqs: [],
  } as unknown as Item;
}

function canvasFor(item: Item) {
  return (
    <StudioProblemCanvas
      plugin={plugin}
      item={item}
      inputId="a"
      setInputId={() => {}}
      customInput={null}
      setCustomInput={() => {}}
      frames={[frame]}
      player={{} as Player}
      frame={frame}
      embedded
    />
  );
}

describe('StudioProblemCanvas problem switch', () => {
  beforeEach(() => {
    inner.mounts.length = 0;
    setCarriedStage(null);
    viewer.accountBlocked = false;
    viewer.accountId = 'learner-a';
    viewer.accountScope = 'learner-a:1';
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('registers the panel bodies its nodes render', () => {
    const runtime = createTestRuntime();
    render(
      <RuntimeProvider runtime={runtime}>{canvasFor(problem('registry-test'))}</RuntimeProvider>,
    );
    expect(ensurePanelNodeRegistered).toHaveBeenCalledWith(runtime);
  });

  it('updates completion for the new learner without navigating away from the problem', () => {
    const item = problem('scope-test');
    history.replaceState(null, '', '/learn/studio?item=scope-test&tab=run');
    completeStudioStage(item.id, 'overview', false, 'learner-a');
    completeStudioStage(item.id, 'run', false, 'learner-b');
    const view = render(canvasFor(item));
    const canvas = view.getByTestId('studio-canvas-inner');
    expect(canvas.getAttribute('data-completed')).toBe('overview');

    viewer.accountBlocked = true;
    view.rerender(canvasFor(item));
    expect(canvas.getAttribute('data-completed')).toBe('');

    viewer.accountBlocked = false;
    viewer.accountId = 'learner-b';
    viewer.accountScope = 'learner-b:2';
    view.rerender(canvasFor(item));
    expect(canvas.getAttribute('data-completed')).toBe('run');
    expect(location.search).toBe('?item=scope-test&tab=run');
  });

  it('mounts the next problem on its own seeded stage and leaves its link alone', async () => {
    history.replaceState(null, '', '/learn/studio?item=two-sum&tab=run');
    const view = render(canvasFor(problem('two-sum')));
    expect(inner.mounts).toEqual([{ itemId: 'two-sum', stage: 'run' }]);

    // A non-sequential open (a Similar link) writes the next problem's URL with
    // no stage and no carry, while the canvas stays mounted on a cached plugin.
    history.replaceState(null, '', '/learn/studio?item=three-sum');
    const replace = vi.spyOn(history, 'replaceState');
    const push = vi.spyOn(history, 'pushState');
    await act(async () => {
      view.rerender(canvasFor(problem('three-sum')));
    });

    expect(inner.mounts[1]).toEqual({ itemId: 'three-sum', stage: 'overview' });
    const written = [...replace.mock.calls, ...push.mock.calls].map(([, , url]) => String(url));
    expect(written.some((url) => url.includes('tab=run'))).toBe(false);
    expect(location.search).not.toContain('tab=run');
  });

  it('still carries the stage across a sequential next/prev step', async () => {
    history.replaceState(null, '', '/learn/studio?item=two-sum&tab=run');
    const view = render(canvasFor(problem('two-sum')));

    history.replaceState(null, '', '/learn/studio?item=three-sum');
    setCarriedStage('run');
    await act(async () => {
      view.rerender(canvasFor(problem('three-sum')));
    });

    expect(inner.mounts[1]).toEqual({ itemId: 'three-sum', stage: 'run' });
  });
});
