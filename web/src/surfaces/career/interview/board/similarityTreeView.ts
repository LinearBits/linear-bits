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
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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

interface LocalTreeViewsStore {
  localAll: TreeView | null;
  local: Map<string, TreeView>;
  version: number;
  listeners: Set<() => void>;
}

const LOCAL_TREE_VIEWS_TOKEN = createRuntimeToken<LocalTreeViewsStore>(
  'career/similarity-tree-views',
);

function changed(store: LocalTreeViewsStore): void {
  store.version += 1;
  for (const listener of store.listeners) listener();
}

function storeOf(runtime: AppRuntime): LocalTreeViewsStore {
  return runtime.get(LOCAL_TREE_VIEWS_TOKEN, (rt) => {
    const store: LocalTreeViewsStore = {
      localAll: null,
      local: new Map(),
      version: 0,
      listeners: new Set(),
    };
    rt.onAccountReset(() => {
      store.localAll = null;
      store.local.clear();
      changed(store);
    });
    return store;
  });
}

export function setLocalTreeViewAll(
  view: TreeView,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const store = storeOf(runtime);
  store.localAll = view;
  store.local.clear();
  changed(store);
}

export function setLocalTreeView(
  noteId: string,
  view: TreeView,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const store = storeOf(runtime);
  store.local.set(noteId, view);
  changed(store);
}

/** Re-renders when a read-only viewer switches a view. */
export function useLocalTreeViews(): number {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const read = useCallback(() => storeOf(runtime).version, [runtime]);
  return useSyncExternalStore(subscribe, read, () => 0);
}

/** What this viewer sees on a card. */
export function shownView(
  note: Pick<IdeaNote, 'id' | 'meta'>,
  root: Pick<IdeaNote, 'meta'> | undefined,
  canEdit: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): TreeView {
  if (canEdit || !runtime) return cardView(note, root);
  const store = storeOf(runtime);
  return store.local.get(note.id) ?? store.localAll ?? cardView(note, root);
}

/** What this viewer's tab switch shows as picked. */
export function shownViewAll(
  root: Pick<IdeaNote, 'meta'> | undefined,
  canEdit: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): TreeView {
  return canEdit || !runtime ? treeViewAll(root) : (storeOf(runtime).localAll ?? treeViewAll(root));
}

export function resetLocalTreeViewsForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const store = storeOf(runtime);
  store.localAll = null;
  store.local.clear();
  changed(store);
}
