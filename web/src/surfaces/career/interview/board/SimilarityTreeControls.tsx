/**
 * The Similarity tab's controls, beside the study canvas's tabs: what every
 * card in the tree shows (its memory room, code or problem) and how the tree
 * stands (vertical or horizontal). While the tab is open they also keep the
 * tree in shape (`useTreeKeeper`): every card sized to what it shows, and the
 * tree laid out again whenever its shape changes — a branch opened or folded,
 * a card resized, the root moved (the tree follows it).
 */
import { useEffect, useRef } from 'react';
import { ListTreeIcon, NetworkIcon } from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import { normalizeProgrammingLanguage } from '@/lib/programmingLanguage';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import type { IdeaNote } from './ideaBoardDocument';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  cachedReferenceCode,
  loadReferenceCode,
  useReferenceCodesVersion,
} from './ideaReferenceCode';
import { TREE_NODE_SIZE, setTreeLayout, setTreeViewAll, syncTree } from './similarityTree';
import { roomAspect, treeRoomOf, treeRooms } from './similarityTreeRooms';
import { treeCardSize, type TreeCardContent, type TreeCardSize } from './similarityTreeSize';
import {
  TREE_VIEW_OPTIONS,
  cardView,
  isTreeNode,
  setLocalTreeViewAll,
  shownViewAll,
  treeLayoutOf,
  treeRootOf,
  useLocalTreeViews,
  type TreeLayout,
  type TreeView,
} from './similarityTreeView';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const LAYOUTS: readonly {
  id: TreeLayout;
  label: string;
  hint: string;
  icon: typeof ListTreeIcon;
}[] = [
  {
    id: 'vertical',
    label: 'Vertical',
    hint: 'Vertical: each level stacked under the card it came from',
    icon: ListTreeIcon,
  },
  {
    id: 'horizontal',
    label: 'Horizontal',
    hint: 'Horizontal: each level a row under the card it came from',
    icon: NetworkIcon,
  },
];

type Verdict = (itemId: string) => { locked: boolean };
type Lookup = (id: string) => Parameters<typeof treeRooms>[2];

/** What a card shows, as its size needs it. */
function cardContent(
  note: IdeaNote,
  view: TreeView,
  locked: boolean,
  getItem: Lookup,
  runtime: AppRuntime,
): TreeCardContent {
  const id = note.referenceId;
  const rooms = view === 'room' ? treeRooms(id, note.title, getItem(id)) : [];
  let code: string | null | undefined;
  if (view === 'code' && !locked && id) {
    const language = normalizeProgrammingLanguage(note.meta.referenceLanguage);
    const cached = cachedReferenceCode(id, language ?? undefined, runtime);
    if (cached === undefined)
      void loadReferenceCode(id, language ?? undefined, runtime).catch(() => {});
    code = cached === undefined ? undefined : (cached?.text ?? null);
  }
  return {
    view,
    roomAspect: roomAspect(treeRoomOf(rooms, note.meta.treeRoomId)),
    manyRooms: rooms.length > 1,
    code,
    // A problem with no room shows a one-line notice, like a walled one.
    locked: locked || (view === 'room' && rooms.length === 0),
  };
}

const sizeKey = (size: TreeCardSize) => `${size.width}x${size.height}`;

/** The size a card should take now, or null to leave it (sized by hand, or already right). */
function wantedSize(
  note: IdeaNote,
  view: TreeView,
  content: TreeCardContent,
): (TreeCardSize & { view: TreeView }) | null {
  const want = treeCardSize(content);
  if (!want) return null;
  const have = {
    width: note.width ?? TREE_NODE_SIZE.width,
    height: note.height ?? TREE_NODE_SIZE.height,
  };
  const auto = note.meta.treeAuto;
  const sameView = note.meta.treeAutoView === view;
  // Resized by hand since the last fit, for this same view: theirs to keep.
  if (typeof auto === 'string' && auto !== sizeKey(have) && sameView) return null;
  if (sameView && auto === sizeKey(want) && sizeKey(have) === sizeKey(want)) return null;
  return { ...want, view };
}

