import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import type { Item } from '@/content/types';
import {
  addIdeaLink,
  addIdeaNote,
  addIdeaSection,
  ideaBoardMaps,
  readIdeaBoard,
  updateIdeaNote,
  updateIdeaSection,
} from './ideaBoardDocument';
import { ideaPagesMap } from './ideaBoardPages';
import {
  ensureProblemCanvasDoodleWidth,
  ensureProblemCanvasGrid,
  ensureProblemCanvasProblemWidth,
  ensureProblemCanvasReference,
  removeProblemCanvasMainSimilarity,
} from './problemCanvasReference';

vi.mock('@/content/problemAnimations', () => ({
  listProblemAnimations: () => [{ id: 'two-sum', title: 'Two Sum' }],
}));
vi.mock('./ideaRoomNode', () => ({ problemRoomPreset: () => null }));
vi.mock('./appEntities/dojoAdapter', () => ({ dojoGameIdForProblem: () => null }));

const ITEM = {
  id: 'prep-arrays-two-sum',
  title: 'Two Sum',
  pluginId: 'prep-arrays-two-sum',
  tags: ['hash-map'],
} as Item;

function savedCanvas(withAddedReference: boolean): Y.Doc {
  const doc = new Y.Doc();
  const read = addIdeaSection(doc, { x: 0, y: 0 }, 'study-section:read')!;
  updateIdeaSection(doc, read, { width: 432, height: 800 });
  const watch = addIdeaSection(doc, { x: 480, y: 0 }, 'study-section:watch')!;
  updateIdeaSection(doc, watch, { width: 568, height: 1120 });
  const codeX = 1096;
  const shift = withAddedReference ? 556 : 0;
  const write = addIdeaSection(doc, { x: codeX + shift, y: 0 }, 'study-section:write')!;
  updateIdeaSection(doc, write, { width: 468, height: 490 });
  addIdeaNote(
    doc,
    { x: 504, y: 96 },
    'me',
    watch,
    {
      kind: 'animation',
      title: 'Replay',
      referenceId: ITEM.id,
      width: 520,
      height: 560,
    },
    'study:animation',
  );
  addIdeaNote(
    doc,
    { x: 504, y: 692 },
    'me',
    watch,
    {
      kind: 'anim-code',
      title: 'Animation code',
      referenceId: ITEM.id,
      width: 460,
      height: 340,
    },
    'study:anim-code',
  );
  addIdeaLink(doc, 'study:animation', 'study:anim-code', { relation: 'supports' }, 'same step');
  addIdeaNote(
    doc,
    { x: codeX + shift + 24, y: 96 },
    'me',
    write,
    {
      kind: 'code',
      title: 'My attempt',
      meta: { problem: ITEM.id, scratch: true },
      body: 'my work',
      width: 420,
      height: 360,
    },
    'study:scratch',
  );
  addIdeaNote(
    doc,
    { x: 1600 + shift, y: 100 },
    'me',
    null,
    {
      kind: 'idea',
      title: 'Personal note',
      body: 'Keep this',
    },
    'personal',
  );
  if (withAddedReference) {
    const section = addIdeaSection(doc, { x: codeX, y: 0 }, 'study-section:solution')!;
    updateIdeaSection(doc, section, { width: 508, height: 800, title: 'Read the code' });
    addIdeaNote(
      doc,
      { x: codeX + 24, y: 96 },
      'me',
      section,
      {
        kind: 'code',
        title: 'Two Sum — reference',
        meta: { problem: ITEM.id, reference: true },
        width: 460,
        height: 560,
      },
      'study:solution',
    );
    addIdeaLink(doc, 'study:animation', 'study:solution', { relation: 'leads' }, 'read code');
    addIdeaLink(doc, 'study:solution', 'study:scratch', { relation: 'leads' }, 'try it');
    const explain = addIdeaSection(doc, { x: codeX, y: 836 }, 'study-section:explain')!;
    updateIdeaSection(doc, explain, { width: 452, height: 480 });
    addIdeaNote(
      doc,
      { x: codeX + 24, y: 930 },
      'me',
      explain,
      {
        kind: 'doodle',
        title: 'Doodles',
        referenceId: ITEM.id,
      },
      'study:doodle',
    );
    doc.getMap('problem-canvas-v1').set('referenceColumnAdded', true);
  }
  return doc;
}

