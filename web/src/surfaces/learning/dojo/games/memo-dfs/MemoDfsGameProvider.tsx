import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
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
  answerOf,
  applyMove,
  createState,
  isComplete,
  memoLabel,
  mustReturn,
  nextEdge,
  nextRoot,
  topFrame,
  type VaultFrame,
  type VaultLevel,
  type VaultMove,
  type VaultState,
} from './engine/vault';

export const VAULT_GAME_ID = 'memo-dfs';

/** Where the walk stands, for the touch pad and the head line. */
export type VaultPhase = 'open' | 'emit' | 'walk' | 'done';

export function vaultPhase(state: VaultState): VaultPhase {
  if (state.done) return 'done';
  const frame = topFrame(state);
  if (!frame) return 'open';
  if (!frame.stamped) return 'emit';
  return 'walk';
}

const COLOUR_NAME = ['white', 'gray', 'black'] as const;

export type VaultGameContextValue = DojoGameContextValue<
  VaultLevel,
  {
    state: VaultState;
    phase: VaultPhase;
    /** The frame on top of the stack, or null when the stack is empty. */
    frame: VaultFrame | null;
    /** The out-edge the top frame is about to decide on, or null. */
    edge: { from: number; slot: number; target: number } | null;
    /** The root n would open next, or null. */
    root: number | null;
    /** Match mode: the top frame already has its answer, so no edge key is legal. */
    settled: boolean;
  }
>;

const VaultGame = createDojoGameContext<VaultGameContextValue>(
  'useVaultGame',
  'MemoDfsGameProvider',
);

export const useVaultGame = VaultGame.useGame;
export const useVaultBoard = VaultGame.useBoard;

