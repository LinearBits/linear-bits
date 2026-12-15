/**
 * Whether this viewer may read a reference solution (a problem's Pro code put
 * on the board as a code card). Mounted code cards (`ReferenceGate`) and the
 * board's probe (`IdeaReferenceAccessProbe`) record what the access check
 * says, so exports, copies, summaries and menus of cards that are not on
 * screen — scrolled away, on another page — hide or show the code the same
 * way. Nothing recorded reads as hidden.
 */
import type { IdeaNote } from './ideaBoardDocument';

/** Per card: the verdict of its mounted gates (counted: two copies, one unmounts). */
const mounted = new Map<string, { mounts: number; open: boolean }>();
/** Per problem: the live verdict for this viewer. */
const byProblem = new Map<string, boolean>();

export function referenceProblemOf(note: Pick<IdeaNote, 'meta'>): string {
  return typeof note.meta.problem === 'string' ? note.meta.problem : '';
}

/** The verdict for `problemId`; `null` forgets it (it reads as hidden). */
export function setReferenceAccess(problemId: string, open: boolean | null): void {
  if (!problemId) return;
  if (open === null) byProblem.delete(problemId);
  else byProblem.set(problemId, open);
}

/** A mounted gate's verdict for one card; the returned function takes it back. */
export function holdReferenceCard(noteId: string, open: boolean): () => void {
  const entry = mounted.get(noteId) ?? { mounts: 0, open };
  entry.mounts += 1;
  entry.open = open;
  mounted.set(noteId, entry);
  return () => {
    entry.mounts -= 1;
    if (entry.mounts <= 0 && mounted.get(noteId) === entry) mounted.delete(noteId);
  };
}

/** Whether a reference card's code may show to this viewer (false for unknown). */
export function referenceReadable(note: Pick<IdeaNote, 'id' | 'meta'>): boolean {
  const card = mounted.get(note.id);
  if (card) return card.open;
  return byProblem.get(referenceProblemOf(note)) === true;
}

export function resetReferenceAccessForTests(): void {
  mounted.clear();
  byProblem.clear();
}
