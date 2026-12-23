export type SpliceMode = 'lru' | 'kth' | 'josephus' | 'sortedRing';

export type LruOp = { kind: 'get'; key: number } | { kind: 'put'; key: number; value: number };

export interface SpliceLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: SpliceMode;
  /** Node values head-first (kth, josephus, sortedRing). The lru cache starts empty. */
  values: number[];
  /** kth / josephus: the count that gets cut. */
  k?: number;
  /** lru: how many entries the cache may hold. */
  capacity?: number;
  /** lru: the get/put strip, in order. */
  ops?: LruOp[];
  /** sortedRing: the values to link in, one op each, each starting from the head. */
  inserts?: number[];
  par: number;
}

export interface SpliceNode {
  value: number;
  /** lru: the cache key this node carries. */
  key: number | null;
  sentinel: 'head' | 'tail' | null;
}

/** A back pointer the last splice left stale: `node.prev` must become `expect`. */
export interface SpliceBack {
  node: number;
  expect: number | null;
  why: 'unlink' | 'insert';
}

export interface SpliceState {
  mode: SpliceMode;
  nodes: readonly SpliceNode[];
  /** Live next pointers, node index → node index (null off the end). */
  next: readonly (number | null)[];
  /** Live prev pointers on doubly linked modes; all null on singly linked rings. */
  prev: readonly (number | null)[];
  /** Whether each node is currently linked into the list. */
  alive: readonly boolean[];
  cur: number | null;
  /** kth / josephus: which count the node under the tally is on (1 = first). */
  step: number;
  /** The node in your hand — lifted out, or freshly made, not yet linked in. */
  held: number | null;
  /** The back write the last splice still owes; nothing else is legal until it is paid. */
  back: SpliceBack | null;
  /** Which op of the strip is live (lru ops, sortedRing inserts). */
  opIndex: number;
  /** lru: key → node index. */
  map: Readonly<Record<number, number>>;
  /** How many real nodes are linked in right now (sentinels and the held node excluded). */
  size: number;
  /** lru: the live op's node has been lifted or made, so the op is under way. */
  touched: boolean;
  /** lru: what each get answered, in op order — null is a miss. */
  answers: readonly (number | null)[];
  /** sortedRing: how many steps the cursor has walked this op. */
  walked: number;
  done: boolean;
}

export type SpliceMove =
  'step' | 'unlink' | 'back' | 'insert' | 'front' | 'jump' | 'hold' | 'miss' | 'evict';

export type SpliceMoveError =
  | 'done'
  | 'wrongMode'
  | 'noPrev'
  | 'noWalk'
  | 'backOwed'
  | 'noBackOwed'
  | 'notKth'
  | 'skippedKth'
  | 'offList'
  | 'notTheGap'
  | 'passedGap'
  | 'loopDone'
  | 'nothingHeld'
  | 'holding'
  | 'notFront'
  | 'notInMap'
  | 'keyPresent'
  | 'notAGet'
  | 'notAPut'
  | 'wrongNode'
  | 'sentinelCut'
  | 'mustEvict'
  | 'notOverCapacity';

export type SpliceMoveResult =
  | {
      ok: true;
      state: SpliceState;
      kind: SpliceMove;
      /** The node this key cut out of the list, if it cut one. */
      cut?: number;
      /** The op strip advanced past the live op. */
      settled?: boolean;
      /**
       * The key was legal but the cursor was already where it would have put it,
       * so no pointer and no cursor moved. Legal — pressing `f` before `i` is the
       * taught rhythm even when the cursor never left the head — but it is not an
       * action, so nothing bills it against par.
       */
      noop?: boolean;
    }
  | {
      ok: false;
      reason: SpliceMoveError;
      step?: number;
      k?: number;
      /** The values either side of the cursor's gap, or the cache size. */
      a?: number;
      b?: number;
      value?: number;
      key?: number;
      size?: number;
      capacity?: number;
    };