/** Keeps the tree sized to its content and laid out (editors only; bookkeeping, not undo). */
function useTreeKeeper(board: IdeaBoardApi): void {
  const runtime = useAppRuntime();
  const verdictFor: Verdict = useCatalogItemVerdict();
  const codes = useReferenceCodesVersion();
  const catalog = useLiveCatalog();
  const boardRef = useRef(board);
  boardRef.current = board;
  const lastShape = useRef<string | null>(null);
  const { notes, canEdit } = board;
  useEffect(() => {
    if (!canEdit) return;
    const tree = notes.filter(isTreeNode);
    if (!tree.length) return;
    const root = treeRootOf(tree);
    const sizes = new Map<string, TreeCardSize & { view: TreeView }>();
    for (const note of tree) {
      const view = cardView(note, root);
      const locked = !!note.referenceId && verdictFor(note.referenceId).locked;
      const content = cardContent(note, view, locked, (id) => catalog.getItem(id), runtime);
      const size = wantedSize(note, view, content);
      if (size) sizes.set(note.id, size);
    }
    const shape = [
      treeLayoutOf(root),
      root ? `${root.x},${root.y}` : '',
      ...tree
        .map(
          (note) =>
            `${note.id}<${String(note.meta.treeParent ?? '')}#${String(note.meta.treeOrder ?? '')}@${note.width ?? ''}x${note.height ?? ''}`,
        )
        .sort(),
    ].join('|');
    if (!sizes.size && shape === lastShape.current) return;
    lastShape.current = shape;
    boardRef.current.transact((doc) => syncTree(doc, sizes));
  }, [notes, canEdit, verdictFor, codes, catalog, runtime]);
}

export default function SimilarityTreeControls({ board }: { board: IdeaBoardApi }) {
  useLocalTreeViews();
  useTreeKeeper(board);
  const root = treeRootOf(board.notes);
  const runtime = useAppRuntime();
  const view = shownViewAll(root, board.canEdit, runtime);
  const layout = treeLayoutOf(root);
  const editable = board.canEdit && !!root;
  const pickView = (next: TreeView) => {
    if (!editable) {
      setLocalTreeViewAll(next, runtime);
      return;
    }
    board.checkpoint();
    board.transact((doc) => setTreeViewAll(doc, next));
  };
  const pickLayout = (next: TreeLayout) => {
    if (!editable || next === layout) return;
    board.checkpoint();
    board.transact((doc) => setTreeLayout(doc, next));
  };
  return (
    <span className="idea-tree-switch">
      <span className="idea-tree-switch__group" role="group" aria-label="Every card shows">
        <span className="idea-tree-switch__label" aria-hidden>
          Show
        </span>
        {TREE_VIEW_OPTIONS.map(({ id, label, noun, icon: Icon }) => (
          <button
            tabIndex={0}
            key={id}
            type="button"
            className="idea-tree-switch__option"
            aria-pressed={view === id}
            aria-label={label}
            title={`Every card shows its ${noun}`}
            onClick={() => pickView(id)}
          >
            <Icon size={13} aria-hidden />
            <span>{label}</span>
          </button>
        ))}
      </span>
      <span className="idea-tree-switch__divider" aria-hidden />
      <span className="idea-tree-switch__group" role="group" aria-label="Tree layout">
        {LAYOUTS.map(({ id, label, hint, icon: Icon }) => (
          <button
            tabIndex={!editable ? -1 : 0}
            key={id}
            type="button"
            className="idea-tree-switch__option"
            aria-pressed={layout === id}
            aria-label={label}
            title={editable ? hint : `${hint} (only editors can change it)`}
            disabled={!editable}
            onClick={() => pickLayout(id)}
          >
            <Icon size={13} aria-hidden />
            <span>{label}</span>
          </button>
        ))}
      </span>
    </span>
  );
}
