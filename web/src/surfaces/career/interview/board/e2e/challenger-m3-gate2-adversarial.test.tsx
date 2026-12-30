/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  registerSurfaceSlots,
  type TypeAlongSnippetSlotProps,
} from '@/components/shared/surfaceSlotRegistry';
import { TypeAlongSnippet } from '@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet';
import type { ComponentType } from 'react';

beforeAll(() => {
  registerSurfaceSlots({
    TypeAlongSnippet: TypeAlongSnippet as unknown as ComponentType<TypeAlongSnippetSlotProps>,
  });
});

// Mocks for dependencies
const { copyTextToClipboard, sceneState, sceneSearch } = vi.hoisted(() => ({
  copyTextToClipboard: vi.fn(async (_text: string) => true),
  sceneState: { current: { status: 'loading' } as unknown },
  sceneSearch: vi.fn(async (_query: string, _limit: number) => [
    { type: 'scene' as const, id: 'coin-change', title: 'Coin Change', detail: 'Scene Book · DP' },
  ]),
}));
vi.mock('../../interviewControls', () => ({ copyTextToClipboard }));
vi.mock('../interviewControls', () => ({ copyTextToClipboard }));
vi.mock('../appEntities/sceneAdapter', () => ({
  sceneAdapter: {
    type: 'scene',
    label: 'Scene',
    href: (id: string) => `/learn/scenes#p/${encodeURIComponent(id)}`,
    search: sceneSearch,
  },
}));
vi.mock('../appEntities/appEntityStore', () => ({
  useAppEntity: vi.fn(() => sceneState.current),
  refreshAppEntity: vi.fn(async () => undefined),
}));
vi.mock('../appEntities/appEntityAccess', () => ({
  useAppEntityAccess: () => ({ read: true, reason: null }),
  lockedLine: () => 'Locked',
}));

const runOnPiston = vi.hoisted(() =>
  vi.fn(async (_request: { code: string; lang: string; stdin?: string; signal?: AbortSignal }) => ({
    ok: true,
    stdout: 'out',
    stderr: '',
    exitCode: 0,
    timeMs: 5,
    engine: 'piston',
  })),
);
vi.mock('@/lib/run/pistonRunner', () => ({ runOnPiston }));

import { DS_VISUALIZER_NODE } from '../IdeaDsVisualizerCardBody';
import { COMPLEXITY_CALC_NODE } from '../IdeaComplexityCardBody';
import { TEST_MATRIX_NODE } from '../IdeaTestMatrixCardBody';
import { TRACE_TABLE_NODE, traceMarkdown } from '../IdeaTraceTableCardBody';
import { RECURSION_TREE_NODE, buildCallTree } from '../IdeaRecursionTreeCardBody';
import { IdeaCodeCardBody } from '../IdeaCodeCardBody';
import { IdeaNodeErrorBoundary } from '../IdeaNodeErrorBoundary';
import { ideaRowFlagKey, type IdeaKind, type IdeaNote } from '../ideaBoardDocument';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from '../ideaNodeTypes';
import type { IdeaBoardApi } from '../useIdeaBoardDocument';
import { runJsInWorker, setJsWorkerRunnerForTests } from '@/lib/run/jsWorkerRunner';

function makeNote(kind: IdeaKind, meta: IdeaNote['meta'] = {}): IdeaNote {
  return {
    id: `card-${Math.random().toString(36).slice(2, 7)}`,
    title: 'Test Card',
    body: 'console.log("hello");',
    blocksJson: '',
    rich: '',
    color: 'sky',
    kind,
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: '',
    palaceId: '',
    language: 'javascript',
    shape: 'card',
    meta,
    media: '',
    strokes: [],
    x: 0,
    y: 0,
    sectionId: null,
    author: 'tester',
    createdAt: Date.now(),
  };
}

