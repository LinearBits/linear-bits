export type VaultMode = 'topo' | 'longest' | 'clone' | 'cycle' | 'match';

/** 0 white (never entered), 1 gray (frame on the stack), 2 black (returned). */
export type VaultColour = 0 | 1 | 2;

export interface VaultNode {
  label: string;
  /** Small second line under the label (the suffixes a regex state stands for). */
  sub?: string;
  /** Normalised drawing position in [0, 1]. */
  x: number;
  y: number;
  /** Match mode: a leaf that answers yes on its own. */
  accept?: boolean;
}

export type VaultShape = 'ring' | 'grid' | 'lattice' | 'chain';

export interface VaultLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  mode: VaultMode;
  shape: VaultShape;
  nodes: VaultNode[];
  /** Out-edges per node, in the order the recursion tries them. */
  edges: number[][];
  /** Roots, in the order the outer loop opens them. */
  roots: number[];
  par: number;
}

export interface VaultFrame {
  node: number;
  /** Next out-edge slot this frame will look at. */
  cursor: number;
  /** Clone mode: the copy has been written to the vault (pre-order stamp). */
  stamped: boolean;
  /** Longest mode: the best child answer seen so far. */
  best: number;
  /** Match mode: a branch already answered yes, so OR short-circuits. */
  known: boolean;
}

export interface VaultCycle {
  from: number;
  to: number;
}

export interface VaultState {
  colour: readonly VaultColour[];
  /** What the vault holds per node; null until stamped. */
  memo: readonly (number | null)[];
  stack: readonly VaultFrame[];
  /** Nodes in the order their frames returned. */
  finish: readonly number[];
  /** Clone mode: copies allocated so far. */
  copies: number;
  cycle: VaultCycle | null;
  /** Edges consumed so far, keyed `from-slot`, with how they were consumed. */
  consumed: Readonly<Record<string, 'tree' | 'memo' | 'cycle'>>;
  done: boolean;
}

export type VaultMove =
  | { kind: 'descend' }
  | { kind: 'emit' }
  | { kind: 'reuse' }
  | { kind: 'cycle' }
  | { kind: 'return' }
  | { kind: 'next' };

export type VaultMoveError =
  | 'done'
  | 'stackBusy'
  | 'noRootLeft'
  | 'stackEmpty'
  | 'needEmit'
  | 'emitNotHere'
  | 'alreadyEmitted'
  | 'noEdgeLeft'
  | 'answerKnown'
  | 'targetGray'
  | 'targetBlack'
  | 'targetWhite'
  | 'grayIsCycle'
  | 'grayNotStamped'
  | 'notCycleMode'
  | 'notGray'
  | 'edgesLeft';

export type VaultMoveResult =
  | {
      ok: true;
      state: VaultState;
      kind: VaultMove['kind'];
      /** The node the move acted from. */
      node: number;
      /** The node the move landed on or read, when there is one. */
      target?: number;
      /** The vault value the move wrote or read. */
      value?: number | null;
    }
  | {
      ok: false;
      reason: VaultMoveError;
      node?: number;
      target?: number;
      value?: number | null;
    };
