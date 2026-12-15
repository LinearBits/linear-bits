import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import {
  addIdeaLink,
  addIdeaNote,
  addIdeaSection,
  IDEA_NOTE_LIMIT,
  IDEA_SECTION_LIMIT,
  readIdeaBoard,
  updateIdeaNote,
  updateIdeaSection,
} from './ideaBoardDocument';
import type { Rect } from './ideaBoardGeometry';
import { rollupMetric } from './ideaMetricNode';
import { sectionInsetTop } from './ideaSectionActions';
import {
  BOARD_PRESETS,
  applyBoardBlueprint,
  applyBoardPreset,
  blueprintBounds,
  blueprintCardSize,
  searchBoardPresets,
  type BlueprintBoard,
  type BoardPreset,
} from './ideaBoardPresets';

function fakeBoard(options: { refuseNotesAfter?: number } = {}) {
  const calls: string[] = [];
  let next = 0;
  let notes = 0;
  const board = {
    checkpoint: vi.fn(() => {
      calls.push('checkpoint');
    }),
    addSection: vi.fn((_point: { x: number; y: number }) => {
      calls.push('addSection');
      return `section-${++next}`;
    }),
    updateSection: vi.fn(),
    addNote: vi.fn(
      (_point: { x: number; y: number }, _sectionId?: string | null, _preset?: object) => {
        calls.push('addNote');
        if (options.refuseNotesAfter !== undefined && notes >= options.refuseNotesAfter)
          return undefined;
        notes++;
        return `note-${++next}`;
      },
    ),
    updateNote: vi.fn(),
    updateNoteBlocks: vi.fn(),
    addLink: vi.fn(() => {
      calls.push('addLink');
      return `link-${++next}`;
    }),
  };
  return { board, asBoard: board as unknown as BlueprintBoard, calls };
}

