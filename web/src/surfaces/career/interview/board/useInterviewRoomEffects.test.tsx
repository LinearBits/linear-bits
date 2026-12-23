/** @vitest-environment happy-dom */
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useInterviewRoomEffects } from './useInterviewRoomEffects';

const state = vi.hoisted(() => ({
  collab: {
    isCollaborating: false,
    isHost: false,
    players: [] as { id: string; name: string; role: string }[],
  },
  activity: [] as unknown[],
  applyJob: vi.fn((_text: string) => ({ ok: true, applied: ['role'], suggested: [] as string[] })),
  interaction: vi.fn(),
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => state.collab,
}));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', () => ({
  useCanvasHostActivity: () => ({ hostCandidateActivity: state.activity }),
}));
vi.mock('@/surfaces/collaboration/collab/sync/useRoomSessionPublish', () => ({
  useRoomSessionPublish: () => {},
}));
vi.mock('./useRoomBoardPersistence', () => ({ useRoomBoardPersistence: () => {} }));
vi.mock('@/surfaces/career/interview/console/sessionTimeline', () => ({
  recordCandidateInteraction: (...args: unknown[]) => state.interaction(...args),
}));
vi.mock('@/surfaces/career/interview/console/prepAutofill', () => ({
  looksLikeJobText: (text: string) => text.startsWith('JOB'),
  applyJobTextToDraft: (text: string) => state.applyJob(text),
}));
vi.mock('@/surfaces/career/interview/console/studioStore', () => ({ useStudioField: () => false }));

function paste(text: string, target: EventTarget = document.body) {
  const event = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
  Object.defineProperty(event, 'clipboardData', { value: { getData: () => text } });
  target.dispatchEvent(event);
  return event;
}

beforeEach(() => {
  vi.clearAllMocks();
  state.collab = { isCollaborating: false, isHost: false, players: [] };
});

describe('useInterviewRoomEffects', () => {
  it('fills the Setup card from a pasted job post during prep, before the board sees it', () => {
    const boardPaste = vi.fn();
    window.addEventListener('paste', boardPaste);
    const reveals: unknown[] = [];
    const onReveal = (event: Event) => reveals.push((event as CustomEvent).detail);
    window.addEventListener('linear-pad:reveal-interview-panel', onReveal);
    renderHook(() => useInterviewRoomEffects({ studyBoard: false }));

    const event = paste('JOB: Senior engineer');
    expect(state.applyJob).toHaveBeenCalledWith('JOB: Senior engineer');
    expect(event.defaultPrevented).toBe(true);
    expect(boardPaste).not.toHaveBeenCalled();
    expect(reveals).toEqual([{ panel: 'setup', add: true }]);

    paste('just a note');
    expect(state.applyJob).toHaveBeenCalledTimes(1);
    expect(boardPaste).toHaveBeenCalledTimes(1);
    window.removeEventListener('paste', boardPaste);
    window.removeEventListener('linear-pad:reveal-interview-panel', onReveal);
  });

  it('logs candidates joining and leaving for the host', () => {
    state.collab = { isCollaborating: true, isHost: true, players: [] };
    const { rerender } = renderHook(() => useInterviewRoomEffects({ studyBoard: false }));
    state.collab = {
      ...state.collab,
      players: [{ id: 'g1', name: 'Casey', role: 'guest' }],
    };
    rerender();
    expect(state.interaction).toHaveBeenCalledWith(
      'Casey joined the interview',
      expect.anything(),
      expect.anything(),
    );
    state.collab = { ...state.collab, players: [] };
    rerender();
    expect(state.interaction).toHaveBeenCalledWith(
      'Casey left the interview',
      expect.anything(),
      expect.anything(),
    );
  });

  it('logs a candidate already in the room when hosting begins (a host reload)', () => {
    state.collab = {
      isCollaborating: false,
      isHost: false,
      players: [{ id: 'g1', name: 'Casey', role: 'guest' }],
    };
    const { rerender } = renderHook(() => useInterviewRoomEffects({ studyBoard: false }));
    expect(state.interaction).not.toHaveBeenCalled();
    state.collab = { ...state.collab, isCollaborating: true, isHost: true };
    rerender();
    expect(state.interaction).toHaveBeenCalledWith(
      'Casey joined the interview',
      expect.anything(),
      expect.anything(),
    );
  });
});
