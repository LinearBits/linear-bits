// @vitest-environment happy-dom
import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { CanvasCollabApi } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { CanvasCollabContext } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { panelsConfig } from '@/core/panelRegistry';
import { clearInterviewHostRoom, markInterviewHostRoom } from '@/store/interview/hostRoom';
import {
  interviewPanelVisibility,
  useInterviewVisibility,
  useReferenceGating,
} from './useInterviewVisibility';

describe('interviewPanelVisibility', () => {
  it('shows everything in solo mode', () => {
    expect(interviewPanelVisibility('hints', 'solo', null)).toBe('visible');
    expect(interviewPanelVisibility('copy', 'solo', null)).toBe('visible');
  });

  it('shows everything in collab mode', () => {
    expect(interviewPanelVisibility('hints', 'collab', 'guest')).toBe('visible');
    expect(interviewPanelVisibility('copy', 'collab', 'guest')).toBe('visible');
  });

  it('shows everything for hosts in interview mode', () => {
    expect(interviewPanelVisibility('hints', 'interview', 'host')).toBe('visible');
    expect(interviewPanelVisibility('copy', 'interview', 'host')).toBe('visible');
    expect(interviewPanelVisibility('source', 'interview', 'host')).toBe('visible');
  });

  it('always hides source from candidates', () => {
    expect(interviewPanelVisibility('source', 'interview', 'guest')).toBe('hidden');
    expect(interviewPanelVisibility('source', 'interview', 'player')).toBe('hidden');
  });

  it('hides hints panels from candidates when hideHints is true', () => {
    const settings = { hideHints: true, hideSolutions: false };
    expect(interviewPanelVisibility('hints', 'interview', 'guest', settings)).toBe('hidden');
    expect(interviewPanelVisibility('glossary', 'interview', 'guest', settings)).toBe('hidden');
    expect(
      interviewPanelVisibility('ext-course-workbench-panel', 'interview', 'guest', settings),
    ).toBe('hidden');
  });

  it('shows hints panels when hideHints is false', () => {
    const settings = { hideHints: false, hideSolutions: false };
    expect(interviewPanelVisibility('hints', 'interview', 'guest', settings)).toBe('visible');
    expect(interviewPanelVisibility('glossary', 'interview', 'guest', settings)).toBe('visible');
    expect(
      interviewPanelVisibility('ext-course-workbench-panel', 'interview', 'guest', settings),
    ).toBe('visible');
  });

  it('keeps the merged Reference panel visible until BOTH categories are suppressed', () => {
    // pattern ⊃ cheatsheet + hints: it gates each section in its own body, so the
    // panel survives while either a hint or a solution section can still show.
    expect(
      interviewPanelVisibility('pattern', 'interview', 'guest', {
        hideHints: false,
        hideSolutions: false,
      }),
    ).toBe('visible');
    expect(
      interviewPanelVisibility('pattern', 'interview', 'guest', {
        hideHints: true,
        hideSolutions: false,
      }),
    ).toBe('visible');
    expect(
      interviewPanelVisibility('pattern', 'interview', 'guest', {
        hideHints: false,
        hideSolutions: true,
      }),
    ).toBe('visible');
    expect(
      interviewPanelVisibility('pattern', 'interview', 'guest', {
        hideHints: true,
        hideSolutions: true,
      }),
    ).toBe('hidden');
  });

  it('hides solution panels from candidates when hideSolutions is true', () => {
    const settings = { hideHints: false, hideSolutions: true };
    expect(interviewPanelVisibility('copy', 'interview', 'guest', settings)).toBe('hidden');
    expect(interviewPanelVisibility('cheat', 'interview', 'guest', settings)).toBe('hidden');
    expect(interviewPanelVisibility('cheatsheet', 'interview', 'guest', settings)).toBe('hidden');
    expect(interviewPanelVisibility('complexity', 'interview', 'guest', settings)).toBe('hidden');
    // Studio surfaces built on the reference solution go with them.
    for (const kind of ['workbench', 'code', 'scratch', 'build', 'run', 'overview']) {
      expect(interviewPanelVisibility(kind, 'interview', 'guest', settings)).toBe('hidden');
      expect(
        interviewPanelVisibility(kind, 'interview', 'guest', { ...settings, hideSolutions: false }),
      ).toBe('visible');
    }
  });

  it('classifies every registered panel kind for a candidate with solutions hidden', () => {
    // A new panel kind must be placed here: built on the reference solution
    // (hidden) or not (visible).
    const hidden = new Set([
      // Host-only, always.
      'interview-session',
      'interview-evaluation',
      'interview-room',
      'interview-timeline',
      'interview-scorecard',
      'interview-export',
      'interview-recap',
      'prep-brief',
      'prep-loop',
      'prep-agenda',
      'prep-questions',
      'prep-defaults',
      // Built on the reference solution.
      'copy',
      'complexity',
      'code',
      'scratch',
      'workbench',
      'build',
      'run',
      'overview',
      'design-mermaid',
      'diff',
      'bruteforce-compare',
    ]);
    const visible = new Set([
      'bigo',
      'bookmarks',
      'editor',
      'pattern',
      'pattern-lesson',
      'glossary',
      'compare',
      'path',
      'projects',
      'notes',
      // In-tree extension panels: study takeaways and the pattern/calculator workbench
      // (the workbench hides under hideHints, not hideSolutions).
      'ext-study-journal-panel',
      'ext-course-workbench-panel',
      'whiteboard',
      'collab-code',
      'interview-brief',
      'interview-questions',
      'interview-notes',
      'interview-resume',
      'interview-coverage',
      'block-sim',
      'mastery',
      'mistakes',
      'reflect',
      'edgecases',
      'problem',
      'viz',
      'jigsaw',
      'static-illustration',
      'design-board',
      'problem-card',
      'scene-card',
      'animation-card',
      'article-card',
    ]);
    const settings = { hideHints: false, hideSolutions: true };
    const kinds = panelsConfig.map((panel) => panel.id);
    expect([...kinds].sort()).toEqual([...hidden, ...visible].sort());
    for (const kind of kinds) {
      expect([kind, interviewPanelVisibility(kind, 'interview', 'guest', settings)]).toEqual([
        kind,
        hidden.has(kind) ? 'hidden' : 'visible',
      ]);
    }
  });

  it('shows solution panels when hideSolutions is false', () => {
    const settings = { hideHints: false, hideSolutions: false };
    expect(interviewPanelVisibility('copy', 'interview', 'guest', settings)).toBe('visible');
    expect(interviewPanelVisibility('cheatsheet', 'interview', 'guest', settings)).toBe('visible');
  });

  it('defaults hideHints and hideSolutions to true when settings are undefined', () => {
    expect(interviewPanelVisibility('hints', 'interview', 'guest')).toBe('hidden');
    expect(interviewPanelVisibility('copy', 'interview', 'guest')).toBe('hidden');
  });

  it('leaves unrelated panels visible for candidates', () => {
    const settings = { hideHints: true, hideSolutions: true };
    expect(interviewPanelVisibility('whiteboard', 'interview', 'guest', settings)).toBe('visible');
    expect(interviewPanelVisibility('collab-code', 'interview', 'guest', settings)).toBe('visible');
    expect(interviewPanelVisibility('notes', 'interview', 'guest', settings)).toBe('visible');
  });

  it('hides host channels from candidates in Stage Mode', () => {
    expect(
      interviewPanelVisibility('notes', 'interview', 'guest', undefined, { stageMode: true }),
    ).toBe('hidden');
    expect(
      interviewPanelVisibility('interview-session', 'interview', 'guest', undefined, {
        stageMode: true,
      }),
    ).toBe('hidden');
    expect(
      interviewPanelVisibility('whiteboard', 'interview', 'guest', undefined, { stageMode: true }),
    ).toBe('visible');
  });

  it('hides host channels from candidates in Debrief Mode', () => {
    expect(
      interviewPanelVisibility('notes', 'interview', 'guest', undefined, { debriefMode: true }),
    ).toBe('hidden');
  });

  it('treats spectators as candidates: host-only channels and gated references stay hidden', () => {
    for (const kind of ['source', 'interview-evaluation', 'interview-scorecard', 'prep-brief']) {
      expect(interviewPanelVisibility(kind, 'interview', 'spectator')).toBe('hidden');
    }
    expect(interviewPanelVisibility('hints', 'interview', 'spectator')).toBe('hidden');
    expect(interviewPanelVisibility('copy', 'interview', 'spectator')).toBe('hidden');
    expect(
      interviewPanelVisibility('notes', 'interview', 'spectator', undefined, { stageMode: true }),
    ).toBe('hidden');
    expect(interviewPanelVisibility('whiteboard', 'interview', 'spectator')).toBe('visible');
  });

  it('hides host-only channels while the seat is still unknown', () => {
    expect(interviewPanelVisibility('source', 'interview', null)).toBe('hidden');
    expect(interviewPanelVisibility('interview-scorecard', 'interview', null)).toBe('hidden');
  });

  it('keeps every host-only channel visible for the host', () => {
    for (const kind of ['source', 'interview-evaluation', 'interview-scorecard', 'notes']) {
      expect(
        interviewPanelVisibility(kind, 'interview', 'host', undefined, {
          stageMode: true,
          debriefMode: true,
        }),
      ).toBe('visible');
    }
  });
});