describe('saved study canvas code placement', () => {
  it('removes the seeded Similar problems card and closes the first-row gap', () => {
    const doc = savedCanvas(true);
    const read = 'study-section:read';
    addIdeaNote(
      doc,
      { x: 24, y: 96 },
      'me',
      read,
      {
        kind: 'problem',
        title: ITEM.title,
        referenceId: ITEM.id,
        width: 400,
        height: 580,
      },
      'study:problem',
    );
    addIdeaNote(
      doc,
      { x: 24, y: 712 },
      'me',
      read,
      {
        kind: 'similar',
        title: 'Similar problems',
        referenceId: ITEM.id,
        width: 400,
        height: 196,
      },
      'study:similar',
    );
    addIdeaNote(
      doc,
      { x: 2300, y: 120 },
      'me',
      null,
      {
        kind: 'similar',
        title: 'My comparison',
        body: 'Keep this',
      },
      'own-similar',
    );
    updateIdeaSection(doc, read, { height: 932 });
    ensureProblemCanvasReference(doc, ITEM);
    ensureProblemCanvasGrid(doc);
    const before = readIdeaBoard(doc);
    const maps = ideaBoardMaps(doc);
    const undo = new Y.UndoManager([maps.notes, maps.sections, maps.links, ideaPagesMap(doc)]);

    expect(removeProblemCanvasMainSimilarity(doc)).toBe(true);
    expect(undo.undoStack).toHaveLength(0);
    const after = readIdeaBoard(doc);
    expect(after.notes.some((note) => note.id === 'study:similar')).toBe(false);
    expect(after.notes.find((note) => note.id === 'own-similar')?.body).toBe('Keep this');
    expect(after.sections.find((section) => section.id === read)!.height).toBeLessThan(
      before.sections.find((section) => section.id === read)!.height,
    );
    expect(
      after.sections.find((section) => section.id === 'study-section:explain')!.y,
    ).toBeLessThan(before.sections.find((section) => section.id === 'study-section:explain')!.y);
    expect(after.notes.find((note) => note.id === 'personal')?.body).toBe('Keep this');
    expect(removeProblemCanvasMainSimilarity(doc)).toBe(false);
  });

  it('groups saved replay and code, then places the remaining sections below', () => {
    const doc = savedCanvas(true);
    expect(ensureProblemCanvasReference(doc, ITEM)).toBeNull();
    const personalBefore = readIdeaBoard(doc).notes.find((note) => note.id === 'personal')!;
    ensureProblemCanvasGrid(doc);
    const board = readIdeaBoard(doc);
    const read = board.sections.find((part) => part.id === 'study-section:read')!;
    const watch = board.sections.find((part) => part.id === 'study-section:watch')!;
    const write = board.sections.find((part) => part.id === 'study-section:write')!;
    const explain = board.sections.find((part) => part.id === 'study-section:explain')!;
    const animation = board.notes.find((note) => note.id === 'study:animation')!;
    const code = board.notes.find((note) => note.id === 'study:anim-code')!;
    expect(board.sections.some((part) => part.id === 'study-section:solution')).toBe(false);
    expect(code.sectionId).toBe(watch.id);
    expect(code.x).toBeGreaterThan(animation.x + animation.width!);
    expect(code.y).toBe(animation.y);
    expect([read.y, watch.y, write.y]).toEqual([0, 0, 0]);
    expect(explain.y).toBeGreaterThan(read.y + read.height);
    expect(board.notes.find((note) => note.id === 'personal')).toMatchObject({
      x: personalBefore.x,
      y: personalBefore.y,
      body: 'Keep this',
    });
    updateIdeaSection(doc, watch.id, { x: 777 });
    ensureProblemCanvasGrid(doc);
    expect(readIdeaBoard(doc).sections.find((part) => part.id === watch.id)?.x).toBe(777);
  });

  it('removes the added reference and moves the existing animation code beside the replay', () => {
    const doc = savedCanvas(true);
    const before = readIdeaBoard(doc);
    const maps = ideaBoardMaps(doc);
    const undo = new Y.UndoManager([maps.notes, maps.sections, maps.links, ideaPagesMap(doc)]);
    expect(ensureProblemCanvasReference(doc, ITEM)).toBeNull();
    expect(undo.undoStack).toHaveLength(0);
    const after = readIdeaBoard(doc);
    const animation = after.notes.find((note) => note.id === 'study:animation')!;
    const code = after.notes.find((note) => note.id === 'study:anim-code')!;
    const section = after.sections.find((part) => part.id === 'study-section:solution')!;
    expect(after.notes.some((note) => note.id === 'study:solution')).toBe(false);
    expect(section.title).toBe('Animation code');
    expect(code).toMatchObject({
      kind: 'anim-code',
      sectionId: section.id,
      y: animation.y,
      height: 560,
    });
    expect(code.x).toBeGreaterThan(animation.x + animation.width!);
    expect(after.sections.find((part) => part.id === 'study-section:watch')!.height).toBeLessThan(
      before.sections.find((part) => part.id === 'study-section:watch')!.height,
    );
    expect(after.sections.find((part) => part.id === 'study-section:explain')!.y).toBeLessThan(
      before.sections.find((part) => part.id === 'study-section:explain')!.y,
    );
    expect(after.notes.find((note) => note.id === 'study:doodle')?.y).toBeLessThan(
      before.notes.find((note) => note.id === 'study:doodle')!.y,
    );
    expect(after.notes.find((note) => note.id === 'study:scratch')?.x).toBe(
      before.notes.find((note) => note.id === 'study:scratch')!.x,
    );
    expect(after.notes.find((note) => note.id === 'personal')?.body).toBe('Keep this');
    expect(
      after.links.some(
        (link) => link.source === 'study:solution' || link.target === 'study:solution',
      ),
    ).toBe(false);
    expect(
      after.links.some(
        (link) => link.source === 'study:anim-code' && link.target === 'study:scratch',
      ),
    ).toBe(true);
    maps.notes.get('study:anim-code')?.set('x', 999);
    expect(ensureProblemCanvasReference(doc, ITEM)).toBeNull();
    expect(readIdeaBoard(doc).notes.find((note) => note.id === 'study:anim-code')?.x).toBe(999);
  });

  it('makes room for animation code in a canvas saved before the added reference', () => {
    const doc = savedCanvas(false);
    const before = readIdeaBoard(doc);
    expect(ensureProblemCanvasReference(doc, ITEM)).toBeNull();
    const after = readIdeaBoard(doc);
    expect(after.notes.some((note) => note.id === 'study:solution')).toBe(false);
    expect(after.notes.find((note) => note.id === 'study:anim-code')).toMatchObject({
      x: 1120,
      y: 96,
      sectionId: 'study-section:solution',
    });
    expect(
      after.sections.find((section) => section.id === 'study-section:write')!.x,
    ).toBeGreaterThan(before.sections.find((section) => section.id === 'study-section:write')!.x);
    expect(after.notes.find((note) => note.id === 'personal')!.x).toBeGreaterThan(
      before.notes.find((note) => note.id === 'personal')!.x,
    );
  });

  it('removes the added reference without deleting a learner-placed reference', () => {
    const doc = savedCanvas(true);
    addIdeaNote(
      doc,
      { x: 2300, y: 120 },
      'me',
      null,
      {
        kind: 'code',
        title: 'My reference',
        meta: { problem: ITEM.id, reference: true },
        body: 'keep',
      },
      'own-reference',
    );
    expect(ensureProblemCanvasReference(doc, ITEM)).toBeNull();
    expect(readIdeaBoard(doc).notes.find((note) => note.id === 'own-reference')?.body).toBe('keep');
    expect(readIdeaBoard(doc).notes.some((note) => note.id === 'study:solution')).toBe(false);
  });

  it('removes the added reference column when the canvas has no replay', () => {
    const doc = new Y.Doc();
    const read = addIdeaSection(doc, { x: 0, y: 0 }, 'study-section:read')!;
    updateIdeaSection(doc, read, { width: 432, height: 800 });
    const code = addIdeaSection(doc, { x: 480, y: 0 }, 'study-section:solution')!;
    updateIdeaSection(doc, code, { width: 508, height: 664 });
    const write = addIdeaSection(doc, { x: 1036, y: 0 }, 'study-section:write')!;
    updateIdeaSection(doc, write, { width: 468, height: 490 });
    addIdeaNote(
      doc,
      { x: 504, y: 96 },
      'me',
      code,
      {
        kind: 'code',
        title: 'Added reference',
        meta: { problem: ITEM.id, reference: true },
      },
      'study:solution',
    );
    expect(ensureProblemCanvasReference(doc, ITEM)).toBeNull();
    const board = readIdeaBoard(doc);
    expect(board.notes.some((note) => note.id === 'study:solution')).toBe(false);
    expect(board.sections.some((section) => section.id === 'study-section:solution')).toBe(false);
    expect(board.sections.find((section) => section.id === write)?.x).toBe(480);
  });
});