const preset = (id: string): BoardPreset => {
  const found = BOARD_PRESETS.find((entry) => entry.id === id);
  if (!found) throw new Error(`missing preset ${id}`);
  return found;
};

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('board presets', () => {
  it('ships at least twelve templates with unique ids, including the required ones', () => {
    expect(BOARD_PRESETS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(BOARD_PRESETS.map((entry) => entry.id)).size).toBe(BOARD_PRESETS.length);
    for (const id of [
      'interview-room',
      'coding-interview',
      'system-design',
      'behavioral-star',
      'hiring-evidence-tree',
      'debrief-calibration',
      'retro',
      'brainstorm',
      'mind-map',
      'decision-matrix',
      'problem-solving',
      'study-plan',
      'kanban',
    ])
      expect(preset(id).title).toBeTruthy();
  });

  it.each(BOARD_PRESETS.map((entry) => [entry.id, entry] as const))(
    '%s is internally consistent',
    (_id, entry) => {
      expect(entry.description.length).toBeGreaterThan(10);
      expect(entry.notes.length).toBeGreaterThan(0);
      const sectionKeys = new Set(entry.sections.map((section) => section.key));
      const noteKeys = new Set(entry.notes.map((note) => note.key));
      expect(sectionKeys.size).toBe(entry.sections.length);
      expect(noteKeys.size).toBe(entry.notes.length);
      for (const section of entry.sections) {
        expect(section.width).toBeGreaterThanOrEqual(340);
        expect(section.width).toBeLessThanOrEqual(1600);
        expect(section.height).toBeGreaterThanOrEqual(280);
        expect(section.height).toBeLessThanOrEqual(2000);
        expect((section.label ?? '').length).toBeLessThanOrEqual(32);
      }
      const rects = entry.notes.map((note) => ({
        key: note.key,
        rect: { x: note.x, y: note.y, ...blueprintCardSize(note) },
      }));
      for (const note of entry.notes) {
        if (!note.sectionKey) continue;
        expect(sectionKeys.has(note.sectionKey)).toBe(true);
        const section = entry.sections.find((item) => item.key === note.sectionKey)!;
        const size = blueprintCardSize(note);
        // Cards sit inside their frame, below the header and its (wrapped) description.
        expect(note.x).toBeGreaterThanOrEqual(section.x);
        expect(note.y).toBeGreaterThanOrEqual(
          section.y +
            sectionInsetTop({ width: section.width, description: section.description ?? '' }),
        );
        expect(note.x + size.width).toBeLessThanOrEqual(section.x + section.width);
        expect(note.y + size.height).toBeLessThanOrEqual(section.y + section.height);
      }
      for (let a = 0; a < rects.length; a++)
        for (let b = a + 1; b < rects.length; b++)
          expect(
            overlaps(rects[a]!.rect, rects[b]!.rect),
            `${rects[a]!.key} overlaps ${rects[b]!.key}`,
          ).toBe(false);
      for (let a = 0; a < entry.sections.length; a++)
        for (let b = a + 1; b < entry.sections.length; b++)
          expect(overlaps(entry.sections[a]!, entry.sections[b]!)).toBe(false);
      for (const link of entry.links) {
        expect(noteKeys.has(link.from)).toBe(true);
        expect(noteKeys.has(link.to)).toBe(true);
        expect(link.from).not.toBe(link.to);
        if (link.weight !== undefined) {
          expect(link.weight).toBeGreaterThanOrEqual(-1);
          expect(link.weight).toBeLessThanOrEqual(1);
        }
      }
    },
  );

  it('models hiring evidence as a weighted metrics tree', () => {
    const tree = preset('hiring-evidence-tree');
    const tiers = tree.notes
      .filter((note) => note.kind === 'metric')
      .map((note) => note.meta?.tier);
    expect(tiers).toContain('input');
    expect(tiers).toContain('criterion');
    expect(tiers.filter((tier) => tier === 'north-star')).toHaveLength(1);
    const hire = tree.notes.find((note) => note.meta?.tier === 'north-star')!;
    expect(hire.title).toBe('Hire signal');
    const intoHire = tree.links.filter((link) => link.to === hire.key);
    expect(intoHire.length).toBe(3);
    expect(intoHire.every((link) => typeof link.weight === 'number')).toBe(true);
    expect(intoHire.reduce((sum, link) => sum + (link.weight ?? 0), 0)).toBeCloseTo(1);
  });

  it('computes a hire signal once applied to a real board', () => {
    const doc = new Y.Doc();
    const board = {
      checkpoint: () => undefined,
      addSection: (point: { x: number; y: number }) => addIdeaSection(doc, point),
      updateSection: (id: string, change: Parameters<typeof updateIdeaSection>[2]) =>
        updateIdeaSection(doc, id, change),
      addNote: (
        point: { x: number; y: number },
        sectionId: string | null,
        notePreset: Parameters<typeof addIdeaNote>[4],
      ) => addIdeaNote(doc, point, 'me', sectionId, notePreset),
      updateNote: (id: string, change: Parameters<typeof updateIdeaNote>[2]) =>
        updateIdeaNote(doc, id, change),
      updateNoteBlocks: () => undefined,
      addLink: (
        source: string,
        target: string,
        style?: Parameters<typeof addIdeaLink>[3],
        label?: string,
      ) => addIdeaLink(doc, source, target, style, label),
    } as unknown as BlueprintBoard;
    applyBoardPreset(board, preset('hiring-evidence-tree'), { x: 0, y: 0 });
    const snapshot = readIdeaBoard(doc);
    const byTitle = (title: string) => snapshot.notes.find((note) => note.title === title)!;
    const value = (title: string) =>
      rollupMetric(byTitle(title).id, snapshot.notes, snapshot.links).value;
    // technical = 4 × (0.875 × 0.6 + 0.75 × 0.4); teamwork = 4 × (1 × 0.6 + 0.75 × 0.4)
    expect(value('Technical bar')).toBeCloseTo(3.3);
    expect(value('Works well with others')).toBeCloseTo(3.6);
    expect(value('Level fit')).toBeCloseTo(3);
    expect(value('Hire signal')).toBeCloseTo(3.33);
    expect(
      rollupMetric(byTitle('Coding round').id, snapshot.notes, snapshot.links).evidence,
    ).toEqual({ support: 1, against: 1 });
  });

  it('pre-sets kanban card status per lane', () => {
    const board = preset('kanban');
    const statusIn = (sectionKey: string) =>
      board.notes.filter((note) => note.sectionKey === sectionKey).map((note) => note.status);
    expect(statusIn('todo').every((status) => status === 'open')).toBe(true);
    expect(statusIn('doing')).toEqual(['working']);
    expect(statusIn('done')).toEqual(['done']);
  });
});

