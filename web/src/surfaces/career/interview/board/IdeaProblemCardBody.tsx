/**
 * Problem node — a catalog problem on the Ideas board, laid out like the
 * problem page in miniature. The header carries difficulty and the companies
 * it was reported at; the body has three faces the room shares (`meta.view`):
 * the Brief (recognise it, bounds, invariant, watch out…), the test Cases
 * (one at a time, `meta.case`) and the team's Notes (double-click edits).
 * A spread row along the bottom adds or jumps to the page's other panels as
 * their own cards: the replay, the reference solution, the memory room and
 * the hands-on game. A locked problem shows only its title, chips and a lock.
 */
import { useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  BookImage,
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  Clock,
  Code2,
  DoorOpen,
  Eye,
  EyeOff,
  Film,
  Gauge,
  HelpCircle,
  Joystick,
  LayoutTemplate,
  Link2,
  LogIn,
  Network,
  NotebookPen,
  PencilLine,
  Shapes,
  Sparkles,
  Split,
  SquareArrowOutUpRight,
  SquareCode,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import { getLiveCatalog, useCatalogItem } from '@/content/catalogStore';
import type { ProblemBrief, ProblemBriefPoint } from '@/content/problemBriefs';
import { ensureSimilarProblemsIndex, similarProblemsFor } from '@/content/similarProblems';
import type { Item } from '@/content/types';
import { useProblemBrief } from '@/surfaces/learning/sync/useProblemBrief';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  mergeCatalogItemAccess,
  usePracticeAccess,
} from '@/surfaces/learning/learn/premium/practiceAccess';
import { listProblemAnimations } from '@/content/problemAnimations';
import {
  enrichProblemBriefWithMemory,
  useProblemStudioMemory,
} from '@/surfaces/learning/panels/problem/problemStudioMemory';
import { copyTextToClipboard } from '../interviewControls';
import { lockedLine, useAppEntityAccess } from './appEntities/appEntityAccess';
import { dojoGameIdForProblem } from './appEntities/dojoAdapter';
import { animationPreset } from './ideaAnimationNode';
import { problemStudioUrl as studioUrl } from './ideaBoardLinks';
import { candidatePolicy } from './ideaBoardViewer';
import type { IdeaNote, IdeaNotePreset } from './ideaBoardDocument';
import { useSharedNoteMeta } from './ideaCardBodyKit';
import { IdeaNotesEditor } from './ideaCardNotesEditor';
import {
  SettingsNumber,
  SettingsRow,
  SettingsSegmented,
  SettingsSelect,
  SettingsSwitch,
} from './IdeaSettingsControls';
import {
  ATTEMPT_MINUTES_MAX,
  ATTEMPT_MINUTES_MIN,
  briefPointHiddenWhenBlind,
  caseValueText,
  isProblemView,
  PROBLEM_LEVEL_LABEL,
  PROBLEM_LEVEL_TONE,
  PROBLEM_SPREAD_LABEL,
  PROBLEM_SPREAD_PARTS,
  PROBLEM_VIEW_LABEL,
  PROBLEM_VIEWS,
  problemAttemptMinutes,
  problemBlurb,
  problemCompanies,
  problemLevel,
  problemSpread,
  problemsOnBoard,
  sharedTagNeighbours,
  solvedLabel,
  timedAttemptMinutes,
  type ProblemSpreadPart,
  type ProblemView,
} from './ideaProblemNode';
import { problemRoomPreset } from './ideaRoomNode';
import { useProblemHasDoodles } from './ideaDoodleRegistry';
import { scratchCardPreset } from './problemScratchCode';
import type {
  IdeaNodeAction,
  IdeaNodeBodyProps,
  IdeaNodeEnv,
  IdeaNodeKindModule,
} from './ideaNodeTypes';
import './idea-node-problem.css';

const MAX_SIMILAR = 3;
const NO_INPUTS = [] as const;
const SPREAD_ICON: Readonly<Record<ProblemSpreadPart, LucideIcon>> = {
  animation: Film,
  code: SquareCode,
  solution: Code2,
  scratch: NotebookPen,
  similar: Shapes,
  doodle: PencilLine,
  room: DoorOpen,
  scene: BookImage,
  game: Joystick,
};
/** More parts than this and the row shows icons only (names stay in tooltips and labels). */
const SPREAD_LABELLED_MAX = 4;
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/**
 * Whether this viewer may open the reference solution, per card. The body
 * learns it from the access hooks; the menu's action (built without hooks)
 * reads it here.
 */
const solutionAllowed = new Map<string, boolean>();

/** The Studio workspace for a problem; null for a card not tied to the catalog. */
function problemStudioUrl(note: Pick<IdeaNote, 'referenceId'>): string | null {
  return note.referenceId ? studioUrl(note.referenceId) : null;
}

function problemTitle(note: IdeaNote, fallback?: string): string {
  return note.title || fallback || 'Untitled problem';
}

function openInNewTab(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}

// ---- notes ------------------------------------------------------------------

function ProblemNotes({ note, board }: Pick<IdeaNodeBodyProps, 'note' | 'board'>) {
  const notes = note.body.trim();
  return notes ? (
    <p className="idea-problem__notes">
      <NotebookPen size={11} aria-hidden />
      <span>{notes}</span>
    </p>
  ) : (
    <p className="idea-problem__notes idea-problem__notes--empty">
      {board.canEdit ? 'Double-click or press Enter to add team notes' : 'No team notes yet.'}
    </p>
  );
}

// ---- brief ------------------------------------------------------------------

