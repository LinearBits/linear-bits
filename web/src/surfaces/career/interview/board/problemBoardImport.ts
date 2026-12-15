import type { BoardBlueprint } from './ideaBoardPresets';
import { applyBoardBlueprint, blueprintBounds, blueprintCardSize } from './ideaBoardPresets';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const prefixFor = (problemId: string) => `problem-import:${encodeURIComponent(problemId)}:`;

export function importedProblemIds(
  board: Pick<IdeaBoardApi, 'allNotes' | 'allSections'>,
): string[] {
  const ids = new Set<string>();
  for (const id of [
    ...board.allNotes.map((note) => note.id),
    ...board.allSections.map((section) => section.id),
  ]) {
    const match = /^problem-import:([^:]+):(?:note|section):/.exec(id);
    if (!match) continue;
    try {
      ids.add(decodeURIComponent(match[1]!));
    } catch {
      // Ignore malformed legacy ids.
    }
  }
  return [...ids];
}

export function hasImportedProblem(
  board: Pick<IdeaBoardApi, 'allNotes' | 'allSections'>,
  problemId: string,
): boolean {
  const prefix = prefixFor(problemId);
  return (
    board.allNotes.some((note) => note.id.startsWith(prefix)) ||
    board.allSections.some((section) => section.id.startsWith(prefix))
  );
}

export function importProblemBlueprint(
  board: IdeaBoardApi,
  problemId: string,
  blueprint: BoardBlueprint,
  center: { x: number; y: number },
): ReturnType<typeof applyBoardBlueprint> & { bounds?: ReturnType<typeof blueprintBounds> } {
  if (hasImportedProblem(board, problemId))
    return { noteIds: [], sectionIds: [], refused: 'This problem is already on the canvas' };
  const bounds = blueprintBounds(blueprint);
  if (!bounds)
    return { noteIds: [], sectionIds: [], refused: 'This problem has no cards to import' };
  const prefix = prefixFor(problemId);
  // Clear of what is on this page: the cards land on it, not beside other pages' layouts.
  const rightEdge = Math.max(
    ...board.sections.map((section) => section.x + section.width),
    ...board.notes.map((note) => note.x + blueprintCardSize(note).width),
    Number.NEGATIVE_INFINITY,
  );
  const anchor = {
    x: Number.isFinite(rightEdge)
      ? Math.max(center.x, rightEdge + 64 + bounds.width / 2)
      : center.x,
    y: center.y,
  };
  const applied = applyBoardBlueprint(board, blueprint, anchor, {
    note: (key) => `${prefix}note:${key}`,
    section: (key) => `${prefix}section:${key}`,
    link: (from, to) => `${prefix}link:${from}:${to}`,
  });
  return {
    ...applied,
    bounds: {
      x: anchor.x - bounds.width / 2,
      y: anchor.y - bounds.height / 2,
      width: bounds.width,
      height: bounds.height,
    },
  };
}

export function removeImportedProblem(board: IdeaBoardApi, problemId: string): boolean {
  if (!board.canEdit || !hasImportedProblem(board, problemId)) return false;
  const prefix = prefixFor(problemId);
  const links = board.allLinks.filter((link) => link.id.startsWith(prefix));
  const notes = board.allNotes.filter((note) => note.id.startsWith(prefix));
  const sections = board.allSections.filter((section) => section.id.startsWith(prefix));
  board.checkpoint();
  board.removeItems({
    links: links.map((link) => link.id),
    notes: notes.map((note) => note.id),
    sections: sections.map((section) => section.id),
  });
  board.checkpoint();
  return true;
}
