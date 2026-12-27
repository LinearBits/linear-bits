/**
 * A problem in the study canvas's similarity tree (`similarityTree`). The
 * card shows its problem one of three ways — its memory room, its reference
 * solution or the problem itself — through the room, code and problem
 * cards' own bodies. The switch in its header picks this card's view; the
 * Similarity tab's switch picks it for the whole tree (`similarityTreeView`).
 * The tab keeps every card sized to what it shows (`SimilarityTreeControls`).
 *
 * Its one branch point, on its foot, opens the next level: the problems most
 * like this one (the Similar dialog's list, else the problem's neighbours in
 * the path; the root of a curated family canvas gets its family), each on a
 * card linked from this one. Pressed again, it folds that branch away.
 */
import { chordHint } from '@/lib/utils/keyboard';
import { lazy, Suspense, useMemo, useState, type ComponentType } from 'react';
import {
  ArrowUpRightIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsDownUpIcon,
  DoorOpenIcon,
  GitForkIcon,
  Loader2Icon,
  PlusIcon,
  StarIcon,
} from 'lucide-react';
import { getLiveCatalog, useCatalogItem } from '@/content/catalogStore';
import { ensureSimilarProblemsIndex, similarProblemsFor } from '@/content/similarProblems';
import { countLabel } from '@/lib/utils/plural';
import { similarDialogNeighbours } from '@/surfaces/learning/learn/similar/useSimilarDialogNeighbours';
import { problemStudyCanvasPath } from '@/lib/navigation/problemCanvasUrl';
import type { IdeaNote } from './ideaBoardDocument';
import { problemStudioUrl } from './ideaBoardLinks';
import { candidatePolicy } from './ideaBoardViewer';
import type {
  IdeaNodeAction,
  IdeaNodeBodyProps,
  IdeaNodeEnv,
  IdeaNodeKindModule,
} from './ideaNodeTypes';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { FAMILY_PROBLEMS, isFamilyStudyCanvas } from './problemCanvasFamilyIds';
import {
  expandTreeNode,
  foldTreeNode,
  setTreeView,
  treeBranchSize,
  treeChildren,
  type TreePick,
} from './similarityTree';
import { treeRoomOf, treeRooms } from './similarityTreeRooms';
import {
  TREE_VIEW_OPTIONS,
  setLocalTreeView,
  shownView,
  treeLayoutOf,
  treeRootOf,
  useLocalTreeViews,
  type TreeView,
} from './similarityTreeView';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import './idea-node-study.css';
import './idea-node-tree.css';

/** How many problems a branch opens: the root's first level is wider. */
const ROOT_LEVEL = 7;
const BRANCH_LEVEL = 5;

const lazyBody = (
  load: () => Promise<{ default: ComponentType<IdeaNodeBodyProps> }>,
): ComponentType<IdeaNodeBodyProps> => lazy(load);
const RoomBody = lazyBody(() =>
  import('./IdeaRoomCardBody').then((module) => ({ default: module.ROOM_NODE.Body })),
);
const CodeBody = lazyBody(() =>
  import('./IdeaCodeCardBody').then((module) => ({ default: module.CODE_NODE.Body })),
);
const ProblemBody = lazyBody(() =>
  import('./IdeaProblemCardBody').then((module) => ({ default: module.PROBLEM_NODE.Body })),
);

const VIEW_BODY: Record<TreeView, ComponentType<IdeaNodeBodyProps>> = {
  room: RoomBody,
  code: CodeBody,
  problem: ProblemBody,
};

/** What this viewer sees on the card (re-renders on a read-only viewer's own switch). */
function useCardView(note: IdeaNote, board: IdeaBoardApi): TreeView {
  const runtime = useAppRuntime();
  useLocalTreeViews();
  return shownView(note, treeRootOf(board.notes), board.canEdit, runtime);
}

function pickView(
  note: IdeaNote,
  board: IdeaBoardApi,
  view: TreeView,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (!board.canEdit) {
    setLocalTreeView(note.id, view, runtime);
    return;
  }
  board.checkpoint();
  board.transact((doc) => setTreeView(doc, note.id, view));
}