describe('useInterviewVisibility / useReferenceGating', () => {
  afterEach(() => clearInterviewHostRoom());

  function wrapperFor(collab: Partial<CanvasCollabApi>) {
    return ({ children }: { children: ReactNode }) =>
      createElement(CanvasCollabContext.Provider, { value: collab as CanvasCollabApi }, children);
  }
  const interview = {
    kind: 'interview' as const,
    interview: { hideHints: true, hideSolutions: true },
  } as CanvasCollabApi['session'];

  it('gates a spectator like a candidate', () => {
    const wrapper = wrapperFor({ session: interview, role: 'spectator', room: 'ROOM-1' });
    expect(renderHook(() => useInterviewVisibility('source'), { wrapper }).result.current).toBe(
      'hidden',
    );
    expect(renderHook(() => useReferenceGating(), { wrapper }).result.current).toEqual({
      hideHints: true,
      hideSolutions: true,
    });
  });

  it('keeps the recorded host on its panels before the relay names the seat', () => {
    markInterviewHostRoom('ROOM-1');
    const host = wrapperFor({ session: interview, role: null, room: 'ROOM-1' });
    expect(
      renderHook(() => useInterviewVisibility('interview-scorecard'), { wrapper: host }).result
        .current,
    ).toBe('visible');
    expect(renderHook(() => useReferenceGating(), { wrapper: host }).result.current).toEqual({
      hideHints: false,
      hideSolutions: false,
    });

    const stranger = wrapperFor({ session: interview, role: null, room: 'ROOM-2' });
    expect(
      renderHook(() => useInterviewVisibility('interview-scorecard'), { wrapper: stranger }).result
        .current,
    ).toBe('hidden');
  });
});
