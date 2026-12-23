/**
 * Dojo drill card — micro-drills, blitz questions and invariant checks right
 * on the collaboration board.
 *
 * The drill, the answer, the score and the streak are game state the room
 * shares outside undo. The countdown is each viewer's own and only runs while
 * the card is picked, on stage and close enough to read (a drill nobody is
 * working never times itself out); at zero it shows this viewer the answer,
 * and the room's drill stays open for anyone whose clock still runs. Its
 * length is the card's one setting.
 */
import { memo, useEffect, useState } from 'react';
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  ClockIcon,
  FlameIcon,
  HelpCircleIcon,
  MinusCircleIcon,
  RotateCcwIcon,
  SwordsIcon,
  XCircleIcon,
} from 'lucide-react';
import { AlgoButton, AlgoFar, commitMeta, setRoomMeta } from './ideaAlgorithmKit';
import type { IdeaNote, IdeaNoteMetaPatch } from './ideaBoardDocument';
import { VIEW_ONLY_HINT } from './ideaCardBodyKit';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { SettingsNumber, SettingsRow } from './IdeaSettingsControls';

interface DrillQuestion {
  id: string;
  topic: string;
  prompt: string;
  codeSnippet?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const DRILLS: DrillQuestion[] = [
  {
    id: 'd1',
    topic: 'Two Pointers & Invariants',
    prompt: 'In Two Sum II (sorted array), what happens when arr[left] + arr[right] > target?',
    options: [
      'left++ because we need larger numbers',
      'right-- because right cannot pair with any valid left',
      'both left++ and right--',
      'Reset left to 0 and decrement right',
    ],
    correctIndex: 1,
    explanation:
      'Since the array is sorted, arr[right] is the largest element in the range. If pairing it with the smallest element arr[left] already exceeds target, arr[right] cannot pair with any other remaining element, so we safely decrement right.',
  },
  {
    id: 'd2',
    topic: 'Monotonic Stack Invariant',
    prompt:
      'To find the Next Greater Element for each array item in O(N), what monotonic order should the stack maintain from bottom to top?',
    options: [
      'Monotonically Decreasing',
      'Monotonically Increasing',
      'Bitonic (peak in middle)',
      'Any order, as long as size is tracked',
    ],
    correctIndex: 0,
    explanation:
      'A monotonically decreasing stack preserves candidate elements waiting for a strictly larger incoming value to resolve them.',
  },
  {
    id: 'd3',
    topic: 'Binary Search Midpoint Overflow',
    prompt: 'Why is `mid = low + (high - low) / 2` preferred over `mid = (low + high) / 2`?',
    options: [
      'It executes faster in modern branch predictors',
      'It avoids 32-bit signed integer overflow when low + high > 2³¹ - 1',
      'It handles floating point numbers correctly',
      'It rounds down instead of rounding up',
    ],
    correctIndex: 1,
    explanation:
      'In fixed-width 32-bit integer arithmetic (Java, C++, Rust), adding two large positive indices near 2^31 overflows to negative numbers. `low + (high - low) / 2` stays within bounds.',
  },
  {
    id: 'd4',
    topic: 'Graph Cycles',
    prompt:
      'Which algorithm detects cycles in a directed graph while producing a topological ordering in O(V + E)?',
    options: [
      "Kruskal's Algorithm",
      "Kahn's BFS In-Degree Algorithm",
      "Dijkstra's Algorithm",
      'Floyd-Warshall Algorithm',
    ],
    correctIndex: 1,
    explanation:
      "Kahn's algorithm tracks in-degrees. If the count of processed vertices is strictly less than V at completion, the directed graph contains at least one cycle.",
  },
];

const DEFAULT_SECONDS = 45;
const MAX_SECONDS = 300;

function readDrill(note: Pick<IdeaNote, 'meta'>) {
  const meta = note.meta;
  // A peer's 2.5 would read "Drill 3.5/4" and fall back to drill 1: whole drills only.
  const index =
    typeof meta.drillIdx === 'number' && Number.isFinite(meta.drillIdx) && meta.drillIdx >= 0
      ? Math.floor(meta.drillIdx)
      : 0;
  const seconds =
    typeof meta.drillSeconds === 'number' && Number.isFinite(meta.drillSeconds)
      ? Math.min(MAX_SECONDS, Math.max(0, Math.round(meta.drillSeconds)))
      : DEFAULT_SECONDS;
  return {
    index: index % DRILLS.length,
    drill: DRILLS[index % DRILLS.length] ?? DRILLS[0]!,
    selected: typeof meta.drillSelectedOpt === 'number' ? meta.drillSelectedOpt : null,
    revealed: meta.drillRevealed === true,
    score: typeof meta.drillScore === 'number' ? meta.drillScore : 0,
    streak: typeof meta.drillStreak === 'number' ? meta.drillStreak : 0,
    /** 0: no countdown. */
    seconds,
  };
}

type Board = IdeaNodeBodyProps['board'];

const nextDrill = (board: Board, note: IdeaNote, timedOut = false): void => {
  const drill = readDrill(note);
  setRoomMeta(board, note.id, {
    drillIdx: (drill.index + 1) % DRILLS.length,
    drillSelectedOpt: null,
    drillRevealed: false,
    // A drill revealed or run out with nothing picked ends the streak here
    // (the timeout itself writes nothing, so it cannot cross an answer).
    ...((drill.revealed || timedOut) && drill.selected === null ? { drillStreak: 0 } : {}),
  });
};

/** Show the answer without one picked (the Reveal button): the streak ends. */
const revealDrill = (board: Board, note: IdeaNote): void =>
  setRoomMeta(board, note.id, { drillRevealed: true, drillSelectedOpt: null, drillStreak: 0 });

const RESET: IdeaNoteMetaPatch = {
  drillIdx: 0,
  drillSelectedOpt: null,
  drillRevealed: false,
  drillScore: 0,
  drillStreak: 0,
};

const IdeaDojoMiniCardBody = memo(function IdeaDojoMiniCardBody({
  note,
  board,
  far,
  onStage,
  selected: picked,
}: IdeaNodeBodyProps) {
  const { index, drill, selected, revealed, score, streak, seconds } = readDrill(note);
  // The clock belongs to one question: a new drill, a new length, or the same
  // drill asked again starts a full countdown in the same render, so the zero
  // a timed-out drill left behind never reveals the next one.
  const drillKey = `${index}:${seconds}`;
  const [clock, setClock] = useState({ key: drillKey, revealed, left: seconds });
  let remaining = clock.left;
  if (clock.key !== drillKey || (clock.revealed && !revealed)) {
    remaining = seconds;
    setClock({ key: drillKey, revealed, left: seconds });
  } else if (clock.revealed !== revealed) {
    setClock({ ...clock, revealed });
  }
  const canEdit = board.canEdit;
  const viewOnly = canEdit ? undefined : VIEW_ONLY_HINT;
  const timed = seconds > 0;
  const running = timed && !revealed && remaining > 0 && picked && onStage !== false && !far;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(
      () => setClock((current) => ({ ...current, left: Math.max(0, current.left - 1) })),
      1000,
    );
    return () => clearInterval(timer);
  }, [running]);