/** The card as the chosen view's own kind reads it. */
function viewNote(note: IdeaNote, view: TreeView, roomId: string | undefined): IdeaNote | null {
  if (view === 'code')
    return {
      ...note,
      kind: 'code',
      // The doc never holds a reference solution's code; this card's notes are not code.
      body: '',
      language: 'java',
      meta: { ...note.meta, reference: true, problem: note.referenceId },
    };
  if (view === 'problem') return { ...note, kind: 'problem' };
  return roomId ? { ...note, kind: 'room', meta: { ...note.meta, roomId } } : null;
}

function RoomSwitcher({
  note,
  board,
  rooms,
  room,
  onPick,
}: {
  note: IdeaNote;
  board: IdeaBoardApi;
  rooms: ReturnType<typeof treeRooms>;
  room: ReturnType<typeof treeRooms>[number];
  onPick: (roomId: string) => void;
}) {
  const at = rooms.indexOf(room);
  const step = (by: number) => {
    const next = rooms[(at + by + rooms.length) % rooms.length]!;
    if (board.canEdit) board.setNoteMeta(note.id, { treeRoomId: next.variant ? next.id : null });
    else onPick(next.id);
  };
  const name = room.variant ?? 'Main room';
  return (
    <div className="idea-tree__rooms nodrag" role="group" aria-label="Memory rooms">
      <button
        tabIndex={0}
        type="button"
        aria-label="Previous room"
        onClick={(event) => {
          event.stopPropagation();
          step(-1);
        }}
      >
        <ChevronLeftIcon size={13} aria-hidden />
      </button>
      <span title={name}>
        <strong>{name}</strong>
        <em>
          {at + 1} of {rooms.length}
        </em>
      </span>
      <button
        tabIndex={0}
        type="button"
        aria-label="Next room"
        onClick={(event) => {
          event.stopPropagation();
          step(1);
        }}
      >
        <ChevronRightIcon size={13} aria-hidden />
      </button>
    </div>
  );
}

function TreeBody(props: IdeaNodeBodyProps) {
  const { note, board, far } = props;
  const view = useCardView(note, board);
  const item = useCatalogItem(note.referenceId);
  const rooms = useMemo(
    () => treeRooms(note.referenceId, note.title, item),
    [note.referenceId, note.title, item],
  );
  // A viewer who cannot edit flips rooms for themselves.
  const [ownRoom, setOwnRoom] = useState<string | null>(null);
  const room = treeRoomOf(rooms, board.canEdit ? note.meta.treeRoomId : ownRoom);
  const shown = useMemo(() => viewNote(note, view, room?.id), [note, view, room?.id]);
  if (!note.referenceId)
    return <p className="idea-study__status">This card is not tied to a problem.</p>;
  const Body = VIEW_BODY[view];
  return (
    <div
      className="idea-tree"
      data-view={view}
      data-root={note.meta.treeRoot === true || undefined}
      data-far={far || undefined}
    >
      {view === 'room' && rooms.length > 1 && !far && room ? (
        <RoomSwitcher note={note} board={board} rooms={rooms} room={room} onPick={setOwnRoom} />
      ) : null}
      <div className="idea-tree__view">
        {shown ? (
          <Suspense
            fallback={
              <p className="idea-study__status" role="status">
                <Loader2Icon size={13} className="idea-tree__spin" aria-hidden /> Loading…
              </p>
            }
          >
            <Body {...props} note={shown} />
          </Suspense>
        ) : (
          <p className="idea-study__status idea-tree__empty">
            <DoorOpenIcon size={14} aria-hidden /> No memory room for this problem yet.
          </p>
        )}
      </div>
    </div>
  );
}

/** After the title: main problem or kinship, difficulty, then the card's own view switch. */
function TreeBadge({ note, board }: IdeaNodeBodyProps) {
  const runtime = useAppRuntime();
  const view = useCardView(note, board);
  const item = useCatalogItem(note.referenceId);
  const why = typeof note.meta.treeWhy === 'string' ? note.meta.treeWhy : '';
  const level = item?.difficulty?.toLowerCase();
  return (
    <>
      {note.meta.treeRoot === true ? (
        <span
          className="idea-tree__chip idea-tree__chip--root"
          title="The problem this tree grows from"
        >
          <StarIcon size={10} aria-hidden /> Main
        </span>
      ) : why ? (
        <span className="idea-tree__chip" title={`In the tree for: ${why.toLowerCase()}`}>
          {why}
        </span>
      ) : null}
      {item?.difficulty ? (
        <span className="idea-tree__level" data-level={level}>
          {item.difficulty}
        </span>
      ) : null}
      <span className="idea-tree__switch nodrag" role="group" aria-label={`${note.title} shows`}>
        {TREE_VIEW_OPTIONS.map(({ id, label, noun, icon: Icon }) => (
          <button
            tabIndex={0}
            key={id}
            type="button"
            aria-pressed={view === id}
            aria-label={label}
            title={`Show its ${noun}`}
            onPointerDown={(event) => event.stopPropagation()}
            onDoubleClick={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              pickView(note, board, id, runtime);
            }}
          >
            <Icon size={12} aria-hidden />
            <span>{label}</span>
          </button>
        ))}
      </span>
    </>
  );
}

