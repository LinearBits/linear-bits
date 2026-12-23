/**
 * Card families: kinds (or variants of one kind) that are the same card seen
 * different ways, so a card switches between them in place instead of being
 * deleted and re-added. The header's type chip and every "Turn into" menu read
 * this registry.
 *
 * - **Note** — Note, Question, Decision, Document, Code (ideaNoteFamily
 *   carries the card's own document across).
 * - **Problem view** — Problem, Animation, Animation code, Similar problems,
 *   Doodles: one problem (`referenceId`) shown five ways.
 * - **Algorithm tool** — the six meta-only visualisers.
 * - **Metric tier** and **Interview panel** — variants of one kind, told apart
 *   by `meta.tier` and `meta.panel`.
 *
 * A switch is one undo step. A card still wearing its old type's default
 * title takes the new type's (a "KPI" turned North star reads "North star").
 */
import {
  ClipboardCheckIcon,
  CompassIcon,
  GaugeIcon,
  SlidersHorizontalIcon,
  type LucideIcon,
} from 'lucide-react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { getLiveCatalog } from '@/content/catalogStore';
import type { IdeaKind, IdeaNote, IdeaNoteMetaPatch } from './ideaBoardDocument';
import { candidatePolicy } from './ideaBoardViewer';
import {
  INTERVIEW_PANELS,
  interviewPanelOf,
  interviewPanelPatch,
  type InterviewPanelId,
} from './ideaInterviewPanels';
import { knownProblemDoodles, problemHasDoodles } from './ideaDoodleRegistry';
import {
  METRIC_TIERS,
  METRIC_TIER_LABEL,
  metricTierPatch,
  type MetricTier,
} from './ideaMetricNode';
import { IDEA_NODE_MANIFEST, type LazyIdeaKind } from './ideaNodeManifest';
import { NOTE_TYPES, convertNoteKind, type NoteFamilyKind } from './ideaNoteFamily';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';

type NodeFamilyId = 'note' | 'study' | 'tools' | 'metric' | 'interview';

export interface NodeType {
  /** Unique within its family: the kind, or the variant's id. */
  id: string;
  kind: IdeaKind;
  label: string;
  /** One line under the label in the type picker. */
  hint: string;
  icon: LucideIcon;
  /** A variant of its kind: the meta that marks it, written on switching to it. */
  meta?: IdeaNoteMetaPatch | undefined;
  /** Titles a fresh card of this type gets; the first one is given on a switch. */
  titles?: ((note: IdeaNote) => readonly string[]) | undefined;
  /** The size a fresh card of this type gets, when it is not its kind's default. */
  size?: { width: number; height: number } | undefined;
}

type SwitchProps = Pick<IdeaNodeBodyProps, 'note' | 'board' | 'env'>;

export interface NodeFamily {
  id: NodeFamilyId;
  /** Heading of the type section in the chip's popover. */
  label: string;
  types: readonly NodeType[];
  /** The type this card is now (undefined: not in the family). */
  typeOf: (note: Pick<IdeaNote, 'kind' | 'meta'>) => NodeType | undefined;
  /** Why this viewer cannot switch the card to `to` right now, else null. */
  blocked?: ((note: IdeaNote, env: IdeaNodeEnv, to: NodeType) => string | null) | undefined;
  /**
   * Finds out what `blocked` cannot know up front (what a problem has), for
   * the type picker to run while it is open; `blocked` then knows it.
   */
  probe?: ((note: Pick<IdeaNote, 'referenceId'>, env: IdeaNodeEnv) => Promise<void>) | undefined;
  /** The switch itself, its own undo step; false when nothing changed. */
  convert: (props: SwitchProps, from: NodeType, to: NodeType) => boolean;
}

const fixed =
  (...titles: string[]) =>
  (): readonly string[] =>
    titles;

/** A lazy kind as a type: the manifest's label and icon, with a picker hint. */
function lazyType(kind: LazyIdeaKind, hint: string, titles?: NodeType['titles']): NodeType {
  const { label, icon } = IDEA_NODE_MANIFEST[kind];
  return { id: kind, kind, label, hint, icon, titles };
}