describe('saved study problem card width', () => {
  function canvas(problemWidth: number, readWidth: number) {
    const doc = new Y.Doc();
    const read = addIdeaSection(doc, { x: 0, y: 0 }, 'study-section:read')!;
    updateIdeaSection(doc, read, { width: readWidth });
    addIdeaNote(
      doc,
      { x: 24, y: 96 },
      'me',
      read,
      { kind: 'problem', title: ITEM.title, referenceId: ITEM.id, width: problemWidth },
      'study:problem',
    );
    const watch = addIdeaSection(doc, { x: readWidth + 48, y: 0 }, 'study-section:watch')!;
    addIdeaNote(
      doc,
      { x: readWidth + 72, y: 96 },
      'me',
      watch,
      { kind: 'idea', title: 'Watch note' },
      'watch-note',
    );
    return doc;
  }

  it('widens the original card and section, carrying the next section and its notes', () => {
    const doc = canvas(400, 448);
    expect(ensureProblemCanvasProblemWidth(doc)).toBe(true);
    const board = readIdeaBoard(doc);
    expect(board.notes.find((note) => note.id === 'study:problem')?.width).toBe(520);
    expect(board.sections.find((section) => section.id === 'study-section:read')?.width).toBe(568);
    expect(board.sections.find((section) => section.id === 'study-section:watch')?.x).toBe(616);
    expect(board.notes.find((note) => note.id === 'watch-note')?.x).toBe(640);
    expect(ensureProblemCanvasProblemWidth(doc)).toBe(false);
  });

  it('preserves a card that was already resized', () => {
    const doc = canvas(460, 508);
    expect(ensureProblemCanvasProblemWidth(doc)).toBe(false);
    updateIdeaNote(doc, 'study:problem', { width: 400 });
    expect(ensureProblemCanvasProblemWidth(doc)).toBe(false);
    expect(readIdeaBoard(doc).notes.find((note) => note.id === 'study:problem')?.width).toBe(400);
  });
});