  // Only this viewer's clock ran out: a peer who picked the card later is
  // still answering, so the reveal stays local.
  const timedOut = timed && !revealed && remaining === 0;
  const shown = revealed || timedOut;

  if (far) {
    return (
      <AlgoFar
        icon={SwordsIcon}
        title={`Drill ${index + 1}/${DRILLS.length}`}
        detail={`${score} pts${streak > 1 ? ` · ${streak} streak` : ''}`}
      />
    );
  }

  const answer = (option: number) => {
    if (shown || !canEdit) return;
    const correct = option === drill.correctIndex;
    setRoomMeta(board, note.id, {
      drillSelectedOpt: option,
      drillRevealed: true,
      drillScore: correct ? score + 100 + (timed ? remaining : 0) : score,
      drillStreak: correct ? streak + 1 : 0,
    });
  };

  const verdict = !shown
    ? null
    : selected === null
      ? 'skipped'
      : selected === drill.correctIndex
        ? 'correct'
        : 'wrong';

  return (
    <div className="idea-algo idea-dojo">
      <div className="idea-algo__bar">
        <span className="idea-algo__label">
          Drill <b className="idea-algo__mono">{index + 1}</b>/{DRILLS.length}
        </span>
        <span className="idea-algo__row">
          {streak > 1 ? (
            <span className="idea-algo__chip" data-tone="warn">
              <FlameIcon size={11} aria-hidden /> {streak} streak
            </span>
          ) : null}
          {timed ? (
            <span
              className="idea-algo__chip idea-algo__mono"
              role="timer"
              aria-label={`${remaining} seconds left${running || shown ? '' : ', paused'}`}
              title={running || shown ? undefined : 'Pick the card to run the clock'}
              data-tone={remaining <= 10 && !shown ? 'bad' : undefined}
            >
              <ClockIcon size={11} aria-hidden /> {remaining}s
            </span>
          ) : null}
          <span className="idea-algo__chip idea-algo__mono" data-tone="good">
            {score} pts
          </span>
        </span>
      </div>

      <section className="idea-algo__panel" aria-label="Question">
        <span className="idea-algo__kicker">{drill.topic}</span>
        <p className="idea-dojo__prompt">{drill.prompt}</p>
      </section>

      <ol className="idea-algo__list idea-algo__scroll idea-dojo__options" aria-label="Answers">
        {drill.options.map((option, optionIndex) => {
          const state = !shown
            ? undefined
            : optionIndex === drill.correctIndex
              ? 'correct'
              : optionIndex === selected
                ? 'wrong'
                : 'dim';
          const letter = String.fromCharCode(65 + optionIndex);
          return (
            <li key={option}>
              <button
                tabIndex={shown || !canEdit ? -1 : 0}
                type="button"
                className="idea-dojo__option"
                data-state={state}
                aria-pressed={selected === optionIndex}
                disabled={shown || !canEdit}
                title={viewOnly}
                onClick={() => answer(optionIndex)}
              >
                <span className="idea-dojo__letter" aria-hidden>
                  {letter}
                </span>
                <span>{option}</span>
                {state === 'correct' ? (
                  <CheckCircle2Icon size={13} aria-label="Correct answer" />
                ) : null}
                {state === 'wrong' ? <XCircleIcon size={13} aria-label="Your answer" /> : null}
              </button>
            </li>
          );
        })}
      </ol>

      {verdict ? (
        <section
          className="idea-algo__panel idea-dojo__result"
          data-tone={verdict}
          aria-live="polite"
        >
          <div className="idea-algo__kicker">
            <span>
              {verdict === 'correct' ? (
                <>
                  <CheckCircle2Icon size={11} aria-hidden /> Correct
                </>
              ) : verdict === 'wrong' ? (
                <>
                  <XCircleIcon size={11} aria-hidden /> Incorrect
                </>
              ) : (
                <>
                  <MinusCircleIcon size={11} aria-hidden />{' '}
                  {timed && remaining === 0 ? "Time's up" : 'Revealed'} — no answer picked
                </>
              )}
            </span>
            <AlgoButton
              icon={ArrowRightIcon}
              tone="accent"
              disabled={!canEdit}
              title={viewOnly}
              onClick={() => nextDrill(board, note, timedOut)}
            >
              Next drill
            </AlgoButton>
          </div>
          <p className="idea-algo__muted">{drill.explanation}</p>
        </section>
      ) : (
        <div className="idea-algo__bar idea-algo__bar--foot">
          <AlgoButton
            icon={HelpCircleIcon}
            disabled={!canEdit}
            title={viewOnly}
            onClick={() => revealDrill(board, note)}
          >
            Reveal answer
          </AlgoButton>
        </div>
      )}
    </div>
  );
});