/**
 * Kinds that read the same fields switch by changing the kind alone. The
 * document clears a card's references on a kind change unless the change
 * names them, so the problem (and palace) the card points at go along.
 */
function swapKind({ note, board }: SwitchProps, _from: NodeType, to: NodeType): boolean {
  if (note.kind === to.kind) return false;
  board.checkpoint();
  board.updateNote(note.id, {
    kind: to.kind,
    referenceId: note.referenceId,
    palaceId: note.palaceId,
  });
  return true;
}

// ---- note ----

const NOTE_TITLES: Partial<Record<NoteFamilyKind, readonly string[]>> = {
  idea: ['Note', 'Idea'],
  question: ['Question'],
  decision: ['Decision'],
  doc: ['Untitled page'],
};

const NOTE_FAMILY: NodeFamily = {
  id: 'note',
  label: 'Type',
  types: NOTE_TYPES.map((type) => {
    const titles = NOTE_TITLES[type.kind];
    return { ...type, id: type.kind, titles: titles ? () => titles : undefined };
  }),
  typeOf: (note) => NOTE_FAMILY.types.find((type) => type.kind === note.kind),
  // A guest's card turned into code they may not edit could never be edited,
  // switched back or removed by them (the board's protected code cards).
  blocked: (note, env, to) =>
    to.kind === 'code' &&
    env.role?.() === 'guest' &&
    (note.meta.locked === true || !candidatePolicy(env).codeEditable)
      ? 'Code cards are read-only for you in this session'
      : null,
  convert: (props, _from, to) => convertNoteKind(props, to.kind as NoteFamilyKind),
};

// ---- problem views ----

/** The problem's own name, when the catalog has it. */
function problemTitle(note: Pick<IdeaNote, 'referenceId'>): string | null {
  if (!note.referenceId) return null;
  try {
    return getLiveCatalog().getItem(note.referenceId)?.title ?? null;
  } catch {
    return null;
  }
}

/**
 * Whether a problem has no replay, learnt by `probe` per problem id (its
 * doodles are the doodle registry's answer). Unknown until then: the picker
 * offers the view, and a body with nothing to show says so (one undo away).
 */
const REPLAY_MISSING_TOKEN = createRuntimeToken<Map<string, boolean>>(
  'career/node-families-replay-missing',
);
const replayMissingOf = (runtime: AppRuntime | undefined) =>
  runtime?.get(REPLAY_MISSING_TOKEN, () => new Map());

async function probeStudyViews(
  { referenceId }: Pick<IdeaNote, 'referenceId'>,
  env: IdeaNodeEnv,
): Promise<void> {
  if (!referenceId) return;
  const replayMissing = replayMissingOf(env.runtime);
  // With doodles off `blocked` says so; their registry is not loaded for nothing.
  // One that did not load (offline, a deploy in between) is asked again next time.
  const askDoodles =
    env.doodlesEnabled?.() !== false && knownProblemDoodles(referenceId, env.runtime) === undefined;
  if (replayMissing?.has(referenceId) && !askDoodles) return;
  const item = getLiveCatalog().getItem(referenceId);
  // A catalog still loading is not an answer: ask again next time.
  if (!item) return;
  const [{ listProblemAnimations }] = await Promise.all([
    import('@/content/problemAnimations'),
    askDoodles ? problemHasDoodles(referenceId, env.runtime) : null,
  ]);
  replayMissing?.set(referenceId, !listProblemAnimations(item).length);
}

