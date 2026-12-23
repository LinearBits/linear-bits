import {
  CircleCheckIcon,
  ClipboardListIcon,
  Code2Icon,
  DoorOpenIcon,
  EyeIcon,
  EyeOffIcon,
  FilmIcon,
  GaugeIcon,
  HelpCircleIcon,
  JoystickIcon,
  LayoutTemplateIcon,
  Link2Icon,
  NetworkIcon,
  NotebookPenIcon,
  SplitIcon,
  SquareArrowOutUpRightIcon,
  TimerIcon,
} from 'lucide-react';
import { getLiveCatalog } from '@/content/catalogStore';
import { ensureSimilarProblemsIndex, similarProblemsFor } from '@/content/similarProblems';
import { listProblemAnimations } from '@/content/problemAnimations';
import { copyTextToClipboard } from '../interviewControls';
import { dojoGameIdForProblem } from './appEntities/dojoAdapter';
import { animationPreset } from './ideaAnimationNode';
import { candidatePolicy } from './ideaBoardViewer';
import type { IdeaNote, IdeaNotePreset } from './ideaBoardDocument';
import {
  isProblemView,
  problemAttemptMinutes,
  problemLevel,
  problemSpread,
  problemsOnBoard,
  sharedTagNeighbours,
  type ProblemView,
} from './ideaProblemNode';
import { problemRoomPreset } from './ideaRoomNode';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import {
  addReferenceSolution,
  layOutSpread,
  problemStudioUrl,
  problemTitle,
  solutionAllowedOf,
} from './ideaProblemSpread';

const MAX_SIMILAR = 3;

function openInNewTab(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}

/** Mark solved (stamped, so the badge can say when) or reopen; one undo step. */
export function setSolved(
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
const SIMILAR_IN_FLIGHT_TOKEN = createRuntimeToken<Set<string>>('career/problem-similar-in-flight');
const similarInFlightOf = (runtime: AppRuntime | undefined) =>
  runtime?.get(SIMILAR_IN_FLIGHT_TOKEN, () => new Set());

/** Up to three neighbours not already on the board, linked to the right. */
async function addSimilarProblems(note: IdeaNote, env: IdeaNodeEnv): Promise<void> {
  const similarInFlight = similarInFlightOf(env.runtime);
  // A double click must not add the same neighbours twice.
  if (similarInFlight?.has(note.id)) return;
  similarInFlight?.add(note.id);
  try {
    await ensureSimilarProblemsIndex(env.runtime);
    const catalog = getLiveCatalog();
    const source = catalog.getItem(note.referenceId);
    const taken = problemsOnBoard(env.board().notes);
    taken.add(note.referenceId);
    const picks = similarProblemsFor(
      { id: note.referenceId, pluginId: source?.pluginId },
      12,
      env.runtime,
    )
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
    similarInFlight?.delete(note.id);
  }
}

export function problemActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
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
    (solutionAllowedOf(env.runtime)?.get(note.id) ?? false) && !candidatePolicy(env).hideSolutions;
  const view = isProblemView(note.meta.view) ? note.meta.view : 'brief';

  const reveal = (id: string) => {
    env.select(id);
    env.reveal(id);
  };

  const actions: IdeaNodeAction[] = [
    {
      id: 'notes',
      label: note.body.trim() ? 'Edit team notes' : 'Add team notes',
      icon: NotebookPenIcon,
      group: 'edit',
      primary: true,
      shortcut: 'Enter',
      disabled: !canEdit,
      run: () => setEditing(true),
    },
    {
      id: 'view',
      label: `Show ${view === 'brief' ? 'the test cases' : view === 'cases' ? 'the team notes' : view === 'notes' ? 'the whole page' : 'the brief'}`,
      icon: LayoutTemplateIcon,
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
      icon: CircleCheckIcon,
      group: 'edit',
      active: solved,
      disabled: !canEdit,
      run: () => setSolved(note, board, env, !solved, title),
    },
    {
      id: 'blind',
      label: blind ? 'Show pattern hints' : 'Hide pattern hints',
      icon: blind ? EyeIcon : EyeOffIcon,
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
      icon: LayoutTemplateIcon,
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
      icon: FilmIcon,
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
      icon: Code2Icon,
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
      icon: JoystickIcon,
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
      icon: Code2Icon,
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
      icon: SplitIcon,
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
      icon: HelpCircleIcon,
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
            icon: NetworkIcon,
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
      icon: DoorOpenIcon,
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
      icon: TimerIcon,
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
      icon: GaugeIcon,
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
      icon: ClipboardListIcon,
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
        icon: SquareArrowOutUpRightIcon,
        group: 'app',
        run: () => openInNewTab(studio),
      },
      {
        id: 'copy-studio-link',
        label: 'Copy Studio link',
        icon: Link2Icon,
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