export function MemoDfsGameProvider({
  children,
  gameId = VAULT_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<VaultLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<VaultState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const name = useCallback(
    (node: number | undefined) => level.nodes[node ?? -1]?.label ?? '?',
    [level],
  );

  const step = useCallback(
    (move: VaultMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        const node = name(result.node);
        const target = name(result.target);
        const reading = memoLabel(level.mode, result.value ?? null);
        switch (result.reason) {
          case 'done':
            failAction('The walk is settled — ↵ takes the next level.');
            break;
          case 'stackBusy': {
            const open = topFrame(state);
            const finish = !open?.stamped
              ? 'e, then d, m'
              : level.mode === 'cycle'
                ? 'd, m or c'
                : 'd, m';
            failAction(
              `A frame is still open on ${node} — the outer loop only opens a root when the stack is empty. Finish it first (${finish}, then r).`,
            );
            break;
          }
          case 'noRootLeft':
            failAction('Every root is already stamped — there is nothing left for n to open.');
            break;
          case 'stackEmpty':
            failAction(
              'The stack is empty — nothing can descend, read or return. Open the next root with n.',
            );
            break;
          case 'needEmit':
            failAction(
              `${node} has no copy in the vault yet. Clone graph writes the copy on ENTRY — press e before touching any neighbour, or a neighbour pointing back would recurse forever.`,
            );
            break;
          case 'emitNotHere':
            failAction(
              level.mode === 'cycle'
                ? 'Nothing is stamped in this mode at all — the three colours are the whole state. A frame with nothing left to ask returns with r.'
                : 'Nothing is written on entry in this mode — the vault is stamped when the frame returns (r).',
            );
            break;
          case 'alreadyEmitted':
            failAction(
              `${node} already holds copy ${reading} — decide its next edge instead (d or m).`,
            );
            break;
          case 'noEdgeLeft':
            failAction(
              `${node} has no out-edge left to ask — that is exactly when a frame returns. Press r.`,
            );
            break;
          case 'answerKnown':
            failAction(
              `${node} already has a yes from an earlier branch — OR short-circuits, so the real recursion never searches ${target}. Return with r.`,
            );
            break;
          case 'targetGray':
            failAction(
              level.mode === 'cycle'
                ? `${target} is gray — its frame is still open below you, so this edge closes a loop. Descending would recurse forever; flag it with c.`
                : level.mode === 'clone'
                  ? `${target} is gray — its frame is still open, but its copy is already in the vault. Link to it with m instead of entering it again.`
                  : `${target} is gray — its frame is still open on the stack. Descending into an open frame recurses forever.`,
            );
            break;
          case 'targetBlack':
            failAction(
              level.mode === 'cycle'
                ? `${target} is already black — every path out of it was exhausted loop-free, so re-entering it can only find what the first walk already found. Skip it with m.`
                : `${target} is already stamped (${reading}) — walking it again is the recompute the vault exists to skip. Read it with m.`,
            );
            break;
          case 'targetWhite':
            failAction(
              `${target} is white — it was never entered, so the vault holds nothing for it. Descend with d.`,
            );
            break;
          case 'grayIsCycle':
            failAction(
              `${target} is gray, not stamped — an edge into a frame still on the stack is the loop itself. Flag it with c.`,
            );
            break;
          case 'grayNotStamped':
            failAction(
              `${target} is gray — its frame is still open and has no answer yet, so there is nothing in the vault to read.`,
            );
            break;
          case 'notCycleMode':
            failAction(
              'c flags a loop only when the walk is hunting one. Here a stamped target is read with m and a white one entered with d.',
            );
            break;
          case 'notGray':
            failAction(
              result.value === 2
                ? `${target} is black — every path out of it was exhausted without a loop, so this edge is safe. Read it with m.`
                : `${target} is white — never entered, so it has no open frame and no loop closes here. Descend with d.`,
            );
            break;
          case 'edgesLeft':
            failAction(
              `${node} still has an edge to ask (→ ${target}). A frame returns only when nothing is left — decide that edge first (d, m${level.mode === 'cycle' ? ' or c' : ''}).`,
            );
            break;
          default:
            failAction('That key has no move here.');
        }
        return;
      }

      const spent = actions + 1;
      const next = result.state;
      setActions(spent);
      setState(next);
      setError(false);
      playDojoTone(spent - 1);

      const node = name(result.node);
      const target = name(result.target);
      const reading = memoLabel(level.mode, result.value ?? null);

      if (isComplete(next)) {
        const reads = Object.values(next.consumed).filter((how) => how === 'memo').length;
        finishLevel(
          spent,
          `${answerOf(level, next)} — ${countLabel(spent, 'action')} against par ${level.par}, ${countLabel(
            next.finish.length,
            'frame',
          )} returned and ${
            level.mode === 'cycle'
              ? `${countLabel(reads, 'edge')} skipped into black instead of walked again.`
              : `${countLabel(reads, 'vault read')} instead of a second walk.`
          }`,
        );
        return;
      }

      switch (result.kind) {
        case 'next':
          setMessage(
            `Opened root ${node} — its frame is on the stack and it stays gray until it returns.`,
          );
          break;
        case 'emit':
          setMessage(`Copy ${reading} of ${node} is in the vault before any neighbour is touched.`);
          break;
        case 'descend':
          setMessage(`Entered ${target} — a new frame on top; ${node} waits below it.`);
          break;
        case 'reuse':
          setMessage(
            level.mode === 'clone'
              ? `Linked ${node} to ${target}'s copy ${reading} — no second copy, no second walk.`
              : level.mode === 'cycle'
                ? `${target} is black — every path out of it was already exhausted loop-free, so one key skips that whole subtree.`
                : `Read ${target} from the vault (${reading}) — one key instead of a second walk.`,
          );
          break;
        case 'return': {
          const frame = topFrame(next);
          const back = frame ? ` — back on ${name(frame.node)}` : ' — stack empty';
          if (level.mode === 'longest') {
            setMessage(
              `${node} stamped ${reading}: 1 + the best answer its strictly-larger neighbours returned${back}.`,
            );
          } else if (level.mode === 'match') {
            setMessage(`${node} answered ${reading}${back}.`);
          } else if (level.mode === 'topo') {
            setMessage(`${node} finished — slot ${reading} on the finish list${back}.`);
          } else if (level.mode === 'clone') {
            setMessage(`${node}'s copy is fully linked — frame popped${back}.`);
          } else {
            setMessage(`${node} is black — no loop runs through it${back}.`);
          }
          break;
        }
        default:
          setMessage(undefined);
      }
    },
    [
      actions,
      failAction,
      finishLevel,
      level,
      name,
      setActions,
      setError,
      setMessage,
      setState,
      state,
    ],
  );

  const handleKey = useCallback(
    (key: string): boolean => {
      if (complete) return handleCompleteKey(key, resetLevel);

      if (showIntro && (key === 'Enter' || key === ' ')) {
        setShowIntro(false);
        return true;
      }

      let handled = true;
      switch (key) {
        case 'n':
          step({ kind: 'next' });
          break;
        case 'd':
          step({ kind: 'descend' });
          break;
        case 'm':
          step({ kind: 'reuse' });
          break;
        case 'r':
          step({ kind: 'return' });
          break;
        case 'e':
          step({ kind: 'emit' });
          break;
        case 'c':
          step({ kind: 'cycle' });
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
      if (handled) setShowIntro(false);
      return handled;
    },
    [complete, handleCompleteKey, resetLevel, setShowIntro, showIntro, step, stepLevel],
  );

  // Engine-derived only, so a refused key leaves the board view unchanged.
  const view = useMemo(
    () => ({
      phase: vaultPhase(state),
      frame: topFrame(state),
      edge: nextEdge(level, state),
      root: nextRoot(level, state),
      settled: mustReturn(level, state),
    }),
    [level, state],
  );

  const value = useMemo<VaultGameContextValue>(
    () => ({ ...shell, ...levelSet, gameId, state, ...view, resetLevel, handleKey }),
    [shell, levelSet, gameId, state, view, resetLevel, handleKey],
  );

  return <VaultGame.Provider value={value}>{children}</VaultGame.Provider>;
}

export function colourName(colour: 0 | 1 | 2): string {
  return COLOUR_NAME[colour];
}