const STUDY_FAMILY: NodeFamily = {
  id: 'study',
  label: 'Problem view',
  types: [
    lazyType('problem', 'The brief, test cases and your notes', (note) => {
      const name = problemTitle(note);
      return name ? [name] : [];
    }),
    // The name a replay card gets (animationTitle in ideaAnimationNode, which
    // this registry cannot import: it loads the replay catalog).
    lazyType('animation', 'Its replay, step by step', (note) => {
      const name = problemTitle(note);
      return name ? [`${name} · replay`] : [];
    }),
    lazyType('anim-code', 'The code the replay walks, line by line', fixed('Animation code')),
    lazyType('similar', 'Problems that share its pattern', fixed('Similar problems')),
    lazyType('doodle', 'Its doodle explainer', fixed('Doodles')),
  ],
  typeOf: (note) => STUDY_FAMILY.types.find((type) => type.kind === note.kind),
  // The same views the problem card's spread offers.
  blocked: (note, env, to) => {
    if (!note.referenceId) return 'This card is not tied to a problem';
    // The replay's code is the solution; the replay itself stays (its studio link is hidden).
    if (to.kind === 'anim-code' && candidatePolicy(env).hideSolutions)
      return 'Solutions are hidden in this session';
    if (to.kind === 'similar' && env.similarProblemsEnabled?.() === false)
      return 'Similar problems are turned off';
    if (to.kind === 'doodle')
      return env.doodlesEnabled?.() === false
        ? 'Doodles are turned off'
        : knownProblemDoodles(note.referenceId, env.runtime) === false
          ? 'This problem has no doodles yet'
          : null;
    if (
      (to.kind === 'animation' || to.kind === 'anim-code') &&
      replayMissingOf(env.runtime)?.get(note.referenceId)
    )
      return 'This problem has no replay yet';
    return null;
  },
  probe: probeStudyViews,
  convert: swapKind,
};

// ---- algorithm tools ----

/**
 * The settings each tool keeps in `meta`. A card cycling through the tools
 * keeps them (switching back finds its state), until the card nears the
 * document's meta cap: then the tool being left takes its keys with it.
 */
const TOOL_META: Readonly<Partial<Record<IdeaKind, readonly string[]>>> = {
  'ds-visualizer': [
    'activeBstVal',
    'bstValues',
    'dsMode',
    'graphEdges',
    'graphLabels',
    'targetSum',
    'twoPointerArray',
  ],
  'trace-table': ['tracePreset', 'traceRows'],
  'complexity-calc': ['inputN'],
  'recursion-tree': ['depthN', 'memoMode', 'recProblem'],
  'pattern-archetype': ['patternId'],
  'test-matrix': ['testCases'],
};
/** Meta keys a card may hold before a tool switch sheds the old tool's (cap is 24). */
const TOOL_META_ROOM = 16;

/** Plain meta keys (row keys have their own cap). */
function metaKeyCount(note: Pick<IdeaNote, 'meta'>): number {
  return Object.keys(note.meta).filter((key) => !key.startsWith('row-')).length;
}

const TOOLS_FAMILY: NodeFamily = {
  id: 'tools',
  label: 'Algorithm tool',
  types: [
    lazyType('ds-visualizer', 'A tree, a two-pointer array or a graph', fixed('Data structure')),
    lazyType('trace-table', 'Variables, step by step', fixed('Trace table')),
    lazyType('complexity-calc', 'Compare growth rates for an input size', fixed('Big-O analyzer')),
    lazyType('recursion-tree', 'The call tree, with memo pruning', fixed('Recursion tree')),
    lazyType('pattern-archetype', 'A pattern’s template and tells', fixed('Pattern')),
    lazyType('test-matrix', 'Cases to run and tick off', fixed('Test matrix')),
  ],
  typeOf: (note) => TOOLS_FAMILY.types.find((type) => type.kind === note.kind),
  convert: (props, from, to) => {
    const { note, board } = props;
    if (note.kind === to.kind) return false;
    board.checkpoint();
    const leaving = TOOL_META[from.kind] ?? [];
    const crowded = metaKeyCount(note) > TOOL_META_ROOM;
    if (crowded && leaving.some((key) => key in note.meta))
      board.setNoteMeta(note.id, Object.fromEntries(leaving.map((key) => [key, null])));
    board.updateNote(note.id, {
      kind: to.kind,
      referenceId: note.referenceId,
      palaceId: note.palaceId,
    });
    return true;
  },
};

// ---- metric tiers ----