function constraintItems(point: ProblemBriefPoint): string[] {
  if (point.items?.length) return point.items.map((item) => item.trim()).filter(Boolean);
  return point.text
    .split(/\s*[·|]\s*|\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function BriefPoints({ points, blind }: { points: readonly ProblemBriefPoint[]; blind: boolean }) {
  const shown = points.filter((point) => !(blind && briefPointHiddenWhenBlind(point.kind)));
  if (!shown.length) return null;
  return (
    <ol className="idea-problem__points" aria-label="Problem brief">
      {shown.map((point, index) => (
        <li key={`${point.kind}:${index}`} className="idea-problem__point" data-kind={point.kind}>
          <span className="idea-problem__point-label">{point.label}</span>
          {point.kind === 'constraints' ? (
            <ul className="idea-problem__bounds" aria-label="Input bounds">
              {constraintItems(point).map((item, chip) => (
                <li key={`${chip}:${item}`}>
                  <code>{item}</code>
                </li>
              ))}
            </ul>
          ) : point.code || point.kind === 'equation' ? (
            <code className="idea-problem__point-code">{point.text}</code>
          ) : (
            <p className="idea-problem__point-text">{point.text}</p>
          )}
        </li>
      ))}
    </ol>
  );
}

function ProblemFacts({ item, note, blind }: { item: Item; note: IdeaNote; blind: boolean }) {
  const tags = item.tags;
  const minutes = item.estimatedMinutes;
  // `timedMinutes` alone is the chosen length; `timedAt` says an attempt is running.
  const timed =
    note.status === 'working' && isNumber(note.meta.timedAt)
      ? problemAttemptMinutes(note, problemLevel(item.difficulty))
      : null;
  if (!blind && !tags.length && !minutes && timed === null) return null;
  return (
    <ul className="idea-problem__facts" aria-label="Problem facts">
      {blind ? (
        <li className="idea-problem__fact">
          <EyeOff size={10} aria-hidden /> Pattern hidden
        </li>
      ) : (
        tags.slice(0, 3).map((tag) => (
          <li key={tag} className="idea-problem__tag">
            #{tag}
          </li>
        ))
      )}
      {minutes ? (
        <li className="idea-problem__fact" title="Estimated time">
          <Clock size={10} aria-hidden /> {minutes} min
        </li>
      ) : null}
      {timed !== null ? (
        <li className="idea-problem__fact idea-problem__fact--live">
          <Timer size={10} aria-hidden /> Timed · {timed} min
        </li>
      ) : null}
    </ul>
  );
}

function BriefFace({
  item,
  note,
  brief,
  blind,
}: {
  item: Item;
  note: IdeaNote;
  brief: ProblemBrief | null | undefined;
  blind: boolean;
}) {
  const points = brief?.points ?? [];
  const blurb = problemBlurb(item);
  return (
    <div className="idea-problem__face idea-problem__face--brief">
      {points.length ? (
        <BriefPoints points={points} blind={blind} />
      ) : blurb ? (
        <p className="idea-problem__statement">{blurb}</p>
      ) : brief === undefined ? (
        <p className="idea-problem__statement idea-problem__statement--empty" role="status">
          Loading the brief…
        </p>
      ) : (
        <p className="idea-problem__statement idea-problem__statement--empty">No brief yet.</p>
      )}
      <ProblemFacts item={item} note={note} blind={blind} />
    </div>
  );
}

// ---- page -------------------------------------------------------------------

/**
 * The problem page's first column on one sheet: who reports it, the brief,
 * the test cases and the team's notes, top to bottom.
 */
function PageFace({
  item,
  note,
  board,
  brief,
  blind,
}: {
  item: Item;
  note: IdeaNote;
  board: IdeaNodeBodyProps['board'];
  brief: ProblemBrief | null | undefined;
  blind: boolean;
}) {
  const { shown, more } = useMemo(() => problemCompanies(item), [item]);
  return (
    <div className="idea-problem__face idea-problem__face--page" data-testid="idea-problem-page">
      {shown.length ? (
        <p className="idea-problem__reported">
          <span>Community-reported at</span>
          {shown.map((company) => (
            <span key={company.id} className="idea-problem__company">
              <CompanyAvatar company={company} size="sm" />
              {company.name}
            </span>
          ))}
          {more ? <span className="idea-problem__company">+{more}</span> : null}
        </p>
      ) : null}
      <section className="idea-problem__sheet" aria-label="Brief">
        <h4 className="idea-problem__sheet-head">Brief</h4>
        <BriefFace item={item} note={note} brief={brief} blind={blind} />
      </section>
      <section className="idea-problem__sheet" aria-label="Test cases">
        <h4 className="idea-problem__sheet-head">Test cases</h4>
        <CasesFace note={note} board={board} brief={brief} />
      </section>
      <section className="idea-problem__sheet idea-problem__sheet--notes" aria-label="Team notes">
        <h4 className="idea-problem__sheet-head">Team notes</h4>
        <ProblemNotes note={note} board={board} />
      </section>
    </div>
  );
}

// ---- cases ------------------------------------------------------------------

function CasesFace({
  note,
  board,
  brief,
}: {
  note: IdeaNote;
  board: IdeaNodeBodyProps['board'];
  brief: ProblemBrief | null | undefined;
}) {
  const cases = brief?.cases ?? [];
  const [wanted, setCase] = useSharedNoteMeta(note, board, 'case', 0, isNumber);
  if (!cases.length) {
    return (
      <p className="idea-problem__statement idea-problem__statement--empty" role="status">
        {brief === undefined ? 'Loading the cases…' : 'No test cases on this problem yet.'}
      </p>
    );
  }
  const index = Math.max(0, Math.min(cases.length - 1, Math.round(wanted)));
  const current = cases[index]!;
  const step = (delta: number) => setCase((index + delta + cases.length) % cases.length);
  return (
    <div className="idea-problem__face idea-problem__face--cases" data-testid="idea-problem-cases">
      <div className="idea-problem__case-nav">
        <span className="idea-problem__case-label">{current.label || `Example ${index + 1}`}</span>
        <span className="idea-problem__case-count">
          {index + 1} of {cases.length}
        </span>
        <button
          type="button"
          aria-label="Previous case"
          disabled={cases.length < 2}
          onClick={() => step(-1)}
        >
          <ChevronLeft size={12} aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Next case"
          disabled={cases.length < 2}
          onClick={() => step(1)}
        >
          <ChevronRight size={12} aria-hidden />
        </button>
      </div>
      <dl className="idea-problem__io">
        <div className="idea-problem__io-cell">
          <dt>Input</dt>
          <dd>
            <pre>{caseValueText(current.input)}</pre>
          </dd>
        </div>
        <div className="idea-problem__io-cell idea-problem__io-cell--out">
          <dt>Output</dt>
          <dd>
            <pre>{caseValueText(current.output)}</pre>
          </dd>
        </div>
      </dl>
      {current.note?.trim() ? (
        <p className="idea-problem__case-note">{current.note.trim()}</p>
      ) : null}
    </div>
  );
}

// ---- the spread row ---------------------------------------------------------

/**
 * Which spread parts a problem can have, and whether this viewer may add each.
 * The page's panels (replay, solution, room, game) are offered everywhere; the
 * rest of a study set only where the board already holds some of it, or on a
 * card that asks for the whole set (a study canvas's problem card).
 */
interface SpreadOffers {
  replay: boolean;
  /** The memory room card's reference (its own painting or its pattern hall), if any. */
  roomId: string | null;
  game: boolean;
}

/** What the catalog offers a problem whoever is looking (the body memoises it per item). */
function spreadOffers(item: Item): SpreadOffers {
  return {
    replay: listProblemAnimations(item).length > 0,
    roomId: problemRoomPreset(item.id, item, item.title)?.referenceId ?? null,
    game: dojoGameIdForProblem(item.id) !== null,
  };
}

function spreadAvailability(
  offers: SpreadOffers,
  allowSolution: boolean,
  hideSolutions: boolean,
  hasDoodles: boolean | null,
  similarEnabled: boolean,
): Record<ProblemSpreadPart, boolean> {
  const solution = allowSolution && !hideSolutions;
  return {
    animation: offers.replay,
    code: offers.replay && solution,
    solution,
    scratch: true,
    similar: similarEnabled,
    doodle: hasDoodles === true,
    room: offers.roomId !== null,
    scene: true,
    game: offers.game,
  };
}

/** Parts only a study set adds (the page's own panels are always offered). */
const STUDY_PARTS: ReadonlySet<ProblemSpreadPart> = new Set<ProblemSpreadPart>([
  'code',
  'scratch',
  'similar',
  'doodle',
  'scene',
]);

/** Where a study part goes beside the problem card, and its link's name. */
function studyPartPlacement(
  part: ProblemSpreadPart,
  item: Item,
  note: IdeaNote,
): { preset: IdeaNotePreset; side: 'right' | 'left' | 'bottom'; label: string } | null {
  const title = problemTitle(note, item.title);
  switch (part) {
    case 'code':
      return {
        preset: {
          kind: 'anim-code',
          title: 'Animation code',
          referenceId: item.id,
          color: 'lavender',
        },
        side: 'right',
        label: 'same step',
      };
    case 'scratch':
      return { preset: scratchCardPreset(item), side: 'bottom', label: 'write it' };
    case 'similar':
      return {
        preset: { kind: 'similar', title: 'Similar problems', referenceId: item.id, color: 'sky' },
        side: 'bottom',
        label: 'like this',
      };
    case 'doodle':
      return {
        preset: { kind: 'doodle', title: 'Doodles', referenceId: item.id, color: 'sun' },
        side: 'right',
        label: 'explain',
      };
    case 'scene':
      return {
        preset: {
          kind: 'scene-link',
          title: `${title} scene`.slice(0, 100),
          color: 'rose',
          meta: { sceneId: item.id },
        },
        side: 'left',
        label: 'scene',
      };
    default:
      return null;
  }
}

/**
 * Add the reference solution as a code card. The card keeps only the problem:
 * each viewer's own gate loads the code (ideaReferenceCode), so it never enters
 * the room's doc.
 */
function addReferenceSolution(note: IdeaNote, item: Item, env: IdeaNodeEnv): string | undefined {
  const title = problemTitle(note, item.title);
  return env.addLinked(
    note.id,
    {
      kind: 'code',
      title: `${title} — reference`.slice(0, 100),
      language: 'java',
      meta: { problem: item.id, reference: true },
    },
    { side: 'bottom', label: 'reference' },
  );
}

/** Presets for the spread parts a problem is missing, by side. */
function spreadPresets(
  item: Item,
  note: IdeaNote,
  present: ReturnType<typeof problemSpread>,
  can: Record<ProblemSpreadPart, boolean>,
): {
  right: IdeaNotePreset[];
  left: IdeaNotePreset[];
  bottom: { preset: IdeaNotePreset; label: string }[];
  solution: boolean;
} {
  const title = problemTitle(note, item.title);
  const right: IdeaNotePreset[] = [];
  const left: IdeaNotePreset[] = [];
  const bottom: { preset: IdeaNotePreset; label: string }[] = [];
  if (!present.animation && can.animation) {
    const preset = animationPreset(item.id, item);
    if (preset) right.push(preset);
  }
  if (!present.room && can.room) {
    const preset = problemRoomPreset(item.id, item, title);
    if (preset) left.push(preset);
  }
  if (!present.game && can.game) {
    bottom.push({
      preset: {
        kind: 'app',
        title: `${title} game`.slice(0, 100),
        referenceId: item.id,
        color: 'amber',
        meta: { entity: 'dojo' },
      },
      label: 'game',
    });
  }
  return { right, left, bottom, solution: !present.solution && can.solution };
}

function layOutSpread(note: IdeaNote, item: Item, env: IdeaNodeEnv, allowSolution: boolean): void {
  const board = env.board();
  const offers = spreadOffers(item);
  const present = problemSpread(board.notes, item.id, offers.roomId);
  const can = spreadAvailability(
    offers,
    allowSolution,
    candidatePolicy(env).hideSolutions,
    null,
    env.similarProblemsEnabled?.() !== false,
  );
  const plan = spreadPresets(item, note, present, can);
  let added = 0;
  for (const preset of plan.right) {
    if (env.addLinked(note.id, preset, { side: 'right', label: 'replay' })) added += 1;
  }
  for (const preset of plan.left) {
    if (env.addLinked(note.id, preset, { side: 'left', label: 'memory room' })) added += 1;
  }
  if (plan.bottom.length) added += env.addLinkedMany(note.id, plan.bottom, 'bottom').length;
  if (plan.solution) {
    added += 1;
    void addReferenceSolution(note, item, env);
  }
  env.select(note.id);
  env.notify(
    added
      ? `Laid out the problem page: ${added} ${added === 1 ? 'card' : 'cards'} added`
      : 'The problem page is already laid out here',
  );
}

function SpreadRow({
  item,
  note,
  board,
  env,
  allowSolution,
  seen,
}: {
  item: Item;
  note: IdeaNote;
  board: IdeaNodeBodyProps['board'];
  env: IdeaNodeEnv;
  allowSolution: boolean;
  /** The card has been on stage up close: only then ask the doodle registry. */
  seen: boolean;
}) {
  // The body re-renders on every board edit: scan the board only when its cards change.
  const offers = useMemo(() => spreadOffers(item), [item]);
  const notes = board.notes;
  const present = useMemo(
    () => problemSpread(notes, item.id, offers.roomId),
    [notes, item.id, offers.roomId],
  );
  // A study canvas's problem card (the page face) offers the whole set; elsewhere
  // the study parts appear once the board holds some of them.
  const studySet = note.meta.view === 'page' || [...STUDY_PARTS].some((part) => !!present[part]);
  const hasDoodles = useProblemHasDoodles(item.id, seen && studySet && !present.doodle);
  const can = spreadAvailability(
    offers,
    allowSolution,
    candidatePolicy(env).hideSolutions,
    hasDoodles,
    env.similarProblemsEnabled?.() !== false,
  );
  const parts = PROBLEM_SPREAD_PARTS.filter(
    (part) => present[part] || (can[part] && board.canEdit && (studySet || !STUDY_PARTS.has(part))),
  );
  if (!parts.length) return null;
  const dense = parts.length > SPREAD_LABELLED_MAX;
  const open = (part: ProblemSpreadPart) => {
    const existing = present[part];
    if (existing) {
      env.select(existing.id);
      env.reveal(existing.id);
      return;
    }
    if (!board.canEdit) return;
    const study = studyPartPlacement(part, item, note);
    if (study) {
      // Animation code sits under the replay it follows, when the board has one.
      const from = part === 'code' && present.animation ? present.animation.id : note.id;
      env.addLinked(from, study.preset, {
        side: part === 'code' && present.animation ? 'bottom' : study.side,
        label: study.label,
      });
      return;
    }
    const plan = spreadPresets(item, note, present, { ...can, [part]: true });
    if (part === 'animation' && plan.right[0]) {
      env.addLinked(note.id, plan.right[0], { side: 'right', label: 'replay' });
    } else if (part === 'room' && plan.left[0]) {
      env.addLinked(note.id, plan.left[0], { side: 'left', label: 'memory room' });
    } else if (part === 'game' && plan.bottom[0]) {
      env.addLinked(note.id, plan.bottom[0].preset, { side: 'bottom', label: 'game' });
    } else if (part === 'solution') {
      void addReferenceSolution(note, item, env);
    }
  };
  return (
    <div
      className="idea-problem__spread"
      role="group"
      aria-label="Problem page panels"
      data-dense={dense || undefined}
    >
      {parts.map((part) => {
        const Icon = SPREAD_ICON[part];
        const on = !!present[part];
        const label = `${on ? 'Show' : 'Add'} the ${PROBLEM_SPREAD_LABEL[part].toLowerCase()} card`;
        return (
          <button
            key={part}
            type="button"
            className="idea-problem__spread-btn"
            data-on={on || undefined}
            aria-pressed={on}
            aria-label={label}
            title={label}
            onClick={(event) => {
              event.stopPropagation();
              open(part);
            }}
          >
            <Icon size={dense ? 12 : 11} aria-hidden />
            {dense ? null : <span>{PROBLEM_SPREAD_LABEL[part]}</span>}
          </button>
        );
      })}
    </div>
  );
}

// ---- the body ---------------------------------------------------------------

/** The faces of a problem that is in the catalog (hooks need the item). */
function ProblemFace({ item, ...props }: IdeaNodeBodyProps & { item: Item }) {
  const { note, board, env, far, onStage = true } = props;
  const access = useAppEntityAccess({ type: 'catalog', itemId: item.id });
  const practice = mergeCatalogItemAccess(usePracticeAccess(), useCatalogItemAccess(item.id));
  const allowSolution = practice.state === 'open';
  useEffect(() => {
    solutionAllowed.set(note.id, allowSolution);
    return () => {
      solutionAllowed.delete(note.id);
    };
  }, [note.id, allowSolution]);
  // Load once the card is first seen up close, then keep it: zooming out or
  // panning away must not drop the brief and refetch it on the way back.
  const visible = !far && onStage;
  const [seen, setSeen] = useState(visible);
  if (visible && !seen) setSeen(true);
  const { brief: loadedBrief } = useProblemBrief(item, NO_INPUTS, access.read && seen);
  // The page's memory scene renames and extends the brief (Recognize it, Invariant,
  // Watch out…) for viewers who may practise; the card shows the same brief.
  const { memory } = useProblemStudioMemory(item, access.read && allowSolution && seen);
  const brief = useMemo(
    () =>
      loadedBrief
        ? enrichProblemBriefWithMemory(loadedBrief, allowSolution ? memory : undefined)
        : loadedBrief,
    [loadedBrief, memory, allowSolution],
  );
  const [view, setView] = useSharedNoteMeta<ProblemView>(
    note,
    board,
    'view',
    'brief',
    isProblemView,
  );
  const blind = note.meta.blind === true || candidatePolicy(env).hideHints;
  const caseCount = brief?.cases.length ?? 0;

  if (!access.read) {
    const Icon = access.reason === 'sign-in' ? LogIn : Sparkles;
    return (
      <div className="idea-problem__face">
        <p className="idea-problem__locked" data-lock={access.reason}>
          <Icon size={11} aria-hidden />
          <span>{lockedLine(access.reason ?? 'plan', 'problem', access.pending)}</span>
        </p>
        <ProblemNotes note={note} board={board} />
      </div>
    );
  }

  let face: ReactNode;
  if (view === 'cases') face = <CasesFace note={note} board={board} brief={brief} />;
  else if (view === 'notes') face = <ProblemNotes note={note} board={board} />;
  else if (view === 'page')
    face = <PageFace item={item} note={note} board={board} brief={brief} blind={blind} />;
  else face = <BriefFace item={item} note={note} brief={brief} blind={blind} />;

  // Zoomed out the card is the face alone: no tabs to aim at, no spread row
  // scanning the board on every edit.
  if (far) return <>{face}</>;

  /** Arrow keys, Home and End move between the faces (roving tab stop). */
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = PROBLEM_VIEWS.indexOf(view);
    const next =
      event.key === 'ArrowRight'
        ? (at + 1) % PROBLEM_VIEWS.length
        : event.key === 'ArrowLeft'
          ? (at - 1 + PROBLEM_VIEWS.length) % PROBLEM_VIEWS.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? PROBLEM_VIEWS.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    event.stopPropagation();
    setView(PROBLEM_VIEWS[next]!);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <>
      <div
        className="idea-problem__tabs"
        role="tablist"
        aria-label="Problem page"
        onKeyDown={onTabKey}
      >
        {PROBLEM_VIEWS.map((entry) => (
          <button
            key={entry}
            type="button"
            role="tab"
            aria-selected={view === entry}
            tabIndex={view === entry ? 0 : -1}
            className="idea-problem__tab"
            onClick={(event) => {
              event.stopPropagation();
              setView(entry);
            }}
          >
            {PROBLEM_VIEW_LABEL[entry]}
            {entry === 'cases' && caseCount ? (
              <small className="idea-problem__tab-count">{caseCount}</small>
            ) : null}
            {entry === 'notes' && note.body.trim() ? (
              <i className="idea-problem__tab-dot" aria-label="has notes" />
            ) : null}
          </button>
        ))}
      </div>
      {face}
      <SpreadRow
        item={item}
        note={note}
        board={board}
        env={env}
        allowSolution={allowSolution}
        seen={seen}
      />
    </>
  );
}

function ProblemBody(props: IdeaNodeBodyProps) {
  const { note, board, editing, far } = props;
  const item = useCatalogItem(note.referenceId);
  if (editing && board.canEdit)
    return (
      <IdeaNotesEditor
        {...props}
        block="idea-problem"
        label="Team notes"
        placeholder="Approach, constraints, complexity, who drives…"
      />
    );
  return (
    <div
      className="idea-problem"
      data-testid={`idea-problem-card-${note.referenceId || note.id}`}
      data-far={far || undefined}
    >
      {item ? (
        <ProblemFace {...props} item={item} />
      ) : (
        <>
          <p className="idea-problem__statement idea-problem__statement--empty">
            {note.referenceId ? 'Not in this catalog.' : 'This card is not tied to a problem.'}
          </p>
          <ProblemNotes note={note} board={board} />
        </>
      )}
    </div>
  );
}

function ProblemBadge({ note }: IdeaNodeBodyProps) {
  const item = useCatalogItem(note.referenceId);
  const level = problemLevel(item?.difficulty);
  // The badge re-renders with the body on every board edit; the evidence lookup need not.
  const { shown, more } = useMemo(() => problemCompanies(item), [item]);
  const solved = solvedLabel(note);
  const solvedAt = isNumber(note.meta.solvedAt) ? new Date(note.meta.solvedAt) : null;
  return (
    <>
      {solved ? (
        <span
          className="idea-node__chip idea-node__chip--good idea-problem__solved"
          title={solvedAt ? `Solved ${solvedAt.toLocaleString()}` : 'Solved'}
        >
          <CircleCheck size={10} aria-hidden /> {solved}
        </span>
      ) : null}
      {level ? (
        <span
          className={`idea-node__chip idea-node__chip--${PROBLEM_LEVEL_TONE[level]}`}
          title={`Difficulty: ${PROBLEM_LEVEL_LABEL[level]}`}
        >
          {PROBLEM_LEVEL_LABEL[level]}
        </span>
      ) : null}
      {shown.length ? (
        <span
          className="idea-problem__companies"
          role="img"
          aria-label={`Community-reported at ${shown.map((company) => company.name).join(', ')}${more ? ` and ${more} more` : ''}`}
          title={`Community-reported at ${shown.map((company) => company.name).join(', ')}${more ? ` +${more}` : ''}`}
        >
          {shown.map((company) => (
            <CompanyAvatar key={company.id} company={company} size="sm" />
          ))}
          {more ? <small>+{more}</small> : null}
        </span>
      ) : null}
    </>
  );
}

/** Mark solved (stamped, so the badge can say when) or reopen; one undo step. */
function setSolved(
  note: IdeaNote,
  board: IdeaNodeBodyProps['board'],
  env: IdeaNodeEnv,
  solved: boolean,
  title: string,
): void {
  board.checkpoint();
  // A reopened problem starts over: back to open, not "working" on a stale attempt.
  board.updateNote(note.id, { status: solved ? 'done' : 'open' });
  board.setNoteMeta(note.id, solved ? { solvedAt: Date.now() } : { solvedAt: null, timedAt: null });
  if (solved) env.notify(`Marked “${title}” solved`);
}

/** Cards with an "Add similar problems" run still waiting on the index. */
const similarInFlight = new Set<string>();

/** Up to three neighbours not already on the board, linked to the right. */
async function addSimilarProblems(note: IdeaNote, env: IdeaNodeEnv): Promise<void> {
  // A double click must not add the same neighbours twice.
  if (similarInFlight.has(note.id)) return;
  similarInFlight.add(note.id);
  try {
    await ensureSimilarProblemsIndex();
    const catalog = getLiveCatalog();
    const source = catalog.getItem(note.referenceId);
    const taken = problemsOnBoard(env.board().notes);
    taken.add(note.referenceId);
    const picks = similarProblemsFor({ id: note.referenceId, pluginId: source?.pluginId }, 12)
      .filter((problem) => !taken.has(problem.itemId))
      .map((problem) => ({
        id: problem.itemId,
        title: problem.title,
        label: problem.relationLabel.toLowerCase(),
      }));
    if (picks.length < MAX_SIMILAR && source) {
      const exclude = new Set([...taken, ...picks.map((pick) => pick.id)]);
      for (const item of sharedTagNeighbours(
        source,
        catalog.items,
        exclude,
        MAX_SIMILAR - picks.length,
      )) {
        picks.push({ id: item.id, title: item.title, label: 'similar' });
      }
    }
    const chosen = picks.slice(0, MAX_SIMILAR);
    if (!chosen.length) {
      env.notify('No new similar problems to add');
      return;
    }
    const added = env.addLinkedMany(
      note.id,
      chosen.map((pick) => ({
        preset: {
          kind: 'problem',
          title: pick.title.slice(0, 100),
          referenceId: pick.id,
          color: 'sky',
        },
        label: pick.label,
      })),
      'right',
    ).length;
    env.notify(
      added
        ? `Added ${added} similar ${added === 1 ? 'problem' : 'problems'}`
        : 'Could not add similar problems',
    );
  } finally {
    similarInFlight.delete(note.id);
  }
}

function problemActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
  const { note, board, env, setEditing } = props;
  const canEdit = board.canEdit;
  const ref = note.referenceId;
  const item = ref ? getLiveCatalog().getItem(ref) : undefined;
  const title = problemTitle(note, item?.title);
  const minutes = problemAttemptMinutes(note, problemLevel(item?.difficulty));
  const solved = note.status === 'done';
  // The host's "hide hints" setting keeps a candidate's card blind.
  const hintsForced = candidatePolicy(env).hideHints;
  const blind = note.meta.blind === true || hintsForced;
  const studio = problemStudioUrl(note);
  const roomPreset: IdeaNotePreset | null = ref ? problemRoomPreset(ref, item, title) : null;
  const present = ref ? problemSpread(board.notes, ref, roomPreset?.referenceId ?? null) : {};
  const hasReplay = item ? listProblemAnimations(item).length > 0 : false;
  const hasGame = ref ? dojoGameIdForProblem(ref) !== null : false;
  const allowSolution =
    (solutionAllowed.get(note.id) ?? false) && !candidatePolicy(env).hideSolutions;
  const view = isProblemView(note.meta.view) ? note.meta.view : 'brief';

  const reveal = (id: string) => {
    env.select(id);
    env.reveal(id);
  };

  const actions: IdeaNodeAction[] = [
    {
      id: 'notes',
      label: note.body.trim() ? 'Edit team notes' : 'Add team notes',
      icon: NotebookPen,
      group: 'edit',
      primary: true,
      shortcut: 'Enter',
      disabled: !canEdit,
      run: () => setEditing(true),
    },
    {
      id: 'view',
      label: `Show ${view === 'brief' ? 'the test cases' : view === 'cases' ? 'the team notes' : view === 'notes' ? 'the whole page' : 'the brief'}`,
      icon: LayoutTemplate,
      group: 'edit',
      disabled: !canEdit,
      run: () => {
        const next: ProblemView =
          view === 'brief'
            ? 'cases'
            : view === 'cases'
              ? 'notes'
              : view === 'notes'
                ? 'page'
                : 'brief';
        board.setNoteMeta(note.id, { view: next }, { untracked: true });
      },
    },
    {
      id: 'solved',
      label: solved ? 'Reopen problem' : 'Mark solved',
      icon: CircleCheck,
      group: 'edit',
      active: solved,
      disabled: !canEdit,
      run: () => setSolved(note, board, env, !solved, title),
    },
    {
      id: 'blind',
      label: blind ? 'Show pattern hints' : 'Hide pattern hints',
      icon: blind ? Eye : EyeOff,
      group: 'edit',
      active: blind,
      disabled: !canEdit || !ref || hintsForced,
      run: () => {
        board.checkpoint();
        board.setNoteMeta(note.id, { blind: blind ? null : true });
      },
    },
    {
      id: 'spread',
      label: 'Lay out like the problem page',
      icon: LayoutTemplate,
      group: 'create',
      primary: true,
      disabled: !canEdit || !item,
      run: () => {
        if (item) layOutSpread(note, item, env, allowSolution);
      },
    },
    {
      id: 'animation',
      label: present.animation
        ? 'Show the animation card'
        : hasReplay
          ? 'Add the animation card'
          : 'No replay for this problem',
      icon: Film,
      group: 'create',
      disabled: !hasReplay || (!present.animation && !canEdit),
      run: () => {
        if (present.animation) reveal(present.animation.id);
        else if (item) {
          const preset = animationPreset(item.id, item);
          if (preset) env.addLinked(note.id, preset, { side: 'right', label: 'replay' });
        }
      },
    },
    {
      id: 'reference',
      label: present.solution ? 'Show the reference solution' : 'Add the reference solution',
      icon: Code2,
      group: 'create',
      disabled: !item || (!present.solution && (!canEdit || !allowSolution)),
      run: () => {
        if (present.solution) reveal(present.solution.id);
        else if (item) void addReferenceSolution(note, item, env);
      },
    },
    {
      id: 'game',
      label: present.game
        ? 'Show the game card'
        : hasGame
          ? 'Add the game card'
          : 'No hands-on game yet',
      icon: Joystick,
      group: 'create',
      disabled: !hasGame || (!present.game && !canEdit),
      run: () => {
        if (present.game) reveal(present.game.id);
        else if (ref) {
          env.addLinked(
            note.id,
            {
              kind: 'app',
              title: `${title} game`.slice(0, 100),
              referenceId: ref,
              color: 'amber',
              meta: { entity: 'dojo' },
            },
            { side: 'bottom', label: 'game' },
          );
        }
      },
    },
    {
      id: 'solution',
      label: 'Start a solution card',
      icon: Code2,
      group: 'create',
      disabled: !canEdit,
      run: () => {
        // javac reads `\u` escapes even in comments: keep a title's backslashes literal.
        const comment = (text: string) => `// ${text.replace(/\\/g, '\\\\')}`;
        const starter = [
          comment(title),
          item?.summary ? comment(item.summary) : '',
          '',
          'public class Solution {',
          '    static Object solve(Object input) {',
          '        // Walk through the approach together',
          '        return input;',
          '    }',
          '',
          '    public static void main(String[] args) {',
          '        System.out.println(solve(null));',
          '    }',
          '}',
          '',
        ]
          .filter(Boolean)
          .join('\n');

        env.addLinked(
          note.id,
          {
            kind: 'code',
            title: `${title} — solution`.slice(0, 100),
            language: 'java',
            ...(note.referenceId ? { meta: { problem: note.referenceId } } : {}),
            body: starter,
          },
          { side: 'right', label: 'solution' },
        );
      },
    },
    {
      id: 'approaches',
      label: 'Sketch approaches',
      icon: Split,
      group: 'create',
      disabled: !canEdit,
      run: () =>
        env.addLinkedMany(
          note.id,
          [
            {
              preset: {
                kind: 'idea',
                title: 'Brute force',
                body: 'Simplest correct idea. Time and space?',
                color: 'rose',
              },
              label: 'brute force',
            },
            {
              preset: {
                kind: 'idea',
                title: 'Optimal',
                body: 'What does the brute force repeat? Time and space?',
                color: 'mint',
              },
              label: 'optimal',
            },
          ],
          'bottom',
        ),
    },
    {
      id: 'edge-cases',
      label: 'Add edge-case card',
      icon: HelpCircle,
      group: 'create',
      disabled: !canEdit,
      run: () =>
        env.addLinked(
          note.id,
          {
            kind: 'question',
            title: 'Edge cases',
            body: 'Empty input, one element, duplicates, negatives, overflow?',
            color: 'sky',
          },
          { side: 'bottom', label: 'edge cases' },
        ),
    },
    ...(env.similarProblemsEnabled?.() !== false
      ? [
          {
            id: 'similar',
            label: 'Add similar problems',
            icon: Network,
            group: 'create' as const,
            disabled: !canEdit || !ref,
            run: () => void addSimilarProblems(note, env),
          },
        ]
      : []),
    {
      id: 'memory-room',
      label: present.room
        ? 'Show its memory room'
        : roomPreset
          ? 'Add memory room card'
          : 'No memory room yet',
      icon: DoorOpen,
      group: 'create',
      disabled: !roomPreset || (!present.room && !canEdit),
      run: () => {
        if (present.room) reveal(present.room.id);
        else if (roomPreset) {
          env.addLinked(note.id, roomPreset, { side: 'left', label: 'memory room' });
        }
      },
    },
    {
      id: 'timed',
      label: `Timed attempt · ${minutes} min`,
      icon: Timer,
      group: 'session',
      primary: true,
      run: () => {
        env.sendToToolkit(
          { intents: [{ type: 'timebox', name: `Solve: ${title}`, minutes, start: true }] },
          `Timer running: ${minutes} min on “${title}”`,
        );
        if (!canEdit) return;
        // Only the start: the length stays the room's choice (or the difficulty's default).
        board.setNoteMeta(note.id, { timedAt: Date.now() });
        if (note.status === 'open') board.updateNote(note.id, { status: 'working' });
      },
    },
    {
      id: 'confidence',
      label: 'Confidence poll',
      icon: Gauge,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          {
            intents: [
              {
                type: 'poll',
                kind: 'confidence',
                question: `How confident are you solving ${title}?`,
              },
            ],
            open: 'polls',
          },
          'Confidence poll started',
        ),
    },
    {
      id: 'agenda',
      label: 'Add to agenda',
      icon: ClipboardList,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          { intents: [{ type: 'note', list: 'agenda', text: `Solve: ${title}` }] },
          'Added to the session agenda',
        ),
    },
  ];

  if (studio) {
    actions.push(
      {
        id: 'studio',
        label: 'Solve in Studio',
        icon: SquareArrowOutUpRight,
        group: 'app',
        run: () => openInNewTab(studio),
      },
      {
        id: 'copy-studio-link',
        label: 'Copy Studio link',
        icon: Link2,
        group: 'share',
        run: () => {
          void copyTextToClipboard(studio).then((ok) =>
            env.notify(ok ? 'Studio link copied' : 'Could not reach the clipboard'),
          );
        },
      },
    );
  }
  return actions;
}

