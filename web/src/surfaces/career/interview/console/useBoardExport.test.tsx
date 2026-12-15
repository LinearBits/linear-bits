/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { addIdeaNote } from '../board/ideaBoardDocument';
import { resetLocalIdeaBoard } from '../board/localIdeaBoardDoc';
import { useBoardExport } from './useBoardExport';

const state = vi.hoisted(() => ({ doc: null as unknown }));
vi.mock('@/surfaces/collaboration/collab/yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({ doc: state.doc }),
}));
const downloads = vi.hoisted(() => ({ markdown: vi.fn(), blob: vi.fn() }));
vi.mock('../board/ideaBoardExport', () => ({
  downloadBoardMarkdown: (...args: unknown[]) => downloads.markdown(...args),
}));
vi.mock('@/lib/utils/downloadBlob', () => ({
  downloadBlob: (...args: unknown[]) => downloads.blob(...args),
}));

beforeEach(() => {
  state.doc = null;
  vi.clearAllMocks();
});
afterEach(() => resetLocalIdeaBoard());

describe('useBoardExport', () => {
  it('exports the room board and keeps it after the room closes, without tool cards', () => {
    const room = new Y.Doc();
    addIdeaNote(room, { x: 0, y: 0 }, 'guest', null, { kind: 'code', title: 'Candidate code' });
    addIdeaNote(room, { x: 0, y: 0 }, 'host', null, {
      kind: 'interview',
      title: 'Scorecard',
      meta: { panel: 'scorecard' },
    });
    state.doc = room;
    const { result, rerender } = renderHook(() => useBoardExport());
    expect(result.current.hasBoard).toBe(true);

    state.doc = null; // the interviewer ended the session
    rerender();
    act(() => result.current.doExport('md'));
    const markdown = downloads.markdown.mock.lastCall?.[1] as string;
    expect(markdown).toContain('Candidate code');
    expect(markdown).not.toContain('Scorecard');
    expect(result.current.status).toBe('Markdown downloaded.');

    act(() => result.current.doExport('json'));
    expect(downloads.blob.mock.lastCall?.[0]).toMatch(/\.json$/);
  });

  it('says so instead of exporting an empty board', () => {
    const { result } = renderHook(() => useBoardExport());
    expect(result.current.hasBoard).toBe(false);
    act(() => result.current.doExport('md'));
    expect(downloads.markdown).not.toHaveBeenCalled();
    expect(result.current.status).toMatch(/empty/);
  });
});
