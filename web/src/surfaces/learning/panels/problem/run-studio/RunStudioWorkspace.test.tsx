/**
 * @vitest-environment happy-dom
 */
import { act, render } from '@testing-library/react';
import { memo, type ComponentProps, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const renders = vi.hoisted(() => ({ console: 0 }));

vi.mock('./RunIoSection', () => ({
  // Same shallow-compare memo as the real console, counting the renders it lets through.
  RunIoSection: memo(function RunIoSectionProbe() {
    renders.console += 1;
    return null;
  }),
}));
vi.mock('./RunStudioFooter', () => ({ RunStudioFooter: () => null }));
vi.mock('./RunProblemInfo', () => ({ RunProblemInfo: () => null }));
vi.mock('./RunResultsPane', () => ({ RunResultsPane: () => null }));
vi.mock('./RunDebugPanel', () => ({ RunDebugPanel: () => null }));
vi.mock('./ReferencePeek', () => ({ ReferencePeek: () => null }));
vi.mock('./RunPuzzleStage', () => ({ RunPuzzleStage: () => null }));
vi.mock('@/components/code', () => ({
  CodeMirrorEditor: () => null,
  HighlightedCode: () => null,
}));
vi.mock('@/surfaces/collaboration/canvas', () => ({ EmptyState: () => null }));
vi.mock('@/surfaces/learning/learn/studio/components/typealong', () => ({
  TypeAlongSessionCanvas: () => null,
  TypeAlongHudRail: () => null,
}));
vi.mock('@/styles/ensureWorkspaceCss', () => ({
  ensureTypeAlongCssLoaded: () => Promise.resolve(),
}));
vi.mock('@/shell/ErrorBoundary', () => ({
  ErrorBoundary: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/surfaces/learning/learn/ai/AiCoachPanel', () => ({ AiCoachPanel: () => null }));
vi.mock('@/surfaces/learning/learn/ai/useAiCoachAvailable', () => ({
  useAiCoachAvailable: () => true,
}));

import { createRunCursorStore } from './runCursorStore';
import { RunStudioWorkspace } from './RunStudioWorkspace';

type Props = ComponentProps<typeof RunStudioWorkspace>;

const workbench = {
  layout: {
    problemPct: 27,
    belowPct: 57,
    besidePct: 66,
    placement: 'bottom',
    consoleOpen: null,
  },
  patchLayout: () => {},
  problemOpen: true,
  setProblemOpen: () => {},
  resetLayout: () => {},
  savedCases: { cases: [], active: null } as unknown as Props['workbench']['savedCases'],
  cursor: createRunCursorStore(),
  paletteOpen: false,
  openPalette: () => {},
  closePalette: () => {},
  setConsoleOpen: () => {},
  onKeyDownCapture: () => false,
} satisfies Props['workbench'];

const noop = () => {};

function workspaceProps(): Props {
  return {
    workbench,
    narrowBody: false,
    focusMode: false,
    guidedTyping: false,
    debugMode: false,
    puzzleMode: false,
    puzzleDrill: 'order' as unknown as Props['puzzleDrill'],
    setPuzzleDrill: noop,
    typeAlongSessionId: 'session',
    setGuidedTypingMode: noop,
    showHarness: false,
    prepared: { ok: true, program: { entrypoint: 'twoSum', harness: '' } },
    lang: 'go',
    draft: 'func twoSum() {}',
    starterAvailable: true,
    onCodeChange: noop,
    theme: 'dark',
    themePreset: 'default',
    vimEnabled: false,
    editorPrefs: {} as Props['editorPrefs'],
    languageAutocompleteEnabled: false,
    ghostEnabled: false,
    reference: '',
    methodLabel: 'Reference',
    alternativeMethodSelected: false,
    primaryMethodSource: null,
    editorViewRef: { current: null },
    referenceOpen: false,
    referenceTab: 'reference',
    setReferenceTab: noop,
    diffIgnoreSpaces: true,
    setDiffIgnoreSpaces: noop,
    diffIgnoreNewlines: true,
    setDiffIgnoreNewlines: noop,
    referenceDiff: null,
    setReferenceOpen: noop,
    debug: {} as Props['debug'],
    debugSupported: true,
    draftLines: ['func twoSum() {}'],
    testCases: [],
    completionTracked: true,
    caseId: 'custom',
    selectCase: noop,
    exitDebugMode: noop,
    ioOpen: true,
    ioExpanded: false,
    setIoExpanded: noop,
    inputOpen: true,
    setInputOpen: noop,
    consoleTab: 'result',
    setConsoleTab: noop,
    resultStatus: '',
    consoleTone: 'idle' as Props['consoleTone'],
    passedCaseIds: new Set<string>(),
    suiteReport: null,
    verificationState: { status: 'idle' } as Props['verificationState'],
    selectedCase: null,
    selectedInputText: '',
    onCustomChange: noop,
    parsedInput: { ok: true, value: { nums: [1, 2] } },
    onLabPick: noop,
    result: null,
    outputCopied: false,
    copyOutput: noop,
    markdownCopied: false,
    copyMarkdown: noop,
    clear: noop,
    clearSuiteReport: noop,
    setWarning: noop,
    warning: null,
    suiteRunning: false,
    canonicalCaseCount: 0,
    running: false,
    runUnavailableReason: null,
    outputMatches: null,
    actualOutput: '',
    verdict: null,
    compileLineOffset: 0,
    onJumpToLine: noop,
    item: { id: 'two-sum', title: 'Two Sum' } as unknown as Props['item'],
    testEvidence: { passed: 0, total: 0, latest: 'idle' },
    solutionReview: {} as Props['solutionReview'],
  };
}

beforeEach(() => {
  renders.console = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('RunStudioWorkspace layout', () => {
  it('stacks the problem, editor, and results on phone viewports', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 767px)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    const { container } = render(<RunStudioWorkspace {...workspaceProps()} />);

    expect(container.querySelector('.tal-run__workspace')?.getAttribute('data-layout')).toBe(
      'stacked',
    );
  });

  it('stacks when the workspace becomes narrower than its two-column layout', () => {
    let notifyResize: ((width: number) => void) | undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          notifyResize = (width) =>
            callback([{ contentRect: { width } } as ResizeObserverEntry], this as ResizeObserver);
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    const { container } = render(<RunStudioWorkspace {...workspaceProps()} />);
    const workspace = container.querySelector('.tal-run__workspace');
    expect(workspace?.getAttribute('data-layout')).toBe('rows');
    act(() => notifyResize?.(820));
    expect(workspace?.getAttribute('data-layout')).toBe('stacked');
  });
});

describe('RunStudioWorkspace console memo', () => {
  it('does not re-render the console when a parent render changes none of its inputs', () => {
    // A timer tick re-renders the bar — a new toolbar element — with every
    // console input unchanged.
    const props = workspaceProps();
    const { rerender } = render(<RunStudioWorkspace {...props} />);
    expect(renders.console).toBe(1);

    rerender(<RunStudioWorkspace {...props} toolbar={<div />} />);
    rerender(<RunStudioWorkspace {...props} toolbar={<div />} />);

    expect(renders.console).toBe(1);
  });

  it('lets a keystroke through to the console only while the Debug tab shows the draft', () => {
    const props = workspaceProps();
    const { rerender } = render(<RunStudioWorkspace {...props} />);

    rerender(<RunStudioWorkspace {...props} draftLines={['func twoSum() {', '}']} />);
    expect(renders.console).toBe(1);

    rerender(
      <RunStudioWorkspace {...props} consoleTab="debug" draftLines={['func twoSum() {', '}']} />,
    );
    expect(renders.console).toBe(2);
    rerender(<RunStudioWorkspace {...props} consoleTab="debug" draftLines={['func a() {}']} />);
    expect(renders.console).toBe(3);
  });
});
