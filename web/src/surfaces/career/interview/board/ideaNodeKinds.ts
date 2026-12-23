/**
 * Kind → node module. Each kind's body, badge and features live in its own
 * file. The text kinds are bundled with the board; every other kind's module
 * is code-split (`ideaNodeLoader`): its entry here is the manifest plus a body
 * that loads the module, and its badge, settings, actions, link and summary
 * read through to the module once it is in.
 */
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import type { BoardDensity } from './ideaBoardAppearance';
import type { IdeaKind, IdeaNote } from './ideaBoardDocument';
import { DECISION_NODE, IDEA_NODE, QUESTION_NODE } from './IdeaTextCardBody';
import { IDEA_NODE_MANIFEST, type LazyIdeaKind } from './ideaNodeManifest';
import {
  REFERENCE_SOLUTION_LINE,
  isReferenceSolution,
  lazyNodeBody,
  loadedNodeKind,
} from './ideaNodeLoader';
import type { IdeaNodeKindModule } from './ideaNodeTypes';
import { storedSizeOver } from './ideaNodeSize';
import { referenceReadable } from './ideaReferenceAccess';

function lazyKind(kind: LazyIdeaKind): IdeaNodeKindModule {
  const full = () => loadedNodeKind(kind);
  return {
    ...IDEA_NODE_MANIFEST[kind],
    Body: lazyNodeBody(kind),
    get Badge() {
      return full()?.Badge;
    },
    get Settings() {
      return full()?.Settings;
    },
    get Edge() {
      return full()?.Edge;
    },
    get actions() {
      return full()?.actions;
    },
    get href() {
      return full()?.href;
    },
    get summary() {
      return full()?.summary;
    },
  };
}

const IDEA_NODE_KINDS: Record<IdeaKind, IdeaNodeKindModule> = {
  idea: IDEA_NODE,
  question: QUESTION_NODE,
  decision: DECISION_NODE,
  code: lazyKind('code'),
  whiteboard: lazyKind('whiteboard'),
  image: lazyKind('image'),
  problem: lazyKind('problem'),
  room: lazyKind('room'),
  metric: lazyKind('metric'),
  interview: lazyKind('interview'),
  tool: lazyKind('tool'),
  app: lazyKind('app'),
  doc: lazyKind('doc'),
  animation: lazyKind('animation'),
  'ds-visualizer': lazyKind('ds-visualizer'),
  'trace-table': lazyKind('trace-table'),
  'complexity-calc': lazyKind('complexity-calc'),
  'recursion-tree': lazyKind('recursion-tree'),
  'pattern-archetype': lazyKind('pattern-archetype'),
  'test-matrix': lazyKind('test-matrix'),
  'scene-link': lazyKind('scene-link'),
  'dojo-mini': lazyKind('dojo-mini'),
  'anim-code': lazyKind('anim-code'),
  similar: lazyKind('similar'),
  doodle: lazyKind('doodle'),
  simulator: lazyKind('simulator'),
  'problem-tree': lazyKind('problem-tree'),
};

/**
 * Kinds whose bodies read other cards or links while rendering (rollups,
 * linked problems, underlays). They re-render on any document change; every
 * other kind only when its own note changes (or while selected, so its
 * actions — a room's peg count — stay current).
 */
const READS_BOARD: ReadonlySet<IdeaKind> = new Set<IdeaKind>([
  'anim-code',
  'similar',
  'problem-tree',
  'code',
  'animation',
  'problem',
  'whiteboard',
  'metric',
]);

/**
 * Whether a card's body reads the rest of the board. Given the note, a sketch
 * only does while it is drawn over an image card.
 */
export function kindReadsBoard(kind: IdeaKind, note?: Pick<IdeaNote, 'meta'>): boolean {
  if (kind === 'whiteboard' && note) return typeof note.meta.under === 'string';
  return READS_BOARD.has(kind);
}

/**
 * Kinds with a tab in the board settings dialog, in palette order. Legacy
 * `tool` cards (tools live on the rail now) and the interview dock's panels
 * have no settings of their own.
 */
export function settingsKinds(): IdeaNodeKindModule[] {
  return Object.values(IDEA_NODE_KINDS).filter(
    (module) => module.kind !== 'tool' && module.kind !== 'interview',
  );
}

export function nodeKind(
  kind: IdeaKind,
  runtime: AppRuntime = currentAppRuntime(),
): IdeaNodeKindModule {
  const base = IDEA_NODE_KINDS[kind] ?? IDEA_NODE;
  const loaded = loadedNodeKind(kind, runtime);
  if (!loaded) return base;
  return {
    ...base,
    Badge: loaded.Badge,
    Settings: loaded.Settings,
    Edge: loaded.Edge,
    actions: loaded.actions,
    href: loaded.href,
    summary: loaded.summary,
  };
}

/**
 * A card's plain text for exports and outlines: its kind's summary, else its
 * body (never a reference solution's code before its kind can gate it).
 */
export function cardSummary(note: IdeaNote, runtime: AppRuntime = currentAppRuntime()): string {
  if (referenceCodeHidden(note, runtime)) return REFERENCE_SOLUTION_LINE;
  return nodeKind(note.kind, runtime).summary?.(note, runtime) ?? note.body;
}

/**
 * Whether this viewer may not read a reference solution's code (copy, export):
 * hidden until the code kind's gate says otherwise.
 */
export function referenceCodeHidden(
  note: IdeaNote,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return isReferenceSolution(note) && !referenceReadable(note, runtime);
}

/** Default card size for a kind (new cards and cards that were never resized). */
export function nodeDefaultSize(kind: IdeaKind | undefined): { width: number; height: number } {
  return nodeKind(kind ?? 'idea').size;
}

/** The most room a card gets in compact view. */
const COMPACT_SIZE = { width: 260, height: 112 };

/** Stored size, with the old cramped replay cards opened up to the current default. */
export function storedNoteSize(note: {
  kind?: IdeaKind | undefined;
  width?: number | null | undefined;
  height?: number | null | undefined;
}): {
  width: number;
  height: number;
} {
  return storedSizeOver(nodeDefaultSize(note.kind), note);
}

/** The size a card is drawn at: its own size, capped in compact view, a fixed tile in mini view. */
export function displayNoteSize(
  note: Pick<IdeaNote, 'kind' | 'width' | 'height'>,
  density: BoardDensity,
): { width: number; height: number } {
  if (density === 'mini') return { width: 112, height: 88 };
  const size = storedNoteSize(note);
  if (density === 'compact')
    return {
      width: Math.min(size.width, COMPACT_SIZE.width),
      height: Math.min(size.height, COMPACT_SIZE.height),
    };
  return size;
}

/**
 * Kinds whose working body needs far more room than a compact card has (their
 * minimum height is well past the cap). In compact view they show their
 * zoomed-out summary instead of a clipped body, until someone edits them.
 */
export function compactShowsSummary(kind: IdeaKind): boolean {
  return nodeKind(kind).minSize.height >= COMPACT_SIZE.height + 88;
}
