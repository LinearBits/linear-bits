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
  applyMove,
  createState,
  isComplete,
  tailCutMade,
  walkOrder,
  type LruOp,
  type SpliceLevel,
  type SpliceMove,
  type SpliceMoveResult,
  type SpliceState,
} from './engine/splice';

export const SPLICE_GAME_ID = 'list-splice';

export type SpliceGameContextValue = DojoGameContextValue<
  SpliceLevel,
  {
    state: SpliceState;
    /** lru: the get/put the strip is on right now. */
    liveOp: LruOp | null;
    /** sortedRing: the value in your hand right now. */
    liveInsert: number | null;
  }
>;

const SpliceGame = createDojoGameContext<SpliceGameContextValue>(
  'useSpliceGame',
  'ListSpliceGameProvider',
);

export const useSpliceGame = SpliceGame.useGame;
export const useSpliceBoard = SpliceGame.useBoard;

function nodeName(state: SpliceState, index: number | null | undefined): string {
  if (index === null || index === undefined) return 'null';
  const node = state.nodes[index];
  if (!node) return 'null';
  if (node.sentinel) return node.sentinel;
  return node.key !== null ? `key ${node.key}` : `${node.value}`;
}

function ordinal(n: number): string {
  return n === 2 ? 'second' : n === 3 ? 'third' : n === 4 ? 'fourth' : `${n}th`;
}

/** Why a key was refused, said in terms of the pointer it would have broken. */
function explain(
  level: SpliceLevel,
  state: SpliceState,
  move: SpliceMove,
  result: Extract<SpliceMoveResult, { ok: false }>,
): string {
  const k = level.k ?? 2;
  switch (result.reason) {
    case 'done':
      return 'The list is settled — ↵ takes the next level, r replays this one.';
    case 'noPrev':
      return state.mode === 'sortedRing'
        ? 'A sorted ring has no prev pointers, so there is no back write to pay — n walks the cursor, i links the held value in.'
        : 'A singly linked ring has no prev pointers, so there is no back write to pay — n counts, u cuts.';
    case 'noWalk':
      return 'The LRU cache never walks: the hash map hands you the node. Press j to jump to it.';
    case 'wrongMode':
      return state.mode === 'sortedRing'
        ? 'This ring only takes two keys: n walks the cursor, i links the held value in.'
        : state.mode === 'josephus'
          ? 'A Josephus ring only takes two keys: n counts on, u cuts the node after the cursor.'
          : 'This list only takes n to count, u to cut, and b to pay the back write.';
    case 'backOwed': {
      const owed = state.back!;
      return `${nodeName(state, owed.node)}.prev still points at a node that is not there — pay the back write with b (${nodeName(state, owed.node)}.prev = ${nodeName(state, owed.expect)}) before anything else.`;
    }
    case 'noBackOwed':
      return 'No back write is owed right now — every prev pointer already agrees with its next.';
    case 'notKth':
      // The josephus cursor sits one short of the count, so the counted node is
      // the one after it — the whole point of a ring with no prev pointers.
      return state.mode === 'josephus'
        ? `The man after the cursor is count ${result.step} of ${result.k} — he stays. Count on with n.`
        : `The cursor is on count ${result.step} of ${result.k} — this node stays. Count on with n.`;
    case 'skippedKth':
      return state.mode === 'josephus'
        ? `Count ${result.step} of ${result.k}: the man after the cursor is the ${ordinal(k)} — cut him with u instead of counting past him.`
        : `Count ${result.step} of ${result.k}: this is the ${ordinal(k)} node, and it gets cut. Press u.`;
    case 'offList':
      return 'The cursor has walked off the end — there is nothing left to count.';
    case 'notTheGap':
      return `${result.value} does not fit between ${result.a} and ${result.b} — walk on with n until it does, or until you are back at the head.`;
    case 'passedGap':
      return `${result.value} fits right here between ${result.a} and ${result.b} — link it in with i before you walk past the gap.`;
    case 'loopDone':
      return `You have been all the way round and ${result.value} fit nowhere: every node is equal, so insert beside the head with i.`;
    case 'nothingHeld':
      return 'Your hand is empty — there is nothing to link in. A put on a new key starts with h.';
    case 'holding':
      return 'You are already holding a node — hook it in behind the head (f then i) before touching anything else.';
    case 'notFront':
      return 'Insert-front means behind the head sentinel: press f to put the cursor on head, then i.';
    case 'notInMap':
      return move === 'jump' && level.ops?.[state.opIndex]?.kind === 'get'
        ? `The map has no entry for key ${result.key} — that get is a miss. Declare it with m.`
        : `The map has no entry for key ${result.key} — this put makes a new node. Press h to hold one.`;
    case 'keyPresent':
      return move === 'miss'
        ? `Key ${result.key} IS in the map — that is a hit. Jump to its node with j.`
        : `Key ${result.key} already has a node — jump to it with j, lift it, and overwrite on the way to the front.`;
    case 'notAGet':
      return `The live op is put ${result.key} — a put never misses. Hold a new node with h, or jump with j if the key exists.`;
    case 'notAPut':
      return state.held !== null
        ? `The live op is get ${result.key} — a get never makes a node, and you are already holding one. f to the head, then i.`
        : `The live op is get ${result.key} — a get never makes a node. Jump with j, or declare a miss with m.`;
    case 'wrongNode':
      return `The cursor is on key ${result.value}, but the op wants key ${result.key} — the map knows where it is. Press j.`;
    case 'sentinelCut':
      return state.held !== null
        ? 'The cursor is on a sentinel — sentinels are never cut, and the node is still in your hand. f to the head, then i.'
        : state.size > (level.capacity ?? 0)
          ? 'The cursor is on a sentinel — sentinels are never cut. The cache is over capacity: e goes to tail.prev, then u.'
          : 'The cursor is on a sentinel — sentinels are never cut. Jump to the op’s node with j.';
    case 'mustEvict':
      return `The cache is over capacity — the only legal cut is tail.prev, key ${result.key}. Press e to go there, then u.`;
    case 'notOverCapacity':
      return `${countLabel(result.size ?? 0, 'entry', 'entries')} in a cache of ${result.capacity} — nothing to evict yet.`;
    default:
      return 'That key does not fit here.';
  }
}