/** Each tier as the catalog adds it: icon, hint and titles. */
const TIER_INFO: Record<MetricTier, { icon: LucideIcon; hint: string; titles: readonly string[] }> =
  {
    input: {
      icon: SlidersHorizontalIcon,
      hint: 'A lever the team moves directly',
      titles: ['Input metric'],
    },
    kpi: { icon: GaugeIcon, hint: 'A key result fed by input metrics', titles: ['KPI'] },
    'north-star': {
      icon: CompassIcon,
      hint: 'The one number everything ladders to',
      titles: ['North star'],
    },
    criterion: {
      icon: ClipboardCheckIcon,
      hint: 'One scored rubric criterion',
      titles: ['Criterion', 'Scorecard criterion'],
    },
  };

/** A tier switch, its rollup following as the card's Tier setting moves it. */
function writeTier({ note, board }: SwitchProps, _from: NodeType, to: NodeType): boolean {
  board.checkpoint();
  board.setNoteMeta(note.id, metricTierPatch(note.meta, to.id as MetricTier));
  return true;
}

const METRIC_FAMILY: NodeFamily = {
  id: 'metric',
  label: 'Metric tier',
  types: METRIC_TIERS.map((tier) => ({
    id: tier,
    kind: 'metric' as const,
    label: METRIC_TIER_LABEL[tier],
    hint: TIER_INFO[tier].hint,
    icon: TIER_INFO[tier].icon,
    meta: { tier },
    titles: fixed(...TIER_INFO[tier].titles),
  })),
  typeOf: (note) => {
    if (note.kind !== 'metric') return undefined;
    const tier = METRIC_TIERS.find((value) => value === note.meta.tier) ?? 'input';
    return METRIC_FAMILY.types.find((type) => type.id === tier);
  },
  convert: writeTier,
};

// ---- interview panels ----

const INTERVIEW_FAMILY: NodeFamily = {
  id: 'interview',
  label: 'Interview panel',
  types: INTERVIEW_PANELS.map((panel) => ({
    id: panel.id,
    kind: 'interview' as const,
    label: panel.label,
    hint: panel.description,
    icon: panel.icon,
    meta: { panel: panel.id },
    titles: fixed(panel.label),
    size: panel.size,
  })),
  typeOf: (note) =>
    note.kind === 'interview'
      ? INTERVIEW_FAMILY.types.find((type) => type.id === interviewPanelOf(note).id)
      : undefined,
  // Like the card's Tool setting: the interviewer's call, never the candidate's.
  blocked: (_note, env) =>
    env.role?.() === 'guest' ? 'Only the interviewer changes interview tools' : null,
  convert: ({ note, board, env }, _from, to) => {
    board.checkpoint();
    board.setNoteMeta(note.id, interviewPanelPatch(note, to.id as InterviewPanelId));
    if (note.meta.revealedToCandidate === true)
      env.notify(`Hidden ${to.label} from candidate — reveal it to share it`);
    return true;
  },
};

// ---- lookup and switching ----

const FAMILIES: readonly NodeFamily[] = [
  NOTE_FAMILY,
  STUDY_FAMILY,
  TOOLS_FAMILY,
  METRIC_FAMILY,
  INTERVIEW_FAMILY,
];

/** The family a card belongs to, if any. */
export function familyOf(note: Pick<IdeaNote, 'kind' | 'meta'>): NodeFamily | null {
  return FAMILIES.find((family) => family.typeOf(note)) ?? null;
}

/**
 * The action id of a "Turn into" for `type`: kinds keep their long-standing
 * `turn-into-<kind>`, variants add their id (`turn-into-metric-kpi`).
 */
export function nodeTypeActionId(type: NodeType): string {
  return type.meta ? `turn-into-${type.kind}-${type.id}` : `turn-into-${type.kind}`;
}

/**
 * Switch a card to another type of its family, in place. A card still wearing
 * its old type's default title takes the new one's. False when nothing changed.
 */
export function switchNodeType(props: SwitchProps, to: NodeType): boolean {
  const { note, board } = props;
  const family = familyOf(note);
  const from = family?.typeOf(note);
  if (!family || !from || from.id === to.id || !family.types.includes(to)) return false;
  if (!family.convert(props, from, to)) return false;
  const title = note.title.trim();
  const next = to.titles?.(note)[0];
  if (next && title !== next && (!title || from.titles?.(note).includes(title)))
    board.updateNote(note.id, { title: next.slice(0, 100) });
  return true;
}
