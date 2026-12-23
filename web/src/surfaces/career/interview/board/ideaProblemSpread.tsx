import { useMemo } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  BookImageIcon,
  Code2Icon,
  DoorOpenIcon,
  FilmIcon,
  JoystickIcon,
  NotebookPenIcon,
  PencilLineIcon,
  ShapesIcon,
  SquareCodeIcon,
  type LucideIcon,
} from 'lucide-react';
import type { Item } from '@/content/types';
import { listProblemAnimations } from '@/content/problemAnimations';
import { dojoGameIdForProblem } from './appEntities/dojoAdapter';
import { animationPreset } from './ideaAnimationNode';
import { problemStudioUrl as studioUrl } from './ideaBoardLinks';
import { candidatePolicy } from './ideaBoardViewer';
import type { IdeaNote, IdeaNotePreset } from './ideaBoardDocument';
import {
  PROBLEM_SPREAD_LABEL,
  PROBLEM_SPREAD_PARTS,
  problemSpread,
  type ProblemSpreadPart,
} from './ideaProblemNode';
import { problemRoomPreset } from './ideaRoomNode';
import { useProblemHasDoodles } from './ideaDoodleRegistry';
import { scratchCardPreset } from './problemScratchCode';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';

const SPREAD_ICON: Readonly<Record<ProblemSpreadPart, LucideIcon>> = {
  animation: FilmIcon,
  code: SquareCodeIcon,
  solution: Code2Icon,
  scratch: NotebookPenIcon,
  similar: ShapesIcon,
  doodle: PencilLineIcon,
  room: DoorOpenIcon,
  scene: BookImageIcon,
  game: JoystickIcon,
};
/** More parts than this and the row shows icons only (names stay in tooltips and labels). */
const SPREAD_LABELLED_MAX = 4;

/**
 * Whether this viewer may open the reference solution, per card. The body
 * learns it from the access hooks; the menu's action (built without hooks)
 * reads it here.
 */
const SOLUTION_ALLOWED_TOKEN = createRuntimeToken<Map<string, boolean>>(
  'career/problem-solution-allowed',
);
export const solutionAllowedOf = (runtime: AppRuntime | undefined) =>
  runtime?.get(SOLUTION_ALLOWED_TOKEN, () => new Map());

/** The Studio workspace for a problem; null for a card not tied to the catalog. */
export function problemStudioUrl(note: Pick<IdeaNote, 'referenceId'>): string | null {
  return note.referenceId ? studioUrl(note.referenceId) : null;
}

export function problemTitle(note: IdeaNote, fallback?: string): string {
  return note.title || fallback || 'Untitled problem';
}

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
export function addReferenceSolution(
  note: IdeaNote,
  item: Item,
  env: IdeaNodeEnv,
): string | undefined {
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

export function layOutSpread(
  note: IdeaNote,
  item: Item,
  env: IdeaNodeEnv,
  allowSolution: boolean,
): void {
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

export function SpreadRow({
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
            tabIndex={0}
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