/** The problems the next level offers under `note`. */
async function treePicks(
  note: IdeaNote,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<TreePick[]> {
  const catalog = getLiveCatalog();
  if (note.meta.treeRoot === true && isFamilyStudyCanvas(note.referenceId))
    return FAMILY_PROBLEMS.filter((entry) => entry.id !== note.referenceId).map((entry) => ({
      itemId: entry.id,
      title: catalog.getItem(entry.id)?.title ?? entry.title,
      why: 'Same family',
    }));
  // A failed index load is not "no similar problems": openBranch says to try again.
  if (!(await ensureSimilarProblemsIndex(runtime))) {
    throw new Error('Similar problems index not loaded');
  }
  const item = catalog.getItem(note.referenceId);
  if (!item) return [];
  const nearby = similarProblemsFor(item, 8, runtime);
  const kin = similarDialogNeighbours(catalog.items, item, nearby);
  // A problem with none of the dialog's kinships still branches: to its neighbours in the path.
  return (kin.length ? kin : nearby).map((problem) => ({
    itemId: problem.itemId,
    title: problem.title,
    why: problem.relationLabel,
  }));
}

/** Branches being opened: a second press while the list loads does nothing. */
const OPENING_TOKEN = createRuntimeToken<Set<string>>('career/problem-tree-opening');
const openingSetOf = (runtime: AppRuntime | undefined) =>
  runtime?.get(OPENING_TOKEN, () => new Set());

/** Opens the level under `note`; resolves to how many cards it added. */
async function openBranch(note: IdeaNote, env: IdeaNodeEnv): Promise<number> {
  const opening = openingSetOf(env.runtime);
  if (opening?.has(note.id)) return 0;
  opening?.add(note.id);
  try {
    const picks = await treePicks(note, env.runtime);
    const board = env.board();
    if (!board.canEdit) return 0;
    board.checkpoint();
    const limit = note.meta.treeRoot === true ? ROOT_LEVEL : BRANCH_LEVEL;
    const author = env.selfName() || 'Study canvas';
    // One problem under two catalog ids (a plugin id and its curated item) counts once.
    const catalog = getLiveCatalog();
    const identity = (id: string) => catalog.getItem(id)?.id ?? id;
    const added =
      board.transact((doc) => expandTreeNode(doc, note.id, picks, author, limit, identity)) ?? [];
    if (!added.length) {
      env.notify(
        picks.length
          ? 'Every problem like this one is already in the tree'
          : 'No similar problems for this one yet',
      );
      return 0;
    }
    env.notify(`Opened ${countLabel(added.length, 'similar problem')}`);
    // Frame the new level once the tab has sized and laid it out.
    setTimeout(() => {
      const notes = env.board().notes;
      const shown = notes.filter((card) => card.id === note.id || added.includes(card.id));
      if (!shown.length || !env.revealArea) return;
      const right = (card: IdeaNote) => card.x + (card.width ?? 0);
      const bottom = (card: IdeaNote) => card.y + (card.height ?? 0);
      const x = Math.min(...shown.map((card) => card.x));
      const y = Math.min(...shown.map((card) => card.y));
      env.revealArea({
        x,
        y,
        width: Math.max(...shown.map(right)) - x,
        height: Math.max(...shown.map(bottom)) - y,
      });
    }, 220);
    return added.length;
  } catch {
    env.notify('Could not load similar problems — try again');
    return 0;
  } finally {
    opening?.delete(note.id);
  }
}

function foldBranch(note: IdeaNote, env: IdeaNodeEnv): void {
  const board = env.board();
  if (!board.canEdit) return;
  board.checkpoint();
  const folded = board.transact((doc) => foldTreeNode(doc, note.id)) ?? 0;
  if (folded)
    env.notify(
      `Folded ${countLabel(folded, 'problem')} away · ${chordHint('⌘Z')} brings them back`,
    );
}

/** The card's one branch point, on its foot (by its spine when the tree stands vertical). */
function TreeEdge({ note, board, env }: IdeaNodeBodyProps) {
  const notes = board.notes;
  const children = useMemo(() => treeChildren(notes, note.id).length, [notes, note.id]);
  const branch = useMemo(() => treeBranchSize(notes, note.id), [notes, note.id]);
  const layout = treeLayoutOf(treeRootOf(notes));
  const [busy, setBusy] = useState(false);
  // Pressed with nothing new to open: say so until the tree changes.
  const [spentAt, setSpentAt] = useState<number | null>(null);
  const spent = spentAt !== null && spentAt === notes.length;
  const open = children > 0;
  if (!board.canEdit && !open) return null;
  const label = open
    ? `Fold the ${countLabel(branch, 'problem')} under ${note.title}`
    : spent
      ? `Every problem like ${note.title} is already in the tree`
      : `Open the problems like ${note.title}`;
  return (
    <button
      tabIndex={!board.canEdit || busy ? -1 : 0}
      type="button"
      className="idea-tree__branch nodrag"
      data-layout={layout}
      data-open={open || undefined}
      data-spent={spent || undefined}
      aria-expanded={open}
      aria-busy={busy || undefined}
      aria-label={label}
      title={label}
      disabled={!board.canEdit || busy}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        if (open) {
          foldBranch(note, env);
          return;
        }
        setBusy(true);
        const size = notes.length;
        void openBranch(note, env)
          .then((added) => setSpentAt(added ? null : size))
          .finally(() => setBusy(false));
      }}
    >
      {busy ? (
        <Loader2Icon size={13} className="idea-tree__spin" aria-hidden />
      ) : spent ? (
        <CheckIcon size={13} aria-hidden />
      ) : (
        <GitForkIcon size={13} aria-hidden />
      )}
      {open ? (
        <>
          <span className="idea-tree__count">{children}</span>
          <ChevronsDownUpIcon size={12} className="idea-tree__fold" aria-hidden />
        </>
      ) : spent ? (
        <span className="idea-tree__hint">All in tree</span>
      ) : (
        <>
          <span className="idea-tree__hint">Similar</span>
          <PlusIcon size={12} aria-hidden />
        </>
      )}
    </button>
  );
}