// ---- settings ---------------------------------------------------------------

/** The example the Cases face opens on; needs the brief, so it waits for a catalog item. */
function ProblemCaseSetting({ item, note, board }: IdeaNodeBodyProps & { item: Item }) {
  const access = useAppEntityAccess({ type: 'catalog', itemId: item.id });
  const { brief } = useProblemBrief(item, NO_INPUTS, access.read);
  const [wanted, setCase] = useSharedNoteMeta(note, board, 'case', 0, isNumber);
  const cases = brief?.cases ?? [];
  const index = Math.max(0, Math.min(cases.length - 1, Math.round(wanted)));
  return (
    <SettingsRow
      label="Example case"
      hint={
        !access.read
          ? 'Locked for this viewer'
          : brief === undefined
            ? 'Loading the cases…'
            : cases.length
              ? 'The test case the Cases face shows'
              : 'No test cases on this problem yet'
      }
    >
      {cases.length ? (
        <SettingsSelect
          label="Example case"
          value={String(index)}
          options={cases.map((entry, at) => ({
            value: String(at),
            label: entry.label || `Example ${at + 1}`,
          }))}
          disabled={!board.canEdit || cases.length < 2}
          onChange={(next) => setCase(Number(next))}
        />
      ) : null}
    </SettingsRow>
  );
}

