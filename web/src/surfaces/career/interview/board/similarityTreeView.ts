/**
 * What the similarity tree shows and how it stands. Every card shows its
 * problem's memory room, reference code or the problem itself: the tab's
 * Show switch sets the view for the whole tree (`treeViewAll` on the root
 * card) and a card's own switch overrides it (`treeView` on that card). The
 * tree stands vertical — each level stacked under the card it came from —
 * or horizontal — each level a row under it (`treeLayout` on the root).
 *
 * Both live in the board, since a card's size follows its view and the
 * layout follows the sizes: everyone studying together sees one tree. A
 * viewer who cannot edit may still switch views for themselves (kept in
 * this tab only; the cards keep their size).
 */
import { useSyncExternalStore } from 'react';
import { BookOpenTextIcon, Code2Icon, DoorOpenIcon, type LucideIcon } from 'lucide-react';
import type { IdeaNote } from './ideaBoardDocument';

export type TreeView = 'room' | 'code' | 'problem';
export type TreeLayout = 'vertical' | 'horizontal';
const TREE_VIEWS: readonly TreeView[] = ['room', 'code', 'problem'];

export const TREE_VIEW_OPTIONS: readonly {
  id: TreeView;
  label: string;
  noun: string;
  icon: LucideIcon;
}[] = [
  { id: 'room', label: 'Room', noun: 'memory room', icon: DoorOpenIcon },
  { id: 'code', label: 'Code', noun: 'code', icon: Code2Icon },
  { id: 'problem', label: 'Problem', noun: 'problem', icon: BookOpenTextIcon },
];

type TreeCard = Pick<IdeaNote, 'id' | 'kind' | 'meta'>;

function isTreeView(value: unknown): value is TreeView {
  return TREE_VIEWS.includes(value as TreeView);
}

export function isTreeNode(note: Pick<IdeaNote, 'kind'>): boolean {
  return note.kind === 'problem-tree';
}

/** The card the tree hangs from, if any. */
export function treeRootOf<T extends TreeCard>(notes: readonly T[]): T | undefined {
  return notes.find((note) => isTreeNode(note) && note.meta.treeRoot === true);
}

/** The view the tab's switch sets for the whole tree. */
function treeViewAll(root: Pick<IdeaNote, 'meta'> | undefined): TreeView {
  const view = root?.meta.treeViewAll;
  return isTreeView(view) ? view : 'room';
}

/** Vertical unless the tree was turned horizontal. */
export function treeLayoutOf(root: Pick<IdeaNote, 'meta'> | undefined): TreeLayout {
  return root?.meta.treeLayout === 'horizontal' ? 'horizontal' : 'vertical';
}

/** What a card shows for everyone: its own choice, else the tree's. */
export function cardView(
  note: Pick<IdeaNote, 'meta'>,
  root: Pick<IdeaNote, 'meta'> | undefined,
): TreeView {
  const own = note.meta.treeView;
  return isTreeView(own) ? own : treeViewAll(root);
}

// ---- a read-only viewer's own choices (this tab only) ----

let localAll: TreeView | null = null;
const local = new Map<string, TreeView>();
let version = 0;
const listeners = new Set<() => void>();

function changed(): void {
  version += 1;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setLocalTreeViewAll(view: TreeView): void {
  localAll = view;
  local.clear();
  changed();
}

export function setLocalTreeView(noteId: string, view: TreeView): void {
  local.set(noteId, view);
  changed();
}

/** Re-renders when a read-only viewer switches a view. */
export function useLocalTreeViews(): number {
  return useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  );
}

/** What this viewer sees on a card. */
export function shownView(
  note: Pick<IdeaNote, 'id' | 'meta'>,
  root: Pick<IdeaNote, 'meta'> | undefined,
  canEdit: boolean,
): TreeView {
  if (canEdit) return cardView(note, root);
  return local.get(note.id) ?? localAll ?? cardView(note, root);
}

/** What this viewer's tab switch shows as picked. */
export function shownViewAll(root: Pick<IdeaNote, 'meta'> | undefined, canEdit: boolean): TreeView {
  return canEdit ? treeViewAll(root) : (localAll ?? treeViewAll(root));
}

export function resetLocalTreeViewsForTests(): void {
  localAll = null;
  local.clear();
  changed();
}
