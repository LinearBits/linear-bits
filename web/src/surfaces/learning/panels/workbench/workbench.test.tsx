import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Writable } from 'node:stream';
import type { ReactElement } from 'react';
import { renderToPipeableStream, renderToStaticMarkup } from 'react-dom/server';
import type { Frame, ProblemPlugin } from '@/core';
import type { Item } from '@/content';
import { WorkspaceProvider } from '@/store/workspace';
import { AuthProvider } from '@/shell/auth/AuthProvider';
import { CodeStudioProvider } from '@/surfaces/learning/learn/studio/CodeStudio';
import { WorkbenchPanelBody, workbenchJoints } from './WorkbenchPanelBody';

import { CanvasStaticProvider, CanvasFrameProvider } from '@/surfaces/collaboration/canvas';

const sourceState = vi.hoisted(() => ({ resolved: true }));

vi.mock('@/lib/run/verifiedLanguages', () => ({
  filterRunnerVerifiedVariants: (_problemId: string, variants: unknown[]) => variants,
}));

vi.mock('@/lib/run/problemSourceAvailability', () => ({
  getProblemSourceAvailability: () => 'available',
  resolveProblemSourceAvailability: async () => true,
  problemSourceLookupId: (item: { id: string; pluginId?: string }) =>
    item.pluginId?.trim() || item.id.trim(),
}));

vi.mock('@/surfaces/learning/learn/problems/codeVariants', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/problems/codeVariants')>();
  return {
    ...actual,
    codeVariantIdentity: () => 'javascript:workbench-test',
    codeVariantMethodLabel: () => null,
    HeaderLangTabs: () => null,
    useCodeVariantSelection: () => ({ active: 0, setActive: () => {} }),
    useProblemCodeVariants: () => ({
      variants: [{ lang: 'javascript', text: 'function solve() { return 0; }' }],
      problem: null,
      resolved: sourceState.resolved,
      unreachable: false,
      retry: () => {},
      selectionKey: 'workbench-test',
      selectionReady: true,
    }),
  };
});

vi.mock('@/surfaces/learning/sync/useProblemBrief', () => ({
  useProblemBrief: () => ({
    brief: { statements: [], points: [], cases: [], runnerCases: [] },
    retry: () => {},
  }),
}));

const stubPlugin = {
  meta: { id: 'test', title: 'Test' },
  tabs: [],
  wires: {},
  inputs: [{ id: 'a', label: 'Example 1', value: {} }],
  record: () => [{ move: { type: 'INIT', caption: 'Start' }, state: {} }],
  View: () => <div data-testid="viz-view">board</div>,
  code: { text: 'function solve() { return 0; }', lang: 'javascript' },
  quiz: [{ q: 'Pick one', choices: [{ label: 'A', correct: true }], explain: 'Because.' }],
} as unknown as ProblemPlugin<any, any>;

const stubItem: Item = {
  id: 'test',
  kind: 'problem',
  title: 'Amount of New Area Painted Each Day',
  difficulty: 'Medium',
  tags: ['Jump Array'],
  status: 'todo',
  prereqs: [],
  courseId: '',
  topicId: '',
  curriculumRole: 'practice',
  requiredForCompletion: true,
  skillIds: ['test'],
  learningObjectives: ['Solve it.'],
  contentVersion: 'v1',
};

const stubPlayer = {
  index: 0,
  total: 1,
  isPlaying: false,
  next: () => {},
  prev: () => {},
  reset: () => {},
  togglePlay: () => {},
  goTo: () => {},
  speed: 1,
  setSpeed: () => {},
  loopStart: null,
  loopEnd: null,
  setLoopStart: () => {},
  setLoopEnd: () => {},
  clearLoop: () => {},
  breakpoints: new Set<number>(),
  toggleBreakpoint: () => {},
  bookmarks: new Map<number, string>(),
  setBookmark: () => {},
  removeBookmark: () => {},
  reversed: false,
  toggleReverse: () => {},
};

const stubFrame: Frame<any> = {
  move: { type: 'INIT', note: 'start', caption: 'Start' },
  state: {},
};

function Harness() {
  return (
    <AuthProvider>
      <WorkspaceProvider>
        <CanvasStaticProvider
          value={{
            plugin: stubPlugin,
            item: stubItem,
            inputId: 'a',
            setInputId: () => {},
            customInput: null,
            setCustomInput: () => {},
            inputFrameCounts: new Map(),
            selectedNode: null,
            setSelectedNode: () => {},
          }}
        >
          <CanvasFrameProvider
            value={{
              frames: [stubFrame],
              player: stubPlayer,
              frame: stubFrame,
              changedKeys: [],
            }}
          >
            <CodeStudioProvider>
              <WorkbenchPanelBody />
            </CodeStudioProvider>
          </CanvasFrameProvider>
        </CanvasStaticProvider>
      </WorkspaceProvider>
    </AuthProvider>
  );
}

/** Waits out the Studio's lazy editor boundary, which a static render leaves on its fallback. */
function renderSettled(element: ReactElement): Promise<string> {
  return new Promise((resolve, reject) => {
    let html = '';
    const sink = new Writable({
      write(chunk, _encoding, done) {
        html += String(chunk);
        done();
      },
      final(done) {
        resolve(html);
        done();
      },
    });
    const stream = renderToPipeableStream(element, {
      // React 19 outlines a large boundary behind its fallback even once it
      // has resolved; inline every boundary so the HTML is the settled page.
      progressiveChunkSize: Number.POSITIVE_INFINITY,
      onAllReady: () => stream.pipe(sink),
      onShellError: reject,
      onError: reject,
    });
  });
}

describe('workbenchJoints', () => {
  it('locks three pieces into a row, tab into socket', () => {
    const joints = workbenchJoints('row');

    expect(joints.problem).toEqual([{ side: 'right', at: 0.5, kind: 'tab', state: 'locked' }]);
    expect(joints.stage.map((joint) => joint.kind)).toEqual(['socket', 'tab']);
    expect(joints.stage.map((joint) => joint.side)).toEqual(['left', 'right']);
    expect(joints.code).toEqual([{ side: 'left', at: 0.5, kind: 'socket', state: 'locked' }]);
  });

  it('moves the stage/code seam to the horizontal edge when stacked', () => {
    const joints = workbenchJoints('stacked');

    expect(joints.stage.map((joint) => joint.side)).toEqual(['left', 'bottom']);
    expect(joints.code[0]?.side).toBe('top');
    expect(joints.code[0]?.kind).toBe('socket');
  });
});

describe('WorkbenchPanelBody', () => {
  beforeEach(() => {
    sourceState.resolved = true;
  });

  it('renders problem, visualizer, and code studio sections', async () => {
    const html = await renderSettled(<Harness />);

    expect(html).toContain('workbench');
    expect(html).toContain('workbench-piece--problem');
    expect(html).toContain('workbench-piece--stage');
    expect(html).toContain('workbench-piece--code');
    expect(html).toContain('Visualizer');
    expect(html).toContain('Code Studio');
    expect(html).toContain('Amount of New Area Painted Each Day');
    expect(html).toContain('Medium');
    expect(html).toContain('board');
    expect(html).toContain('recall-split-editor');
    expect(html).not.toContain('Preparing practice…');
    expect(html).not.toContain('Loading code editor…');
  });

  it('fails closed until authorized source resolution completes', () => {
    sourceState.resolved = false;

    const html = renderToStaticMarkup(<Harness />);

    expect(html).toContain('Preparing practice…');
    expect(html).not.toContain('workbench');
  });
});
