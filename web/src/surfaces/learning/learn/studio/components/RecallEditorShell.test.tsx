// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Item } from '@/content';
import { CanvasStaticContext, type CanvasStatic } from '@/lib/canvas/canvasContext';
import { PracticeAccessContext } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import type { EditorPrefs } from '@/store/user-prefs';
import { RecallEditorShell } from './RecallEditorShell';

// The twin CodeMirror panes are irrelevant here; what matters is which slot the
// shell fills — the run bar, or the notice that replaces it.
const authState = vi.hoisted(() => ({
  current: null as null | {
    configured: boolean;
    loading: boolean;
    isAnonymous: boolean;
    userId: string;
  },
}));

vi.mock('@/platform/session/authContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/session/authContext')>()),
  useAuthOptional: () => authState.current,
}));

const meterState = vi.hoisted(() => ({ runLocked: false }));

// A signed-in viewer makes the real meter read the billing catalog.
vi.mock('@/surfaces/learning/learn/studio/components/runner/runMeter', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/surfaces/learning/learn/studio/components/runner/runMeter')
  >()),
  useRunMeter: () => ({
    allowRun: () => true,
    handleDenial: vi.fn(),
    noteCharged: vi.fn(),
    dismiss: vi.fn(),
    denial: null,
    runLocked: meterState.runLocked,
    planPending: false,
    planUnconfirmed: false,
    walletPending: false,
  }),
}));

vi.mock('@/components/code/CodeRecallEditor', () => ({
  CodeRecallEditor: ({
    showRunBar = true,
    practiceLockedNotice,
    runProblemId,
    runExpectedProfileId,
    runLock,
  }: {
    showRunBar?: boolean;
    practiceLockedNotice?: ReactNode;
    runProblemId?: string;
    runExpectedProfileId?: string;
    runLock?: { wrapGlyph: (glyph: ReactNode) => ReactNode; srSuffix: string };
  }) => {
    const play = <svg data-testid="run-play" />;
    return (
      <div
        data-testid="recall-editor"
        data-run-problem-id={runProblemId ?? ''}
        data-run-profile-id={runExpectedProfileId ?? ''}
      >
        {practiceLockedNotice ??
          (showRunBar ? (
            <div data-testid="recall-run-bar" aria-label={`Run${runLock?.srSuffix ?? ''}`}>
              {runLock ? runLock.wrapGlyph(play) : play}
              Run
            </div>
          ) : null)}
      </div>
    );
  },
}));

vi.mock('./RecallToolbar', () => ({
  RecallToolbar: () => <div data-testid="recall-toolbar">controls</div>,
}));

vi.mock('@/surfaces/learning/learn/premium/PracticeLockedNotice', () => ({
  PracticeLockedNotice: ({ drill }: { drill?: string }) => (
    <div data-testid="practice-locked-notice">{drill} is locked</div>
  ),
}));

const EDITOR_PREFS: EditorPrefs = {
  vim: false,
  wrap: false,
  autoFormat: true,
  splitPct: 50,
  recallCompact: true,
  lineStatusGutter: true,
  followTyping: true,
  syncScroll: true,
  linkedCursor: true,
  recallFooterOpen: true,
  fontSize: 12,
  lineHeight: 'normal',
  showLineNumbers: true,
  highlightChanges: true,
  recallIgnoreWhitespace: true,
  strictRecall: false,
};

function renderShell(access: React.ContextType<typeof PracticeAccessContext>) {
  return render(
    <PracticeAccessContext.Provider value={access}>
      <RecallEditorShell
        reference="func solve() {}"
        draft=""
        lang="go"
        editorPrefs={EDITOR_PREFS}
        setEditorPrefs={vi.fn()}
        blind={false}
        setBlind={vi.fn()}
        peek={false}
        setPeek={vi.fn()}
        persistDraft={vi.fn()}
        timerRunning={false}
        setTimerRunning={vi.fn()}
        scorePct={0}
        onDraftChange={vi.fn()}
      />
    </PracticeAccessContext.Provider>,
  );
}

describe('RecallEditorShell practice gate', () => {
  it('keeps the run bar for a viewer who may practise', () => {
    renderShell({ state: 'open' });

    expect(screen.getByTestId('recall-run-bar')).toBeTruthy();
    expect(screen.queryByTestId('practice-locked-notice')).toBeNull();
  });

  it('replaces the run bar with the notice for a locked viewer', () => {
    renderShell({ state: 'locked', reason: 'sign-in' });

    // Typing into the attempt pane is harmless, so the editor itself stays.
    expect(screen.getByTestId('recall-editor')).toBeTruthy();
    expect(screen.queryByTestId('recall-run-bar')).toBeNull();
    expect(screen.getByTestId('practice-locked-notice')).toBeTruthy();
  });
});

describe('RecallEditorShell run identity', () => {
  it('sends the problem and account with recall runs so the server lock applies', () => {
    authState.current = { configured: true, loading: false, isAnonymous: false, userId: 'user-1' };
    try {
      const canvas = { item: { id: 'two-sum' } as Item } as unknown as CanvasStatic;
      render(
        <CanvasStaticContext.Provider value={canvas}>
          <PracticeAccessContext.Provider value={{ state: 'open' }}>
            <RecallEditorShell
              reference="func solve() {}"
              draft=""
              lang="go"
              editorPrefs={EDITOR_PREFS}
              setEditorPrefs={vi.fn()}
              blind={false}
              setBlind={vi.fn()}
              peek={false}
              setPeek={vi.fn()}
              persistDraft={vi.fn()}
              timerRunning={false}
              setTimerRunning={vi.fn()}
              scorePct={0}
              onDraftChange={vi.fn()}
            />
          </PracticeAccessContext.Provider>
        </CanvasStaticContext.Provider>,
      );

      const editor = screen.getByTestId('recall-editor');
      expect(editor.getAttribute('data-run-problem-id')).toBe('two-sum');
      expect(editor.getAttribute('data-run-profile-id')).toBe('user-1');
    } finally {
      authState.current = null;
    }
  });
});

describe('RecallEditorShell run lock', () => {
  it('pins the Pro lock to Run only once the meter has resolved it locked', () => {
    meterState.runLocked = true;
    try {
      renderShell({ state: 'open' });
      const bar = screen.getByTestId('recall-run-bar');
      expect(bar.querySelector('[data-testid="run-play"]')).not.toBeNull();
      expect(bar.querySelector('[data-pro-lock="lock"]')).not.toBeNull();
      expect(bar.getAttribute('aria-label')).toBe('Run (locked)');
    } finally {
      meterState.runLocked = false;
    }
  });

  it('leaves Run unmarked for a viewer who holds it', () => {
    renderShell({ state: 'open' });
    expect(screen.getByTestId('recall-run-bar').querySelector('[data-pro-lock]')).toBeNull();
  });
});