describe('searchBoardPresets', () => {
  it('returns everything for an empty query', () => {
    expect(searchBoardPresets('')).toHaveLength(BOARD_PRESETS.length);
  });

  it('matches title, keywords and section names; every word must match', () => {
    // "star" is also a hiring-tree keyword (north star); the title match ranks first.
    expect(searchBoardPresets('STAR').map((entry) => entry.id)).toEqual([
      'behavioral-star',
      'hiring-evidence-tree',
    ]);
    expect(searchBoardPresets('metrics tree').map((entry) => entry.id)).toEqual([
      'hiring-evidence-tree',
    ]);
    expect(searchBoardPresets('kanban doing').map((entry) => entry.id)).toEqual(['kanban']);
    expect(searchBoardPresets('kanban zebra')).toEqual([]);
  });

  it('searches the latest fields of a custom preset', () => {
    const custom = { ...BOARD_PRESETS[0]!, title: 'customfirsttoken' };
    expect(searchBoardPresets('customfirsttoken', 'all', [custom])).toEqual([custom]);
    custom.title = 'customsecondtoken';
    expect(searchBoardPresets('customsecondtoken', 'all', [custom])).toEqual([custom]);
  });

  it('filters by category', () => {
    const hiring = searchBoardPresets('', 'Hiring');
    expect(hiring.length).toBeGreaterThanOrEqual(2);
    expect(hiring.every((entry) => entry.category === 'Hiring')).toBe(true);
  });
});

describe('applyBoardPreset', () => {
  it('checkpoints, then creates sections, cards and links through the board API', () => {
    const { board, asBoard, calls } = fakeBoard();
    const kanban = preset('kanban');
    const result = applyBoardPreset(asBoard, kanban, { x: 1000, y: 500 });

    expect(calls[0]).toBe('checkpoint');
    expect(calls[calls.length - 1]).toBe('checkpoint');
    expect(calls.indexOf('addNote')).toBeGreaterThan(calls.lastIndexOf('addSection'));
    expect(board.addSection).toHaveBeenCalledTimes(kanban.sections.length);
    expect(board.addNote).toHaveBeenCalledTimes(kanban.notes.length);
    expect(result.sectionIds).toHaveLength(kanban.sections.length);
    expect(result.noteIds).toHaveLength(kanban.notes.length);

    expect(board.updateSection).toHaveBeenCalledWith('section-1', {
      title: 'To do',
      color: 'sky',
      label: '',
      description: '',
      width: kanban.sections[0]!.width,
      height: kanban.sections[0]!.height,
    });
    // Each card joins the section created for its lane.
    const doingCall = board.addNote.mock.calls.find(
      (call) => (call[2] as { title?: string }).title === 'Build the first slice',
    )!;
    expect(doingCall[1]).toBe('section-2');
    expect(board.updateNote).toHaveBeenCalledWith(expect.any(String), { status: 'working' });
    expect(board.updateNote).toHaveBeenCalledWith(expect.any(String), { status: 'done' });
    expect(board.updateNote).toHaveBeenCalledTimes(2);
  });

  it('centres the template on the anchor', () => {
    const { board, asBoard } = fakeBoard();
    const map = preset('mind-map');
    applyBoardPreset(asBoard, map, { x: 2000, y: -300 });
    const bounds = blueprintBounds(map)!;
    const placed = board.addNote.mock.calls.map((call, index) => ({
      ...map.notes[index]!,
      x: call[0].x,
      y: call[0].y,
    }));
    const moved = blueprintBounds({ sections: [], notes: placed, links: [] })!;
    expect(moved.width).toBe(bounds.width);
    expect(moved.x + moved.width / 2).toBeCloseTo(2000, 0);
    expect(moved.y + moved.height / 2).toBeCloseTo(-300, 0);
  });

  it('passes kind, meta and link weights through, and skips links to refused cards', () => {
    const { board, asBoard } = fakeBoard();
    const tree = preset('hiring-evidence-tree');
    applyBoardPreset(asBoard, tree, { x: 0, y: 0 });
    const hireCall = board.addNote.mock.calls.find(
      (call) => (call[2] as { title?: string }).title === 'Hire signal',
    )!;
    expect(hireCall[2]).toMatchObject({
      kind: 'metric',
      meta: { tier: 'north-star', agg: 'score', scale: 4 },
    });
    expect(board.updateNote).toHaveBeenCalledWith(expect.any(String), { priority: true });
    expect(board.addLink).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      { relation: 'supports', weight: 0.6 },
      '',
    );
    expect(board.addLink).toHaveBeenCalledTimes(tree.links.length);

    const refused = fakeBoard({ refuseNotesAfter: 1 });
    const result = applyBoardPreset(refused.asBoard, preset('coding-interview'), { x: 0, y: 0 });
    expect(result.noteIds).toHaveLength(1);
    expect(refused.board.addLink).not.toHaveBeenCalled();
  });

  it('does nothing for an empty blueprint', () => {
    const { board, asBoard } = fakeBoard();
    expect(
      applyBoardBlueprint(asBoard, { sections: [], notes: [], links: [] }, { x: 0, y: 0 }),
    ).toEqual({ noteIds: [], sectionIds: [] });
    expect(board.checkpoint).not.toHaveBeenCalled();
  });
});