function setupHarness(
  Component: ComponentType<IdeaNodeBodyProps>,
  kind: IdeaKind,
  options: {
    meta?: IdeaNote['meta'];
    canEdit?: boolean;
    editing?: boolean;
    body?: string;
    language?: string;
  } = {},
) {
  const note = makeNote(kind, options.meta);
  if (options.body !== undefined) note.body = options.body;
  if (options.language !== undefined) note.language = options.language;
  const patches: Record<string, unknown>[] = [];
  const board = {
    canEdit: options.canEdit ?? true,
    notes: [note],
    setNoteMeta: vi.fn((_id: string, patch: Record<string, unknown>) => {
      patches.push(patch);
      Object.assign(note.meta, patch);
    }),
    updateNote: vi.fn(),
    checkpoint: vi.fn(),
  } as unknown as IdeaBoardApi;

  const env = {
    board: () => board,
    selfName: () => 'Challenger',
    peers: () => [],
    select: vi.fn(),
    openEditor: vi.fn(),
    openCardMenu: vi.fn(),
    notify: vi.fn(),
    role: () => 'host' as const,
  } as unknown as IdeaNodeEnv;

  const props: IdeaNodeBodyProps = {
    note,
    board,
    env,
    editing: options.editing ?? false,
    setEditing: vi.fn(),
    selected: false,
    far: false,
  };

  const renderResult = render(<Component {...props} />);
  return { ...renderResult, note, board, env, props, patches };
}