describe('saved study doodle card width', () => {
  function canvas(doodleWidth: number, explainWidth: number) {
    const doc = new Y.Doc();
    const explain = addIdeaSection(doc, { x: 0, y: 700 }, 'study-section:explain')!;
    updateIdeaSection(doc, explain, { width: explainWidth, height: 600 });
    addIdeaNote(
      doc,
      { x: 24, y: 796 },
      'me',
      explain,
      { kind: 'doodle', title: 'Doodles', referenceId: ITEM.id, width: doodleWidth, height: 480 },
      'study:doodle',
    );
    const remember = addIdeaSection(
      doc,
      { x: explainWidth + 48, y: 700 },
      'study-section:remember',
    )!;
    updateIdeaSection(doc, remember, { width: 848, height: 1200 });
    addIdeaNote(
      doc,
      { x: explainWidth + 72, y: 796 },
      'me',
      remember,
      { kind: 'idea', title: 'Room note' },
      'room-note',
    );
    return doc;
  }

  it('widens the default doodle and shifts the adjacent section with its cards', () => {
    const doc = canvas(560, 608);
    expect(ensureProblemCanvasDoodleWidth(doc)).toBe(true);
    const board = readIdeaBoard(doc);
    expect(board.notes.find((note) => note.id === 'study:doodle')?.width).toBe(720);
    expect(board.sections.find((section) => section.id === 'study-section:explain')?.width).toBe(
      768,
    );
    expect(board.sections.find((section) => section.id === 'study-section:remember')?.x).toBe(816);
    expect(board.notes.find((note) => note.id === 'room-note')?.x).toBe(840);
    expect(ensureProblemCanvasDoodleWidth(doc)).toBe(false);
  });

  it('preserves a doodle card that was already resized', () => {
    const doc = canvas(640, 688);
    expect(ensureProblemCanvasDoodleWidth(doc)).toBe(false);
    expect(readIdeaBoard(doc).notes.find((note) => note.id === 'study:doodle')?.width).toBe(640);
    expect(
      readIdeaBoard(doc).sections.find((section) => section.id === 'study-section:remember')?.x,
    ).toBe(736);
  });
});
