import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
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
  currentOp,
  expectedLetter,
  isComplete,
  type GroveLevel,
  type GroveMove,
  type GroveOp,
  type GroveState,
} from './engine/grove';

export const GROVE_GAME_ID = 'trie';

export type GroveGameContextValue = DojoGameContextValue<
  GroveLevel,
  {
    state: GroveState;
    op: GroveOp | null;
    /** Letter the current word still needs, or null once it is fully walked. */
    wanted: string | null;
  }
>;

const GroveGame = createDojoGameContext<GroveGameContextValue>('useGroveGame', 'GroveGameProvider');

export const useGroveGame = GroveGame.useGame;
export const useGroveBoard = GroveGame.useBoard;

export function GroveGameProvider({
  children,
  gameId = GROVE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<GroveLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<GroveState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: GroveMove) => {
      const op = currentOp(level, state);
      const result = applyMove(level, state, move);
      if (!result.ok) {
        if (result.reason === 'wrongLetter') {
          failAction(`${op?.word} needs “${result.expected}” next — one letter, one edge.`);
        } else if (result.reason === 'noEdge') {
          failAction(
            `No “${result.expected}” edge from here — a search stops at the first missing edge. Reject it with -.`,
          );
        } else if (result.reason === 'wordDone') {
          failAction(`${op?.word} is fully walked — settle the op with ↵ or -.`);
        } else if (result.reason === 'notAtEnd') {
          failAction(`Still walking: ${op?.word} needs “${result.expected}” before any verdict.`);
        } else if (result.reason === 'notWord') {
          failAction(
            `This node exists, but nothing ends here — a path is not a word. Reject it with -.`,
          );
        } else if (result.reason === 'stillWalking') {
          failAction(`The “${result.expected}” edge is right there — keep walking.`);
        } else if (result.reason === 'reallyThere') {
          failAction('This op does have an answer here — claim it with ↵.');
        }
        return;
      }
      const spent = actions + 1;
      setActions(spent);
      setState(result.state);
      setError(false);
      playDojoTone(spent - 1);
      if (isComplete(result.state)) {
        finishLevel(spent, 'Every op answered — each one cost only the length of its word.');
        return;
      }
      if (result.kind === 'letter') {
        setMessage(
          result.grew
            ? 'New node grown — only the missing part of the path costs anything.'
            : 'Walked an edge that already existed — shared prefixes are stored once.',
        );
      } else if (result.kind === 'claim') {
        setMessage(op?.kind === 'insert' ? `${op.word} planted.` : `${op?.word} — yes.`);
      } else {
        setMessage(`${op?.word} — no, and the walk proved it without touching the rest.`);
      }
    },
    [actions, failAction, finishLevel, level, setActions, setError, setMessage, setState, state],
  );

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      if (showIntro && (key === 'Enter' || key === ' ')) {
        setShowIntro(false);
        return true;
      }

      let handled = true;
      // Every letter belongs to the words being walked — "car" must not restart
      // the level — so the controls live on keys no word can contain.
      if (/^[a-z]$/.test(key)) {
        step({ kind: 'letter', letter: key });
      } else {
        switch (key) {
          case 'Enter':
          case ' ':
            step({ kind: 'claim' });
            break;
          case '-':
            step({ kind: 'reject' });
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
    [complete, handleCompleteKey, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  const value = useMemo<GroveGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      op: currentOp(level, state),
      wanted: expectedLetter(level, state),
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <GroveGame.Provider value={value}>{children}</GroveGame.Provider>;
}