/** A board backed by a real Y.Doc, with the hook's `transact` and live counts. */
function docBoard(doc: Y.Doc) {
  const live = () => readIdeaBoard(doc);
  return {
    get notes() {
      return live().notes;
    },
    get sections() {
      return live().sections;
    },
    get links() {
      return live().links;
    },
    checkpoint: vi.fn(),
    transact: <T>(fn: (active: Y.Doc) => T) => fn(doc),
    addSection: (point: { x: number; y: number }) => addIdeaSection(doc, point),
    updateSection: (id: string, change: Parameters<typeof updateIdeaSection>[2]) =>
      updateIdeaSection(doc, id, change),
    addNote: (
      point: { x: number; y: number },
      sectionId: string | null,
      notePreset: Parameters<typeof addIdeaNote>[4],
    ) => addIdeaNote(doc, point, 'me', sectionId, notePreset),
    updateNote: (id: string, change: Parameters<typeof updateIdeaNote>[2]) =>
      updateIdeaNote(doc, id, change),
    updateNoteBlocks: () => undefined,
    addLink: (
      source: string,
      target: string,
      style?: Parameters<typeof addIdeaLink>[3],
      label?: string,
    ) => addIdeaLink(doc, source, target, style, label),
  } as unknown as BlueprintBoard;
}