export function ListSpliceGameProvider({
  children,
  gameId = SPLICE_GAME_ID,
  levels: levelList = LEVELS,
}: DojoGameInstanceProps<SpliceLevel> & { children: ReactNode }) {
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

  const [state, setState] = useLevelScopedState<SpliceState>(levelId, () => createState(level));

  const resetLevel = useCallback(() => {
    resetShell();
    setState(createState(level));
  }, [level, resetShell, setState]);

  useEffect(() => {
    resetLevel();
    setShowIntro(true);
  }, [levelId, resetLevel, setShowIntro]);

  const step = useCallback(
    (move: SpliceMove) => {
      const result = applyMove(level, state, move);
      if (!result.ok) {
        failAction(explain(level, state, move, result));
        return;
      }
      if (result.noop) {
        // The cursor was already there: legal, but nothing moved, so nothing is
        // billed against par either.
        setError(false);
        setMessage(
          result.kind === 'front'
            ? state.held === null
              ? 'The cursor is already on the head sentinel — nothing moved, and there is nothing in hand to hook in yet.'
              : 'The cursor is already on the head sentinel — nothing moved. Press i to hook the held node in behind it.'
            : result.kind === 'evict'
              ? `The cursor is already on tail.prev, ${nodeName(state, state.cur)} — nothing moved. Cut it with u.`
              : `The cursor is already on ${nodeName(state, state.cur)}, where the map said — nothing moved. Cut it out with u.`,
        );
        return;
      }
      const spent = actions + 1;
      const next = result.state;
      setActions(spent);
      setState(next);
      setError(false);
      playDojoTone(spent - 1);

      if (isComplete(next)) {
        const order = walkOrder(next);
        const survivors = order.map((index) => next.nodes[index]!.value);
        finishLevel(
          spent,
          level.mode === 'josephus'
            ? `Soldier ${survivors[0]} is the last one standing — ${countLabel(spent, 'action')} against par ${level.par}, every cut made through cur.next.`
            : level.mode === 'kth'
              ? `The list now reads ${survivors.join(' ⇄ ')} — ${tailCutMade(next) ? 'every cut but the tail’s paid both writes' : 'every cut paid both writes'}, ${countLabel(spent, 'action')} against par ${level.par}.`
              : level.mode === 'sortedRing'
                ? `The ring reads ${survivors.join(' → ')} ↻ and is still sorted round its one seam — ${countLabel(spent, 'action')} against par ${level.par}.`
                : `Strip drained: the cache holds ${order.map((index) => `key ${next.nodes[index]!.key}`).join(', ') || 'nothing'} most recent first — ${countLabel(spent, 'action')} against par ${level.par}.`,
        );
        return;
      }

      const op = level.ops?.[next.opIndex];
      if (result.kind === 'step') {
        setMessage(
          next.mode === 'sortedRing'
            ? `Cursor on ${nodeName(next, next.cur)} — the gap ahead is ${nodeName(next, next.cur)} → ${nodeName(next, next.next[next.cur!] ?? null)}.`
            : next.mode === 'josephus'
              ? `Count ${next.step} of ${level.k} — the next man after the cursor is ${nodeName(next, next.next[next.cur!] ?? null)}.`
              : `Count ${next.step} of ${level.k} on ${nodeName(next, next.cur)}.`,
        );
      } else if (result.kind === 'unlink') {
        const cut = result.cut!;
        setMessage(
          next.mode === 'josephus'
            ? `cur.next = cur.next.next — ${nodeName(state, cut)} is out, ${countLabel(next.size, 'man', 'men')} left.`
            : next.back
              ? `${nodeName(state, next.back.expect)}.next = ${nodeName(state, next.back.node)} — forward write done. ${nodeName(state, next.back.node)}.prev is stale: pay it with b.`
              : `${nodeName(state, cut)} cut — it was the last node, so no back write is owed.`,
        );
      } else if (result.kind === 'back') {
        setMessage(
          result.settled
            ? `Back write paid — op settled. ${op ? `Next: ${op.kind} ${op.key}.` : ''}`
            : next.mode === 'lru' && next.size > (level.capacity ?? 0)
              ? `Back write paid. The cache holds ${next.size} of ${level.capacity} — evict tail.prev with e.`
              : next.mode === 'lru' && next.held !== null
                ? 'Back write paid — the node is in your hand. f to the head, then i.'
                : 'Back write paid — prev and next agree again.',
        );
      } else if (result.kind === 'insert') {
        setMessage(
          next.mode === 'sortedRing'
            ? `prev.next = new, new.next = curr — linked in. ${next.held === null ? '' : `Now holding ${nodeName(next, next.held)}, back at the head.`}`
            : `head.next = the node, node.next = the old first — now the old first's prev is stale. Pay it with b.`,
        );
      } else if (result.kind === 'hold') {
        setMessage(
          `New node for key ${op?.key} in hand and in the map — f to the head, then i to hook it in.`,
        );
      } else if (result.kind === 'jump') {
        setMessage(
          `The map says key ${op?.key} lives here — cut it out with u (its prev knows where it sits).`,
        );
      } else if (result.kind === 'front') {
        setMessage('Cursor on the head sentinel — i hooks the held node in right behind it.');
      } else if (result.kind === 'evict') {
        setMessage(
          `Cursor on tail.prev — ${nodeName(next, next.cur)} is the least recently used. Cut it with u.`,
        );
      } else if (result.kind === 'miss') {
        setMessage(`Miss recorded — no pointer moved. ${op ? `Next: ${op.kind} ${op.key}.` : ''}`);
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
      switch (key) {
        case 'n':
          step('step');
          break;
        case 'u':
          step('unlink');
          break;
        case 'b':
          step('back');
          break;
        case 'i':
          step('insert');
          break;
        case 'h':
          step('hold');
          break;
        case 'j':
          step('jump');
          break;
        case 'm':
          step('miss');
          break;
        case 'f':
          step('front');
          break;
        case 'e':
          step('evict');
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

  const value = useMemo<SpliceGameContextValue>(
    () => ({
      ...shell,
      ...levelSet,
      gameId,
      state,
      liveOp: level.ops?.[state.opIndex] ?? null,
      liveInsert: level.inserts?.[state.opIndex] ?? null,
      resetLevel,
      handleKey,
    }),
    [shell, levelSet, gameId, level, state, resetLevel, handleKey],
  );

  return <SpliceGame.Provider value={value}>{children}</SpliceGame.Provider>;
}
