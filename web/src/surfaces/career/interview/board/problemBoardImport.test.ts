import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  addIdeaLink,
  addIdeaNote,
  addIdeaSection,
  readIdeaBoard,
  removeIdeaItems,
  removeIdeaLink,
  removeIdeaNote,
  removeIdeaSection,
  updateIdeaNote,
  updateIdeaSection,
} from './ideaBoardDocument';
import type { BoardBlueprint } from './ideaBoardPresets';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import {
  hasImportedProblem,
  importedProblemIds,
  importProblemBlueprint,
  removeImportedProblem,
} from './problemBoardImport';

function boardFor(doc: Y.Doc): IdeaBoardApi {
  const snapshot = () => readIdeaBoard(doc);
  return {
    canEdit: true,
    get notes() {
      return snapshot().notes;
    },
    get allNotes() {
      return snapshot().notes;
    },
    get sections() {
      return snapshot().sections;
    },
    get allSections() {
      return snapshot().sections;
    },
    get links() {
      return snapshot().links;
    },
    get allLinks() {
      return snapshot().links;
    },
    checkpoint: () => {},
    transact: (fn: (active: Y.Doc) => void) => doc.transact(() => fn(doc)),
    addSection: (point: { x: number; y: number }, options?: { id?: string }) =>
      addIdeaSection(doc, point, options?.id),
    updateSection: (id: string, change: Parameters<typeof updateIdeaSection>[2]) =>
      updateIdeaSection(doc, id, change),
    addNote: (
      point: { x: number; y: number },
      sectionId: string | null,
      preset: Parameters<typeof addIdeaNote>[4],
      options?: { id?: string },
    ) => addIdeaNote(doc, point, 'me', sectionId, preset, options?.id),
    updateNote: (id: string, change: Parameters<typeof updateIdeaNote>[2]) =>
      updateIdeaNote(doc, id, change),
    updateNoteBlocks: () => {},
    addLink: (
      source: string,
      target: string,
      style?: Parameters<typeof addIdeaLink>[3],
      label?: string,
      options?: { id?: string },
    ) => addIdeaLink(doc, source, target, style, label, options?.id),
    removeLink: (id: string) => removeIdeaLink(doc, id),
    removeNoteBridged: (id: string) => removeIdeaNote(doc, id),
    removeSection: (id: string) => removeIdeaSection(doc, id),
    removeItems: (items: { notes?: string[]; sections?: string[]; links?: string[] }) =>
      removeIdeaItems(doc, items),
  } as unknown as IdeaBoardApi;
}

const blueprint: BoardBlueprint = {
  sections: [{ key: 'read', title: 'Read it', color: 'sky', x: 0, y: 0, width: 460, height: 600 }],
  notes: [
    {
      key: 'problem',
      sectionKey: 'read',
      kind: 'problem',
      title: 'Two Sum',
      referenceId: 'two-sum',
      x: 24,
      y: 72,
      width: 400,
      height: 300,
    },
    {
      key: 'scratch',
      sectionKey: 'read',
      kind: 'code',
      title: 'Try it',
      referenceId: 'two-sum',
      x: 24,
      y: 390,
      width: 400,
      height: 180,
    },
  ],
  links: [{ from: 'problem', to: 'scratch', label: 'write it' }],
};

describe('whole-problem board import', () => {
  it('adds and removes the full set in one operation without removing unrelated cards', () => {
    const doc = new Y.Doc();
    const board = boardFor(doc);
    board.addNote({ x: 0, y: 0 }, null, { kind: 'idea', title: 'Keep me' });
    const applied = importProblemBlueprint(board, 'two-sum', blueprint, { x: 500, y: 400 });
    expect(applied.refused).toBeUndefined();
    expect(applied.noteIds).toHaveLength(2);
    expect(applied.sectionIds).toHaveLength(1);
    expect(board.allLinks).toHaveLength(1);
    expect(importedProblemIds(board)).toEqual(['two-sum']);
    expect(importProblemBlueprint(board, 'two-sum', blueprint, { x: 500, y: 400 }).refused).toMatch(
      /already/,
    );

    expect(removeImportedProblem(board, 'two-sum')).toBe(true);
    expect(hasImportedProblem(board, 'two-sum')).toBe(false);
    expect(board.allNotes.map((note) => note.title)).toEqual(['Keep me']);
    expect(board.allSections).toHaveLength(0);
    expect(board.allLinks).toHaveLength(0);
    expect(
      importProblemBlueprint(board, 'two-sum', blueprint, { x: 500, y: 400 }).noteIds,
    ).toHaveLength(2);
  });

  it('removes external links through the imported set without bridging unrelated cards', () => {
    const board = boardFor(new Y.Doc());
    const from = board.addNote({ x: 0, y: 0 }, null, { kind: 'idea', title: 'Before' })!;
    const to = board.addNote({ x: 900, y: 0 }, null, { kind: 'idea', title: 'After' })!;
    const applied = importProblemBlueprint(board, 'two-sum', blueprint, { x: 500, y: 400 });
    board.addLink(from, applied.noteIds[0]!);
    board.addLink(applied.noteIds[1]!, to);

    expect(board.allLinks).toHaveLength(3);
    expect(removeImportedProblem(board, 'two-sum')).toBe(true);
    expect(board.allNotes.map((note) => note.title)).toEqual(['Before', 'After']);
    expect(board.allLinks).toHaveLength(0);
  });

  it('places the import clear of this page only, not of a wide layout on another page', () => {
    const doc = new Y.Doc();
    const base = boardFor(doc);
    base.addNote({ x: 6000, y: 0 }, null, { kind: 'idea', title: 'Page one, far right' });
    // An empty second page: the far card is on another page.
    const board = Object.create(base, {
      notes: { get: () => [] },
      sections: { get: () => [] },
    }) as IdeaBoardApi;
    const applied = importProblemBlueprint(board, 'two-sum', blueprint, { x: 500, y: 400 });
    expect(applied.bounds!.x + applied.bounds!.width / 2).toBe(500);
  });
});
