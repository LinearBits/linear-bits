// @vitest-environment happy-dom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import { CanvasStaticProvider } from '@/surfaces/collaboration/canvas';
import type { CatalogItemAccessState } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import type { CodeStudioPhase } from '@/store/user-prefs';

const access = vi.hoisted(() => ({ value: { state: 'open' } as CatalogItemAccessState }));
const recallAttempt = vi.hoisted(() => ({ invalidate: vi.fn() }));

vi.mock('@/store/study/runRecallAttempt', () => ({
  invalidateRunRecallAttempt: recallAttempt.invalidate,
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  return { ...actual, useCatalogItemAccess: () => access.value };
});

vi.mock('@/surfaces/learning/learn/premium/PracticeLockedNotice', async () => {
  const { usePracticeAccess } = await import('@/surfaces/learning/learn/premium/CatalogItemGate');
  return {
    PracticeLockedNotice: ({ drill }: { drill?: string }) => {
      const seen = usePracticeAccess();
      return (
        <div
          data-testid="practice-locked-notice"
          data-drill={drill}
          data-access={seen.state === 'locked' ? `locked:${seen.reason}` : seen.state}
        />
      );
    },
  };
});

const studio = vi.hoisted(() => ({ phase: 'reassemble' as CodeStudioPhase }));

vi.mock('./hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => ({
    reference: 'func main() {}',
    code: { lang: 'go' },
    theme: 'light',
    active: 0,
    streak: 0,
  }),
  useCodeStudioDraft: () => ({
    draft: '',
    blind: false,
    setBlind: () => undefined,
    peek: false,
    setPeek: () => undefined,
    persistDraft: () => undefined,
    score: 0,
    timerRunning: false,
    setTimerRunning: () => undefined,
  }),
  useCodeStudioEditor: () => ({
    editorPrefs: { recallCompact: false },
    setEditorPrefs: () => undefined,
    draftViewRef: { current: null },
    formatBothRef: { current: null },
    foldBothRef: { current: null },
    copied: false,
    copyRef: async () => undefined,
  }),
  useCodeStudioPhase: () => ({
    phase: studio.phase,
    phaseTransition: false,
    pieces: [{ id: 'a', code: 'a := 1', role: 'stmt' }],
    reassembleKey: 0,
    onReassembleComplete: () => undefined,
    savedReassembleProgress: null,
    nextLabel: 'Next',
    phaseLocked: false,
    hasReassemble: true,
    resetReassemble: () => undefined,
    goToPhase: () => undefined,
    struggle: { struggling: false, intervention: 'none' },
  }),
}));

vi.mock('./hooks/useRecallDraftHandler', () => ({
  useRecallDraftHandler: () => () => undefined,
}));

vi.mock('@linearbits/code-puzzle/ReassemblePane', () => ({
  ReassemblePane: () => <div data-testid="reassemble-pane" />,
}));

vi.mock('./components/RecallEditorShell', () => ({
  RecallEditorShell: () => <div data-testid="recall-shell" />,
}));

vi.mock('@/store/workspace', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/workspace')>();
  return { ...actual, useWorkspaceAppearance: () => ({ theme: 'light', themePreset: 'default' }) };
});

import { CodeStudioBody } from './CodeStudio';

const item = { id: 'two-sum', title: 'Two Sum', tags: [], kind: 'problem' } as unknown as Item;

function renderBody() {
  return render(
    <CanvasStaticProvider value={{ plugin: { meta: { id: item.id }, inputs: [] }, item } as never}>
      <CodeStudioBody />
    </CanvasStaticProvider>,
  );
}

describe('CodeStudioBody practice gate', () => {
  beforeEach(() => {
    access.value = { state: 'open' };
    studio.phase = 'reassemble';
  });
  afterEach(cleanup);

  it('runs each phase for an entitled viewer', async () => {
    const phases: Array<[CodeStudioPhase, string]> = [
      ['reassemble', 'reassemble-pane'],
      ['recall', 'recall-shell'],
    ];
    for (const [phase, testId] of phases) {
      studio.phase = phase;
      const { unmount } = renderBody();
      expect(await screen.findByTestId(testId)).toBeTruthy();
      unmount();
    }
  });

  it('withholds every phase and names the one that was asked for', () => {
    access.value = { state: 'locked', reason: 'sign-in' };
    const phases: Array<[CodeStudioPhase, string, string]> = [
      ['reassemble', 'reassemble-pane', 'Structure'],
      ['recall', 'recall-shell', 'Recall'],
    ];
    for (const [phase, testId, drill] of phases) {
      studio.phase = phase;
      const { unmount } = renderBody();
      expect(screen.queryByTestId(testId)).toBeNull();
      expect(screen.getByTestId('practice-locked-notice').getAttribute('data-drill')).toBe(drill);
      unmount();
    }
  });

  it('publishes the reason for hosts mounted outside a gate (workbench, code panel)', () => {
    access.value = { state: 'locked', reason: 'plan' };
    renderBody();
    expect(screen.getByTestId('practice-locked-notice').getAttribute('data-access')).toBe(
      'locked:plan',
    );
  });

  it('keeps the drill shut while entitlements resolve', () => {
    access.value = { state: 'resolving' };
    renderBody();
    expect(screen.queryByTestId('reassemble-pane')).toBeNull();
    expect(screen.getByTestId('code-studio-locked')).toBeTruthy();
  });
});
