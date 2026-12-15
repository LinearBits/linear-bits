import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
import {
  createDojoGameContext,
  type DojoGameContextValue,
} from '@/surfaces/learning/dojo/ui/dojoGameContext';
import {
  useDojoLevelSet,
  type DojoGameInstanceProps,
} from '@/surfaces/learning/dojo/ui/dojoLevelSet';
import { playDojoTone } from '@/store/dojo/dojoAudio';
import {
  LEVELS,
  WEAVE_KEY_ORDER,
  applyMove,
  createState,
  isComplete,
  readAnswer,
  ruleAt,
  type WeaveKey,
  type WeaveLevel,
  type WeaveMoveError,
  type WeaveRule,
  type WeaveSource,
  type WeaveState,
} from './engine/weave';

export const WEAVE_GAME_ID = 'grid-dp';

const SOURCE_WORD: Record<WeaveSource, string> = {
  diag: 'up-left',
  up: 'up',
  left: 'left',
};

function listSources(sources: readonly WeaveSource[]): string {
  const words = sources.map((source) => SOURCE_WORD[source]);
  if (words.length < 2) return words[0] ?? 'nothing';
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/**
 * One teaching line per rejection, phrased in the recurrence THIS level runs —
 * a wrong key is nearly always a right key from a different mode.
 */
function rejectionMessage(
  level: WeaveLevel,
  state: WeaveState,
  rule: WeaveRule | undefined,
  reason: WeaveMoveError,
): string {
  const rowSymbol = rule ? (level.left[rule.cell.row - 1] ?? '?') : '?';
  const colSymbol = rule ? (level.top[rule.cell.col - 1] ?? '?') : '?';
  const up = rule ? (state.table[rule.cell.row - 1]?.[rule.cell.col] ?? 0) : 0;
  const left = rule ? (state.table[rule.cell.row]?.[rule.cell.col - 1] ?? 0) : 0;

  switch (reason) {
    case 'matchTakesDiagonal':
      return level.mode === 'lcs'
        ? `“${rowSymbol}” meets “${colSymbol}” here, so the shared run gets one longer: a matching square always takes the diagonal plus one. Press d.`
        : `“${rowSymbol}” meets “${colSymbol}” here, so there is nothing to edit — this square copies the diagonal untouched. Press d.`;
    case 'diagonalIsNotTheRule':
      if (level.mode === 'lcs') {
        return `“${rowSymbol}” and “${colSymbol}” differ, so nothing grows across the corner — this square keeps the better of up and left. Press m.`;
      }
      if (level.mode === 'edit') {
        return `“${rowSymbol}” and “${colSymbol}” differ, so this square pays one edit on top of the smallest of the three neighbours. Press m.`;
      }
      if (level.mode === 'paths') {
        return 'Routes arrive from above and from the left, never across a corner — press m to add the two counts.';
      }
      if (level.mode === 'square') {
        return 'A solid block needs all three neighbours at once, not the diagonal alone: one more than the smallest of them. Press m.';
      }
      return 'You step in from above or from the left, never diagonally — press m to add this square’s cost to the cheaper way in.';
    case 'smallerNeighbour':
      return `Up holds ${up} and left holds ${left}, and this square keeps the larger — press m, or name the neighbour that actually wins.`;
    case 'costlierNeighbour':
      return `Up holds ${up} and left holds ${left}, and you step in from the cheaper one — press m, or name the way in that actually wins.`;
    case 'copyIsNotTheRule':
      if (level.mode === 'edit') {
        return 'An edit-distance square never copies one neighbour: a mismatch pays 1 on top of the smallest of the three. Press m.';
      }
      if (level.mode === 'paths') {
        return 'This square is the sum of the two counts behind it, not a copy of either one — press m.';
      }
      if (level.mode === 'square') {
        return 'A block’s side is one more than the smallest of the three behind it, never a copy of one — press m.';
      }
      return 'This square adds its own cost to the cheaper way in — copying a neighbour would forget the cost. Press m.';
    case 'zeroCellOnly':
      return level.mode === 'square'
        ? 'This tile is empty, and no solid block can end on an empty tile — the square stays 0. Press z.'
        : 'This square is blocked, so no route can pass through it — it stays 0. Press z.';
    case 'notAZeroCell':
      if (level.mode === 'square') {
        return 'This tile is filled, so a block can end here — press m for one more than the smallest of the three neighbours.';
      }
      if (level.mode === 'paths') {
        return 'This square is open, so routes do run through it — press m to add the two counts behind it.';
      }
      return 'Nothing on this floor is ever zeroed out — z is only for blocked squares and empty tiles.';
    default:
      return 'The tapestry is already finished — press ↵ for the next floor.';
  }
}

export type WeaveGameContextValue = DojoGameContextValue<
  WeaveLevel,
  {
    state: WeaveState;
    /** The recurrence at the cursor, or null once the tapestry is finished. */
    rule: WeaveRule | null;
  }
>;

const WeaveGame = createDojoGameContext<WeaveGameContextValue>('useWeaveGame', 'WeaveGameProvider');

export const useWeaveGame = WeaveGame.useGame;
export const useWeaveBoard = WeaveGame.useBoard;

export function WeaveGameProvider({
  children,
  gameId = WEAVE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<WeaveLevel> & { children: ReactNode }) {
  const levelSet = useDojoLevelSet(levelList);
  const shell = useDojoGameShell({ gameId, ...levelSet });
  const {
    levelId,
    level,
    actions,
    setActions,
    setMessage,
    setError,
    complete,
    showIntro,
    setShowIntro,
    failAction,
    finishLevel,
    resetShell,
    stepLevel,
    handleCompleteKey,
  } = shell;

  // The weaving is stored WITH the floor it was woven on, so the two can never
  // be told apart.
  const [woven, setWoven] = useState<{ level: WeaveLevel; state: WeaveState }>(() => ({
    level,
    state: createState(level),
  }));

  // Selecting a level sets the level synchronously — "Next level", `[`/`]` and
  // the level picker all do — so a table rebuilt in a post-commit effect would
  // leave one render pairing the NEW floor with the PREVIOUS floor's weaving.
  // Everything below (the cursor, the rule, the board) reads both at once, so
  // the table is rebuilt here, during render: no frame ever sees a floor
  // standing over a table that was woven somewhere else.
  let state = woven.state;
  if (woven.level !== level) {
    state = createState(level);
    setWoven({ level, state });
  }

  const resetLevel = useCallback(() => {
    resetShell();
    setWoven({ level, state: createState(level) });
  }, [level, resetShell]);

  useEffect(() => {
    resetShell();
    setShowIntro(true);
  }, [levelId, resetShell, setShowIntro]);

  const step = useCallback(
    (key: WeaveKey) => {
      const result = applyMove(level, state, { key });
      if (!result.ok) {
        failAction(rejectionMessage(level, state, result.rule, result.reason));
        return;
      }
      const spent = actions + 1;
      setActions(spent);
      setWoven({ level, state: result.state });
      setError(false);
      playDojoTone(spent - 1);
      if (isComplete(result.state)) {
        const answer = readAnswer(level, result.state);
        finishLevel(
          spent,
          answer.whole
            ? `Tapestry finished — the answer here is the biggest number anywhere in the table: ${answer.value}.`
            : `Tapestry finished — the last square holds ${answer.value}, and every square before it was a local choice.`,
        );
        return;
      }
      const { rule } = result;
      if (result.key === 'z') {
        setMessage('Zeroed — nothing can end on that square, so the recurrence stops there.');
      } else if (result.key === 'd') {
        setMessage(
          level.mode === 'lcs'
            ? 'Matched — the diagonal carries through one longer.'
            : 'Matched — the diagonal carries through untouched.',
        );
      } else if (result.key === 'm') {
        setMessage(`Combined ${listSources(rule.sources)} into ${rule.value}.`);
      } else {
        const side = result.key === 'u' ? 'up' : 'left';
        setMessage(
          level.mode === 'minpath'
            ? `Stepped in from ${side} — the cheaper way in, and the pointer that rebuilds the route.`
            : `Kept the ${side} neighbour — that pointer is exactly what backtracking follows.`,
        );
      }
    },
    [actions, failAction, finishLevel, level, setActions, setError, setMessage, state],
  );

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      if (showIntro && (key === 'Enter' || key === ' ')) {
        setShowIntro(false);
        return true;
      }

      let handled = true;
      // The header symbols are DATA the player reads, never types, so every
      // control is a plain unshifted letter — and the generated alphabets are
      // drawn with these five letters (and the shell's own `r`) held back, so a
      // header never prints a glyph the touch pad is offering as a button.
      if ((WEAVE_KEY_ORDER as readonly string[]).includes(key)) {
        step(key as WeaveKey);
      } else {
        switch (key) {
          case 'Escape':
            resetLevel();
            break;
          case '[':
            stepLevel(-1);
            break;
          case ']':
            stepLevel(1);
            break;
          default:
            handled = false;
        }
      }
      if (handled) setShowIntro(false);
      return handled;
    },
    [complete, handleCompleteKey, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  // Engine-derived only, so a refused key leaves the board view unchanged.
  const rule = useMemo(() => ruleAt(level, state), [level, state]);

  const value = useMemo<WeaveGameContextValue>(
    () => ({ ...shell, ...levelSet, gameId, state, rule, resetLevel, handleKey }),
    [shell, levelSet, gameId, state, rule, resetLevel, handleKey],
  );

  return <WeaveGame.Provider value={value}>{children}</WeaveGame.Provider>;
}
