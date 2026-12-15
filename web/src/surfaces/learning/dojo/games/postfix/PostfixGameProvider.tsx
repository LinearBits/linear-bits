import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { useDojoGameShell } from '@/surfaces/learning/dojo/ui/useDojoGameShell';
import { useLevelScopedState } from '@/surfaces/learning/dojo/ui/useLevelScopedState';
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
  applyMove,
  createState,
  firstSlot,
  incoming,
  isComplete,
  operatorCount,
  scansRightToLeft,
  secondSlot,
  type PostfixLevel,
  type PostfixMove,
  type PostfixSlot,
  type PostfixState,
} from './engine/postfix';

export const POSTFIX_GAME_ID = 'postfix';

const SLOT_KEY: Record<PostfixSlot, string> = { left: 'l', right: 'r' };

/** What a reduce is called in each mode's copy. */
const RESULT_NAME = { evaluate: 'result', tree: 'node', prefix: 'string' } as const;

export type PostfixGameContextValue = DojoGameContextValue<
  PostfixLevel,
  {
    state: PostfixState;
    /** The token under the scan head, or null once the tape is spent. */
    token: string | null;
    /** Evaluate mode: the digits typed for the pending reduce. */
    entry: string;
    /** The tallest the stack has stood this run. */
    peak: number;
  }
>;

const PostfixGame = createDojoGameContext<PostfixGameContextValue>(
  'usePostfixGame',
  'PostfixGameProvider',
);

export const usePostfixGame = PostfixGame.useGame;
export const usePostfixBoard = PostfixGame.useBoard;