function IdeaDojoMiniSettings({ note, board }: IdeaNodeBodyProps) {
  const { seconds } = readDrill(note);
  const disabled = !board.canEdit;
  return (
    <>
      <SettingsRow label="Timer" hint={`Seconds per drill, up to ${MAX_SECONDS}; 0 turns it off`}>
        <SettingsNumber
          label="Seconds per drill"
          value={seconds}
          min={0}
          max={MAX_SECONDS}
          step={5}
          disabled={disabled}
          onCommit={(drillSeconds) => commitMeta(board, note.id, { drillSeconds })}
        />
      </SettingsRow>
      <SettingsRow label="Score" hint="Back to drill 1 with a zero score">
        <button
          tabIndex={disabled ? -1 : 0}
          type="button"
          className="idea-settings__btn"
          disabled={disabled}
          onClick={() => setRoomMeta(board, note.id, RESET)}
        >
          Reset
        </button>
      </SettingsRow>
    </>
  );
}

export const DOJO_MINI_NODE: IdeaNodeKindModule = {
  kind: 'dojo-mini',
  label: 'Dojo drill',
  icon: SwordsIcon,
  size: { width: 440, height: 360 },
  minSize: { width: 340, height: 280 },
  Body: IdeaDojoMiniCardBody,
  Settings: IdeaDojoMiniSettings,
  edit: 'none',
  summary: (note) => {
    const { index, drill, score } = readDrill(note);
    return `Dojo drill ${index + 1}/${DRILLS.length} (${drill.topic}), ${score} pts`;
  },
  actions: ({ note, board, env }): IdeaNodeAction[] => {
    const { revealed } = readDrill(note);
    const canEdit = board.canEdit;
    return [
      {
        id: 'dojo-next',
        label: 'Next drill',
        icon: ArrowRightIcon,
        group: 'edit',
        primary: true,
        disabled: !canEdit,
        run: () => {
          nextDrill(board, note);
          env.notify('Loaded the next drill');
        },
      },
      {
        id: 'dojo-reveal',
        label: revealed ? 'Answer revealed' : 'Reveal answer',
        icon: HelpCircleIcon,
        group: 'edit',
        disabled: revealed || !canEdit,
        run: () => revealDrill(board, note),
      },
      {
        id: 'dojo-reset',
        label: 'Reset drills & score',
        icon: RotateCcwIcon,
        group: 'edit',
        disabled: !canEdit,
        run: () => {
          setRoomMeta(board, note.id, RESET);
          env.notify('Reset the drills');
        },
      },
    ];
  },
};