function ProblemSettings(props: IdeaNodeBodyProps) {
  const { note, board, env } = props;
  const item = useCatalogItem(note.referenceId);
  const canEdit = board.canEdit;
  const hintsForced = candidatePolicy(env).hideHints;
  const level = problemLevel(item?.difficulty);
  const [view, setView] = useSharedNoteMeta<ProblemView>(
    note,
    board,
    'view',
    'brief',
    isProblemView,
  );
  const solved = solvedLabel(note);
  const setMeta = (patch: Record<string, number | boolean | null>) => {
    board.checkpoint();
    board.setNoteMeta(note.id, patch);
  };
  return (
    <>
      <SettingsRow label="Face" hint="What the card shows the room">
        <SettingsSegmented
          label="Face"
          value={view}
          options={PROBLEM_VIEWS.map((entry) => ({
            value: entry,
            label: PROBLEM_VIEW_LABEL[entry],
          }))}
          disabled={!canEdit}
          onChange={setView}
        />
      </SettingsRow>
      <SettingsRow
        label="Blind mode"
        hint={
          hintsForced
            ? 'The host hides pattern hints in this room'
            : 'Hide the tags and the brief points that give the approach away'
        }
      >
        <SettingsSwitch
          label="Blind mode"
          checked={note.meta.blind === true || hintsForced}
          disabled={!canEdit || !note.referenceId || hintsForced}
          onChange={(on) => setMeta({ blind: on ? true : null })}
        />
      </SettingsRow>
      <SettingsRow
        label="Timed attempt"
        hint={`Minutes on the stage timer (${timedAttemptMinutes(level)} for ${level ? PROBLEM_LEVEL_LABEL[level].toLowerCase() : 'this problem'})`}
      >
        <SettingsNumber
          label="Timed attempt minutes"
          value={problemAttemptMinutes(note, level)}
          min={ATTEMPT_MINUTES_MIN}
          max={ATTEMPT_MINUTES_MAX}
          disabled={!canEdit}
          onCommit={(next) => setMeta({ timedMinutes: next })}
        />
      </SettingsRow>
      {item ? <ProblemCaseSetting {...props} item={item} /> : null}
      <SettingsRow label="Solved" hint={solved ?? 'Mark it once the room has a working answer'}>
        <SettingsSwitch
          label="Solved"
          checked={note.status === 'done'}
          disabled={!canEdit}
          onChange={(on) => setSolved(note, board, env, on, problemTitle(note, item?.title))}
        />
      </SettingsRow>
    </>
  );
}

export const PROBLEM_NODE: IdeaNodeKindModule = {
  kind: 'problem',
  label: 'Problem',
  icon: BookOpenText,
  size: { width: 360, height: 300 },
  minSize: { width: 240, height: 150 },
  Body: ProblemBody,
  Badge: ProblemBadge,
  Settings: ProblemSettings,
  actions: problemActions,
  edit: 'inline',
  href: problemStudioUrl,
  summary: (note) => {
    const item = note.referenceId ? getLiveCatalog().getItem(note.referenceId) : undefined;
    const level = problemLevel(item?.difficulty);
    return [
      level ? PROBLEM_LEVEL_LABEL[level] : '',
      problemBlurb(item),
      note.body.trim() ? `Notes: ${note.body.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  },
  skin: () => 'notebook',
};