describe('applyBoardBlueprint on a real board', () => {
  it('writes the whole template in one Yjs transaction (one update)', () => {
    const doc = new Y.Doc();
    const updates = vi.fn();
    doc.on('update', updates);
    const tree = preset('hiring-evidence-tree');
    const result = applyBoardPreset(docBoard(doc), tree, { x: 0, y: 0 });
    expect(result.noteIds).toHaveLength(tree.notes.length);
    expect(result.refused).toBeUndefined();
    expect(updates).toHaveBeenCalledTimes(1);
    const snapshot = readIdeaBoard(doc);
    expect(snapshot.sections).toHaveLength(tree.sections.length);
    expect(snapshot.links).toHaveLength(tree.links.length);
  });

  it('refuses up front, writing nothing, when the board has no room for all of it', () => {
    const doc = new Y.Doc();
    for (let index = 0; index < IDEA_NOTE_LIMIT - 1; index++)
      addIdeaNote(doc, { x: index * 400, y: 0 }, 'me', null, {});
    const updates = vi.fn();
    doc.on('update', updates);
    const board = docBoard(doc);
    const result = applyBoardPreset(board, preset('kanban'), { x: 0, y: 0 });
    expect(result).toEqual({
      noteIds: [],
      sectionIds: [],
      refused: `Not enough room: this needs 4 cards and a board holds up to ${IDEA_NOTE_LIMIT} across its pages`,
    });
    expect(updates).not.toHaveBeenCalled();
    expect(board.checkpoint).not.toHaveBeenCalled();
  });

  it('refuses when the sections or links would pass their caps', () => {
    const many = <T>(count: number, item: T) => Array.from({ length: count }, () => item);
    const kanban = preset('kanban');
    const fullSections = { notes: [], sections: many(IDEA_SECTION_LIMIT - 1, {}), links: [] };
    expect(
      applyBoardBlueprint(
        { ...fakeBoard().asBoard, ...fullSections } as unknown as BlueprintBoard,
        kanban,
        { x: 0, y: 0 },
      ).refused,
    ).toBe(
      `Not enough room: this needs 3 sections and a board holds up to ${IDEA_SECTION_LIMIT} across its pages`,
    );
    const tree = preset('hiring-evidence-tree');
    const fullLinks = { notes: [], sections: [], links: many(595, {}) };
    expect(
      applyBoardBlueprint(
        { ...fakeBoard().asBoard, ...fullLinks } as unknown as BlueprintBoard,
        tree,
        { x: 0, y: 0 },
      ).refused,
    ).toBe(`Not enough room: this needs ${tree.links.length} links and a board holds up to 600`);
  });

  it("goes by the document's own room when the board reports it (cards a guest cannot see fill it too)", () => {
    const kanban = preset('kanban');
    const hiddenFill = { notes: [], sections: [], links: [], allNotes: [], noteRoom: () => 3 };
    expect(
      applyBoardBlueprint(
        { ...fakeBoard().asBoard, ...hiddenFill } as unknown as BlueprintBoard,
        kanban,
        { x: 0, y: 0 },
      ).refused,
    ).toBe(
      `Not enough room: this needs 4 cards and a board holds up to ${IDEA_NOTE_LIMIT} across its pages`,
    );
    const room = { ...hiddenFill, noteRoom: () => 4 };
    expect(
      applyBoardBlueprint(
        { ...fakeBoard().asBoard, ...room } as unknown as BlueprintBoard,
        kanban,
        { x: 0, y: 0 },
      ).refused,
    ).toBeUndefined();
  });

  it('counts cards and sections on every page, not just the one in view', () => {
    const many = <T>(count: number, item: T) => Array.from({ length: count }, () => item);
    const kanban = preset('kanban');
    const otherPages = {
      notes: [],
      sections: [],
      links: [],
      allNotes: many(IDEA_NOTE_LIMIT - 2, {}),
      allSections: [],
    };
    expect(
      applyBoardBlueprint(
        { ...fakeBoard().asBoard, ...otherPages } as unknown as BlueprintBoard,
        kanban,
        { x: 0, y: 0 },
      ).refused,
    ).toContain(`holds up to ${IDEA_NOTE_LIMIT}`);
    const sectionsElsewhere = {
      ...otherPages,
      allNotes: [],
      allSections: many(IDEA_SECTION_LIMIT, {}),
    };
    expect(
      applyBoardBlueprint(
        { ...fakeBoard().asBoard, ...sectionsElsewhere } as unknown as BlueprintBoard,
        kanban,
        { x: 0, y: 0 },
      ).refused,
    ).toContain(`holds up to ${IDEA_SECTION_LIMIT}`);
  });

  it('reports the cards the board declined part-way', () => {
    const { asBoard } = fakeBoard({ refuseNotesAfter: 1 });
    const kanban = preset('kanban');
    const result = applyBoardPreset(asBoard, kanban, { x: 0, y: 0 });
    expect(result.noteIds).toHaveLength(1);
    expect(result.refused).toBeUndefined();
    expect(result.shortfall).toBe(`${kanban.notes.length - 1} cards could not be added`);
  });
});