export function PostfixGameProvider({
  children,
  gameId = POSTFIX_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<PostfixLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<PostfixState>(levelId, () => createState(level));
  const [entry, setEntry] = useState('');
  const [peak, setPeak] = useState(0);

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
    setEntry('');
    setPeak(0);
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: PostfixMove) => {
      const result = applyMove(level, state, move);
      const backwards = scansRightToLeft(level.mode);
      const first = firstSlot(level.mode);
      const second = secondSlot(level.mode);
      // Evaluate does not push a reduce on ↵ alone: it wants the number first,
      // so every "finish the bench" hint has to say so in that mode.
      const benchSum = `${state.bench?.left?.label} ${state.bench?.op} ${state.bench?.right?.label}`;
      const finishBench =
        level.mode === 'evaluate'
          ? `type what ${benchSum} comes to, then ↵`
          : `push its ${RESULT_NAME[level.mode]} with ↵`;
      if (!result.ok) {
        const reason = result.reason;
        if (reason === 'done') {
          failAction('The answer is already handed back — ↵ takes the next level.');
        } else if (reason === 'tapeDone') {
          failAction(
            state.stack.length === 1
              ? 'The tape is spent — hand back the one item left with a.'
              : `The tape is spent but ${countLabel(state.stack.length, 'item')} remain — that tape was not a single expression.`,
          );
        } else if (reason === 'benchOpen') {
          failAction(
            state.bench?.pops === 2
              ? `${result.token} is still on the bench with both operands — ${finishBench} first.`
              : `${result.token} is on the bench waiting for its ${second} operand — pop it with ${SLOT_KEY[second]}.`,
          );
        } else if (reason === 'notOperand') {
          failAction(
            `${result.token} is an operator — it never goes on the stack. Pop its ${first} operand off the top with ${SLOT_KEY[first]}.`,
          );
        } else if (reason === 'notOperator') {
          failAction(`${result.token} is an operand — push it with p; only an operator pops.`);
        } else if (reason === 'stackStarved') {
          failAction(
            `${result.token} needs two operands and the stack is empty — this tape is not a well-formed expression.`,
          );
        } else if (reason === 'benchFull') {
          failAction(`Both operands are on the bench — ${finishBench}; nothing is left to pop.`);
        } else if (reason === 'operandOrder') {
          failAction(
            backwards
              ? `Scanning right to left, the top (${result.top?.label}) was written FIRST — it is the left operand. Pop it with l.`
              : `The top (${result.top?.label}) was written LAST — it is the RIGHT operand of ${result.token}. Pop it with r; the left one is underneath.`,
          );
        } else if (reason === 'slotTaken') {
          failAction(
            `The ${first} slot is already bound — the second pop is always the ${second} operand. Pop it with ${SLOT_KEY[second]}.`,
          );
        } else if (reason === 'noBench') {
          failAction(
            state.stack.length === 1 && incoming(level, state) === null
              ? 'Nothing to reduce — hand back the answer with a.'
              : `No operator is on the bench — push with p, or pop the top with ${SLOT_KEY[first]} when an operator arrives.`,
          );
        } else if (reason === 'benchIncomplete') {
          failAction(
            `${result.token} still needs its ${second} operand — pop it with ${SLOT_KEY[second]} before you reduce.`,
          );
        } else if (reason === 'noValue') {
          // A half-typed entry ('-' on its own) is what got here: clear it so
          // the next digit starts a fresh number, as the message promises.
          setEntry('');
          failAction(`Type what ${benchSum} comes to, then press ↵.`);
        } else if (reason === 'wrongResult') {
          setEntry('');
          failAction(
            `${entry} is not ${benchSum} — the left operand is the one popped second. The entry is cleared: type the result again and ↵.`,
          );
        } else if (reason === 'tapeLeft') {
          failAction(
            `${countLabel(result.count ?? 0, 'token')} still on the tape — the answer is only the last item standing.`,
          );
        } else if (reason === 'stackNotSingleton') {
          failAction(
            `${countLabel(result.count ?? 0, 'item')} on the stack — a finished expression leaves exactly one.`,
          );
        }
        return;
      }
      const spent = actions + 1;
      const next = result.state;
      setActions(spent);
      setState(next);
      setEntry('');
      setError(false);
      setPeak((height) => Math.max(height, next.stack.length));
      playDojoTone(spent - 1);

      if (isComplete(next)) {
        const answer = next.stack[0]!;
        const ops = operatorCount(level);
        finishLevel(
          spent,
          level.mode === 'evaluate'
            ? `${answer.label} handed back for ${countLabel(spent, 'action')} against par ${level.par} — ${countLabel(level.tokens.length, 'token')}, one pass, ${countLabel(ops, 'reduce')}.`
            : level.mode === 'tree'
              ? `Root ${answer.label} handed back for ${countLabel(spent, 'action')} against par ${level.par} — it evaluates to ${answer.value}.`
              : `${answer.label} handed back for ${countLabel(spent, 'action')} against par ${level.par} — the prefix tape read backwards, one join per operator.`,
        );
        return;
      }

      if (result.kind === 'push') {
        setMessage(
          `Pushed ${next.stack[next.stack.length - 1]?.label} — ${countLabel(next.stack.length, 'item')} on the stack.`,
        );
      } else if (result.kind === 'pop') {
        const bench = next.bench!;
        setMessage(
          bench.pops === 1
            ? `${bench.op} took the top as its ${first} operand — the ${second} one is on top now: ${SLOT_KEY[second]}.`
            : level.mode === 'evaluate'
              ? `${bench.left?.label} ${bench.op} ${bench.right?.label} — type the result and ↵.`
              : `${bench.left?.label} ${bench.op} ${bench.right?.label} on the bench — ↵ pushes the ${RESULT_NAME[level.mode]}.`,
        );
      } else if (result.kind === 'reduce') {
        setMessage(
          `Pushed ${result.produced?.label} — two items became one, ${countLabel(next.stack.length, 'item')} on the stack.`,
        );
      }
    },
    [
      actions,
      entry,
      failAction,
      finishLevel,
      level,
      setActions,
      setError,
      setMessage,
      setState,
      state,
    ],
  );

  const typeDigit = useCallback(
    (key: string) => {
      if (level.mode !== 'evaluate') {
        failAction(
          `This level pushes a ${RESULT_NAME[level.mode]}, not a number — there is nothing to type. ↵ reduces once both operands are on the bench.`,
        );
        return;
      }
      if (!state.bench || state.bench.pops < 2) {
        failAction(
          state.bench
            ? `Nothing to compute yet — ${state.bench.op} still needs its ${secondSlot(level.mode)} operand (${SLOT_KEY[secondSlot(level.mode)]}).`
            : `Nothing to compute yet — an operator has to pop its two operands first (${SLOT_KEY[firstSlot(level.mode)]} then ${SLOT_KEY[secondSlot(level.mode)]}).`,
        );
        return;
      }
      setEntry((current) => {
        if (key === 'Backspace') return current.slice(0, -1);
        if (key === '-') return current.startsWith('-') ? current.slice(1) : `-${current}`;
        return current.length >= 4 ? current : `${current}${key}`;
      });
    },
    [failAction, level.mode, state.bench],
  );

  const commit = useCallback(() => {
    if (state.bench) {
      const value = /^-?\d+$/.test(entry) ? Number(entry) : undefined;
      step(value === undefined ? { kind: 'reduce' } : { kind: 'reduce', value });
      return;
    }
    step({ kind: 'answer' });
  }, [entry, state.bench, step]);

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      if (showIntro && (key === 'Enter' || key === ' ')) {
        setShowIntro(false);
        return true;
      }

      let handled = true;
      if (/^[0-9]$/.test(key) || key === '-' || key === 'Backspace') {
        typeDigit(key);
      } else {
        switch (key) {
          case 'p':
            step({ kind: 'push' });
            break;
          case 'r':
            step({ kind: 'pop', slot: 'right' });
            break;
          case 'l':
            step({ kind: 'pop', slot: 'left' });
            break;
          case 'Enter':
          case '=':
          case ' ':
            commit();
            break;
          case 'a':
            step({ kind: 'answer' });
            break;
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
    [
      commit,
      complete,
      handleCompleteKey,
      resetLevel,
      setShowIntro,
      showIntro,
      step,
      stepLevel,
      typeDigit,
    ],
  );

  const value = useMemo<PostfixGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      token: incoming(level, state),
      entry,
      peak,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, entry, peak, resetLevel, handleKey],
  );

  return <PostfixGame.Provider value={value}>{children}</PostfixGame.Provider>;
}