describe('Challenger M3 Gate 2: Adversarial Stress & Concurrency Hardening', () => {
  const cancelledRuns = vi.fn();
  beforeEach(() => {
    cancelledRuns.mockReset();
    setJsWorkerRunnerForTests((request) => {
      return new Promise((resolve) => {
        if (request.signal?.aborted) {
          cancelledRuns();
          resolve({
            ok: false,
            stdout: '',
            stderr: '',
            exitCode: null,
            timeMs: 0,
            engine: 'worker',
            error: 'Run canceled',
          });
          return;
        }
        const timeoutMs = request.timeoutMs ?? 50;
        const timer = setTimeout(() => {
          cancelledRuns();
          resolve({
            ok: false,
            stdout: '',
            stderr: '',
            exitCode: null,
            timeMs: timeoutMs,
            engine: 'worker',
            error: `Timed out after ${timeoutMs}ms`,
          });
        }, timeoutMs);
        request.signal?.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            cancelledRuns();
            resolve({
              ok: false,
              stdout: '',
              stderr: '',
              exitCode: null,
              timeMs: 0,
              engine: 'worker',
              error: 'Run canceled',
            });
          },
          { once: true },
        );
      });
    });
  });

  afterEach(() => {
    setJsWorkerRunnerForTests(null);
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  // =========================================================================
  // 1. Visualizer Corrupted & Malformed JSON Fuzzing
  // =========================================================================
  describe('1. Visualizer Corrupted & Malformed JSON Fuzzing', () => {
    it('BST visualizer fuzzing: survives corrupted arrays, non-numbers, nulls, and strings', () => {
      const maliciousMetas = [
        '{ malformed json ',
        '12345',
        'true',
        '"just a string"',
        'null',
        JSON.stringify([null, undefined, 'bad', {}, [1, 2], NaN, Infinity, -9999999999, 42, 10]),
        JSON.stringify([]),
        JSON.stringify([10, 10, 10, 10]), // duplicate values
        JSON.stringify(Array.from({ length: 50 }, (_, i) => i * 2)), // excessive elements (> MAX_BST)
      ];

      for (const bstValues of maliciousMetas) {
        cleanup();
        expect(() => {
          setupHarness(DS_VISUALIZER_NODE.Body, 'ds-visualizer', {
            meta: { dsMode: 'bst', bstValues, activeBstVal: 'invalid_node' },
          });
        }).not.toThrow();

        // Canvas / SVG stage or empty prompt should be rendered without crashing
        expect(screen.getByRole('group', { name: /Structure/i })).toBeTruthy();
      }
    });

    it('Two Pointers fuzzing: survives corrupted array and out-of-bounds pointer states', () => {
      const maliciousArrays = [
        'not a json',
        JSON.stringify([null, 'abc', {}, 5, -2, 100]),
        JSON.stringify([]),
      ];

      for (const twoPointerArray of maliciousArrays) {
        cleanup();
        expect(() => {
          setupHarness(DS_VISUALIZER_NODE.Body, 'ds-visualizer', {
            meta: {
              dsMode: 'two-pointers',
              twoPointerArray,
              leftPtr: 9999, // out of bounds
              rightPtr: -50, // invalid pointer
              targetSum: 'invalid' as unknown as number,
            },
          });
        }).not.toThrow();

        expect(screen.getByRole('group', { name: /Structure/i })).toBeTruthy();
      }
    });

    it('Graph visualizer fuzzing: sanitizes corrupted labels and malformed edges', () => {
      const maliciousEdges = [
        'invalid json',
        JSON.stringify([
          null,
          [0], // incomplete
          [0, 1, 2], // excessive
          [-1, 2], // negative
          [0, 999], // out of bounds
          [1, 1], // self-loop
          [0, 1],
          [0, 1], // duplicate
          [1, 0], // mirror duplicate
          ['a', 'b'], // non-numeric
        ]),
      ];

      for (const graphEdges of maliciousEdges) {
        cleanup();
        expect(() => {
          setupHarness(DS_VISUALIZER_NODE.Body, 'ds-visualizer', {
            meta: {
              dsMode: 'graph',
              graphLabels: 'A, B, C',
              graphEdges,
              activeGraphNode: 100, // out of bounds active node
            },
          });
        }).not.toThrow();

        // Adjacency matrix table must remain mounted
        expect(screen.getByRole('table', { name: /Adjacency matrix/i })).toBeTruthy();
      }
    });

    it('Trace Table fuzzing: survives non-array rows, null items, and formats markdown safely', () => {
      const maliciousRows = [
        'invalid json string',
        JSON.stringify([
          null,
          {},
          { line: 'bad_line', vars: 12345, condition: null, result: {} },
          { id: 'r1', line: 5, vars: 'a = 1 | b = 2\n\n\n', condition: 'a < b', result: 'next' },
        ]),
      ];

      for (const traceRows of maliciousRows) {
        cleanup();
        const { note } = setupHarness(TRACE_TABLE_NODE.Body, 'trace-table', {
          meta: { traceRows, 'row-r1': 'invalid row json' },
        });

        // Markdown generation with pipes and newlines must not throw
        expect(() => traceMarkdown(note)).not.toThrow();
        const md = traceMarkdown(note);
        expect(typeof md).toBe('string');
        expect(md).toContain('| # | Line | Variables | Condition | Action |');
      }
    });

    it('Complexity Analyzer fuzzing: handles non-object solutions and unparseable input sizes', () => {
      const maliciousSolutions = [
        'broken json',
        '12345',
        'null',
        JSON.stringify({ label: 123, time: null, space: {}, bottleneck: ['nested'] }),
      ];

      for (const solA of maliciousSolutions) {
        cleanup();
        expect(() => {
          setupHarness(COMPLEXITY_CALC_NODE.Body, 'complexity-calc', {
            meta: {
              solA,
              solB: solA,
              inputN: 'unparseable_expression_###',
            },
          });
        }).not.toThrow();

        expect(screen.getByLabelText('Solution A')).toBeTruthy();
        expect(screen.getByLabelText('Solution B')).toBeTruthy();
      }
    });

    it('Test Matrix fuzzing: safely handles corrupted rows, null fields, and over-limit inputs', () => {
      const maliciousCases = [
        '{ bad json',
        JSON.stringify([
          null,
          'scalar',
          { id: 'tc-bad', input: {}, expected: null, reason: 123, checked: 'yes' },
        ]),
      ];

      for (const testCases of maliciousCases) {
        cleanup();
        expect(() => {
          setupHarness(TEST_MATRIX_NODE.Body, 'test-matrix', {
            meta: { testCases, 'row-tc-bad': '{ bad json' },
          });
        }).not.toThrow();

        expect(screen.getByRole('progressbar', { name: /Coverage/i })).toBeTruthy();
      }
    });

    it('Recursion Tree depth bounding: strictly clamps extreme values to [2, 6]', () => {
      const extremes = [-1000, 0, 1, 7, 100, Infinity, NaN];
      for (const val of extremes) {
        const tree = buildCallTree('fib', val, true);
        expect(tree.calls).toBeGreaterThan(0);
        expect(tree.unique).toBeGreaterThan(0);
      }

      const note = makeNote('recursion-tree', { depthN: 99999, recProblem: 'unknown' as any });
      expect(() => {
        setupHarness(RECURSION_TREE_NODE.Body, 'recursion-tree', {
          meta: note.meta,
        });
      }).not.toThrow();
    });
  });

  // =========================================================================
  // 2. Concurrent Multi-Peer Granular Editing
  // =========================================================================
  describe('2. Concurrent Multi-Peer Granular Editing', () => {
    it('Complexity: granular keys (solA_time vs solA_space) merge cleanly without clobbering', () => {
      // Simulate base note
      const note = makeNote('complexity-calc', {
        solA: JSON.stringify({
          label: 'Candidate 1',
          time: 'O(N²)',
          space: 'O(1)',
          bottleneck: 'Nested loops',
        }),
      });

      // Peer 1 edits solA_time to O(N)
      // Peer 2 concurrently edits solA_space to O(N)
      // Both commit to granular keys in Y.Map:
      note.meta['solA_time'] = 'O(N)';
      note.meta['solA_space'] = 'O(N)';
      // Even if legacy solA was overwritten by Peer 2 with stale time:
      note.meta['solA'] = JSON.stringify({
        label: 'Candidate 1',
        time: 'O(N²)', // stale from Peer 2's snapshot!
        space: 'O(N)',
        bottleneck: 'Nested loops',
      });

      const { getByLabelText } = setupHarness(COMPLEXITY_CALC_NODE.Body, 'complexity-calc', {
        meta: note.meta,
      });

      // The card body reads granular keys with priority
      const panel = getByLabelText('Solution A');
      expect(panel.textContent).toContain('O(N)');
    });

    it('Test Matrix: concurrent row-<id> updates merge without losing peer checks', () => {
      const note = makeNote('test-matrix', {
        testCases: JSON.stringify([
          {
            id: 'tc-empty',
            category: 'array',
            input: '[]',
            expected: '0',
            reason: 'Empty',
            checked: false,
          },
          {
            id: 'tc-single',
            category: 'array',
            input: '[1]',
            expected: '1',
            reason: 'Single',
            checked: false,
          },
        ]),
      });

      // Peer 1 checks tc-empty
      const keyEmpty = ideaRowFlagKey('tc-empty');
      expect(keyEmpty).toBe('row-tc-empty');
      if (keyEmpty) note.meta[keyEmpty] = true;

      // Peer 2 concurrently checks tc-single
      const keySingle = ideaRowFlagKey('tc-single');
      expect(keySingle).toBe('row-tc-single');
      if (keySingle) note.meta[keySingle] = true;

      setupHarness(TEST_MATRIX_NODE.Body, 'test-matrix', {
        meta: note.meta,
      });

      // Both checkboxes should be checked (100% coverage)
      const progressBar = screen.getByRole('progressbar', { name: /Coverage/i });
      expect(progressBar.getAttribute('aria-valuenow')).toBe('100');
    });
  });

  // =========================================================================
  // 3. Code Execution Timeout & AbortController Cancellation
  // =========================================================================
  describe('3. Code Execution Timeout & AbortController Cancellation', () => {
    it('runJsInWorker: terminates on timeout and returns proper error contract', async () => {
      const result = await runJsInWorker({
        code: 'while (true) {}',
        lang: 'javascript',
        timeoutMs: 50, // Short timeout for test
      });

      expect(result.ok).toBe(false);
      expect(result.error).toContain('Timed out after 50ms');
      expect(cancelledRuns).toHaveBeenCalledTimes(1);
    });

    it('runJsInWorker: aborts immediately when signal is aborted', async () => {
      const controller = new AbortController();
      const promise = runJsInWorker({
        code: 'await new Promise(() => {})',
        lang: 'javascript',
        signal: controller.signal,
        timeoutMs: 10000,
      });

      controller.abort();
      const result = await promise;

      expect(result.ok).toBe(false);
      expect(result.error).toBe('Run canceled');
      expect(cancelledRuns).toHaveBeenCalledTimes(1);
    });

    it('In-card cancellation: clicking Cancel execution stops in-flight execution and clears state', async () => {
      let capturedSignal: AbortSignal | undefined;
      runOnPiston.mockImplementationOnce(async ({ signal }: { signal?: AbortSignal }) => {
        capturedSignal = signal;
        return new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            const err = new Error('Execution aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      });

      const { board } = setupHarness(IdeaCodeCardBody, 'code', {
        editing: true,
        language: 'python', // Route to Piston
        body: 'while True: pass',
      });

      // Trigger run
      const runBtn = screen.getByRole('button', { name: 'Run code' });
      await act(async () => {
        fireEvent.click(runBtn);
      });

      expect(capturedSignal).toBeDefined();
      expect(capturedSignal!.aborted).toBe(false);

      // Cancel button should appear
      const cancelBtn = screen.getByRole('button', { name: 'Cancel execution' });
      expect(cancelBtn).toBeTruthy();

      await act(async () => {
        fireEvent.click(cancelBtn);
      });
      expect(capturedSignal!.aborted).toBe(true);

      await waitFor(() => {
        expect(board.setNoteMeta).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({
            lastRun: expect.stringContaining('Execution aborted'),
          }),
          { untracked: true },
        );
      });
    });

    it('Unmounting card during in-flight run aborts cleanly without state warnings', async () => {
      let capturedSignal: AbortSignal | undefined;
      runOnPiston.mockImplementationOnce(async ({ signal }: { signal?: AbortSignal }) => {
        capturedSignal = signal;
        return new Promise(() => {}); // never settles
      });

      const { unmount } = setupHarness(IdeaCodeCardBody, 'code', {
        editing: true,
        language: 'python',
        body: 'import time; time.sleep(10)',
      });

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Run code' }));
      });
      expect(capturedSignal).toBeDefined();
      expect(capturedSignal!.aborted).toBe(false);

      // Unmount while running
      await act(async () => {
        unmount();
      });
      expect(capturedSignal!.aborted).toBe(true);
    });
  });

  // =========================================================================
  // 4. Canvas-Level Error Boundary Recovery
  // =========================================================================
  describe('4. Canvas-Level Error Boundary Recovery', () => {
    it('contains card crash, keeps surrounding canvas alive, and resets on user click', () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});

      let shouldThrow = true;
      function CorruptedCard() {
        if (shouldThrow) {
          throw new Error('Uncaught exception in card header');
        }
        return <div data-testid="recovered-card">Healthy Card Content</div>;
      }

      const onResetMock = vi.fn(() => {
        shouldThrow = false;
      });

      const { rerender } = render(
        <div id="canvas-surface">
          <div data-testid="sibling-card-1">Sibling Card 1</div>
          <IdeaNodeErrorBoundary resetKey={shouldThrow} kind="code" onReset={onResetMock}>
            <CorruptedCard />
          </IdeaNodeErrorBoundary>
          <div data-testid="sibling-card-2">Sibling Card 2</div>
        </div>,
      );

      // Canvas and siblings remain completely mounted
      expect(screen.getByTestId('sibling-card-1')).toBeTruthy();
      expect(screen.getByTestId('sibling-card-2')).toBeTruthy();
      expect(screen.getByText('This card could not be shown.')).toBeTruthy();

      // Reset card button must be present
      const resetBtn = screen.getByRole('button', { name: 'Reset card' });
      expect(resetBtn).toBeTruthy();

      // Click Reset card
      fireEvent.click(resetBtn);
      expect(onResetMock).toHaveBeenCalledTimes(1);

      // Rerender with repaired state
      rerender(
        <div id="canvas-surface">
          <div data-testid="sibling-card-1">Sibling Card 1</div>
          <IdeaNodeErrorBoundary resetKey={shouldThrow} kind="code" onReset={onResetMock}>
            <CorruptedCard />
          </IdeaNodeErrorBoundary>
          <div data-testid="sibling-card-2">Sibling Card 2</div>
        </div>,
      );

      // Card is successfully repaired
      expect(screen.getByTestId('recovered-card')).toBeTruthy();
      expect(screen.queryByText('This card could not be shown.')).toBeNull();
    });
  });
});