function treeActions({ note, board, env }: IdeaNodeBodyProps): IdeaNodeAction[] {
  const open = treeChildren(board.notes, note.id).length > 0;
  const view = shownView(note, treeRootOf(board.notes), board.canEdit, env.runtime);
  return [
    {
      id: 'branch',
      label: open ? 'Fold the problems under this one' : 'Open the problems like this one',
      icon: open ? ChevronsDownUpIcon : GitForkIcon,
      group: 'create',
      primary: true,
      disabled: !board.canEdit,
      run: () => (open ? foldBranch(note, env) : void openBranch(note, env)),
    },
    ...TREE_VIEW_OPTIONS.map(({ id, noun, icon }) => ({
      id: `view-${id}`,
      label: `Show its ${noun}`,
      icon,
      group: 'edit' as const,
      active: view === id,
      run: () => pickView(note, board, id, env.runtime),
    })),
    {
      id: 'study-canvas',
      label: 'Open its study canvas',
      icon: ArrowUpRightIcon,
      group: 'app',
      disabled: !note.referenceId || candidatePolicy(env).hideSolutions,
      run: () => {
        window.open(problemStudyCanvasPath(note.referenceId), '_blank', 'noopener,noreferrer');
      },
    },
  ];
}

export const PROBLEM_TREE_NODE: IdeaNodeKindModule = {
  kind: 'problem-tree',
  label: 'Similarity node',
  icon: GitForkIcon,
  size: { width: 620, height: 560 },
  minSize: { width: 360, height: 140 },
  Body: TreeBody,
  Badge: TreeBadge,
  Edge: TreeEdge,
  actions: treeActions,
  edit: 'inline',
  href: (note) => (note.referenceId ? problemStudioUrl(note.referenceId) : null),
  summary: (note) => {
    const why = typeof note.meta.treeWhy === 'string' ? note.meta.treeWhy : '';
    const body = note.body.trim();
    return [why ? `${note.title} (${why.toLowerCase()})` : note.title, body]
      .filter(Boolean)
      .join('\n');
  },
  skin: () => 'notebook',
};
