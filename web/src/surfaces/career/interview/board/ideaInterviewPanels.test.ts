/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import type { IdeaBoardSnapshot, IdeaNote } from './ideaBoardDocument';
import { searchCatalog } from './ideaNodeCatalog';
import { BOARD_PRESETS } from './ideaBoardPresets';
import {
  INTERVIEW_PANELS,
  REVEAL_INTERVIEW_PANEL_EVENT,
  interviewPanelForKind,
  interviewPanelOf,
  requestInterviewPanel,
  withoutInterviewCards,
} from './ideaInterviewPanels';

const note = (id: string, kind: IdeaNote['kind'], sectionId: string | null = null): IdeaNote =>
  ({ id, kind, sectionId, meta: {} }) as unknown as IdeaNote;

describe('interview panels', () => {
  it('maps every retired canvas channel and prep section to a board tool', () => {
    expect(interviewPanelForKind('prep-loop')).toBe('setup');
    expect(interviewPanelForKind('prep-questions')).toBe('plan');
    expect(interviewPanelForKind('prep-defaults')).toBe('launch');
    expect(interviewPanelForKind('interview-evaluation')).toBe('scorecard');
    expect(interviewPanelForKind('interview-export')).toBe('recap');
    expect(interviewPanelForKind('whiteboard')).toBeNull();
  });

  it('falls back to the question bank for a card without a known tool', () => {
    expect(interviewPanelOf({ meta: {} }).id).toBe('questions');
    expect(interviewPanelOf({ meta: { panel: 'scorecard' } }).id).toBe('scorecard');
  });

  it('asks the board for a tool by event', () => {
    const seen = vi.fn();
    window.addEventListener(REVEAL_INTERVIEW_PANEL_EVENT, (event) =>
      seen((event as CustomEvent).detail),
    );
    requestInterviewPanel('recap');
    expect(seen).toHaveBeenCalledWith({ panel: 'recap', add: true });
  });

  it('keeps interviewer tools, their links and their own sections off a candidate board', () => {
    const board: IdeaBoardSnapshot = {
      notes: [
        note('score', 'interview', 'debrief'),
        note('code', 'code', 'live'),
        note('notes', 'interview', 'live'),
      ],
      sections: [
        { id: 'debrief' } as IdeaBoardSnapshot['sections'][number],
        { id: 'live' } as IdeaBoardSnapshot['sections'][number],
        { id: 'empty' } as IdeaBoardSnapshot['sections'][number],
      ],
      links: [
        { id: 'a', source: 'code', target: 'notes' } as IdeaBoardSnapshot['links'][number],
        { id: 'b', source: 'code', target: 'code' } as IdeaBoardSnapshot['links'][number],
      ],
      timerEndsAt: null,
    };
    const view = withoutInterviewCards(board);
    expect(view.notes.map((item) => item.id)).toEqual(['code']);
    expect(view.links.map((item) => item.id)).toEqual(['b']);
    expect(view.sections.map((item) => item.id)).toEqual(['live', 'empty']);
    const plain = { ...board, notes: [note('code', 'code')] };
    expect(withoutInterviewCards(plain)).toBe(plain);
  });

  it('offers every tool in the components catalog and keeps private forms out of the interview room template', () => {
    for (const panel of INTERVIEW_PANELS) {
      expect(
        searchCatalog(panel.label).some((item) => item.id === `interview-tool-${panel.id}`),
      ).toBe(true);
    }
    const room = BOARD_PRESETS.find((preset) => preset.id === 'interview-room')!;
    const tools = room.notes
      .filter((item) => item.kind === 'interview')
      .map((item) => item.meta?.panel);
    expect(tools).toEqual([]);
    expect(room.notes.some((item) => item.kind === 'code')).toBe(true);
    expect(room.notes.some((item) => item.kind === 'whiteboard')).toBe(true);
  });
});
