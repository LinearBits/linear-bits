import {
  OPERATORS,
  applyOperator,
  canonicalPar,
  simulateCanonical,
  type PostfixLevel,
  type PostfixMode,
  type PostfixOperator,
} from '@/surfaces/learning/dojo/games/postfix/engine/postfix';
import { countLabel } from '@/lib/utils/plural';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ArcadeRng,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

/**
 * Which result a reduce produces is the problem, not a flavour: a number for
 * the evaluator, a node for the tree builder, a string for the converter. The
 * table is keyed on the problem id first and on its full pattern phrase second.
 */
const MODE_BY_PROBLEM: Readonly<Record<string, PostfixMode>> = {
  'prep-stacks-queues-calculate-postfix': 'evaluate',
  'prep-design-design-an-expression-tree-with-evaluate-function': 'tree',
  'prep-stacks-queues-prefix-to-postfix': 'prefix',
};

const MODE_BY_PATTERN: readonly [string, PostfixMode][] = [
  ['postfix stack to expression tree', 'tree'],
  ['reverse scan prefix stack', 'prefix'],
  ['postfix evaluation stack', 'evaluate'],
];

export function postfixModeForSpec(spec: ProblemArcadeSpec): PostfixMode {
  const byId = MODE_BY_PROBLEM[spec.pluginId];
  if (byId) return byId;
  const pattern = spec.pattern.toLowerCase();
  return MODE_BY_PATTERN.find(([phrase]) => pattern.includes(phrase))?.[1] ?? 'evaluate';
}

/** The law each rung drills; MECHANICS below is written against it, rung for rung, per mode. */
const LAWS = [
  'operand order',
  'result is an operand',
  'singleton answer',
  'nesting',
  'one pass',
] as const;

const MECHANICS: Readonly<Record<PostfixMode, readonly string[]>> = {
  evaluate: [
    'The top of the stack is the operand written last, so it binds RIGHT: 5 3 - is 5 minus 3.',
    'A reduce pushes its number back, and the next operator treats that number like any operand.',
    'When the tape is spent, exactly one number may remain on the stack — that number is the answer.',
    'Nesting costs only stack height: each operator still pops exactly two and pushes exactly one.',
    'Every token is one push or one reduce, so the pass is O(n) whatever the nesting depth.',
  ],
  tree: [
    'Pop right, then left: the top of the stack is the operand written last, so it becomes the RIGHT child.',
    'The node an operator pushes is an operand to the next operator — that is how subtrees nest.',
    'When the tape is spent, the single node left on the stack is the root of the whole tree.',
    'Deep nesting is just a taller stack: every operator node still takes exactly two children.',
    'One pass builds the tree, and evaluate walks it bottom-up exactly as the stack built it.',
  ],
  prefix: [
    'Scanning right to left, the top of the stack is the operand written first — it binds LEFT.',
    'A reduce pushes left + right + operator as one string, and the next operator treats it as one operand.',
    'When the scan reaches the front of the tape, the single string left is the whole postfix form.',
    'Nesting costs only stack height: each operator still joins exactly two strings into one.',
    'Every token is one push or one join, so the conversion is O(n) whatever the depth.',
  ],
};

const TITLES: Readonly<Record<PostfixMode, readonly string[]>> = {
  evaluate: [
    'One operator',
    'A result goes back on',
    'Three operators',
    'Nested reductions',
    'The long tape',
  ],
  tree: ['One node', 'A subtree goes back on', 'Three nodes', 'A deep tree', 'The whole tree'],
  prefix: ['One join', 'A string goes back on', 'Three joins', 'Nested joins', 'The long prefix'],
};

/** Calibrated against the authored Reverse Polish ladder (6, 10, 14, 18, 26 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 6, max: 6 },
  { min: 10, max: 10 },
  { min: 14, max: 14 },
  { min: 18, max: 18 },
  { min: 22, max: 30 },
];

interface ExprNode {
  token?: string;
  op?: PostfixOperator;
  left?: ExprNode;
  right?: ExprNode;
  value: number | null;
}

/** The largest magnitude a board asks the player to compute in their head. */
const MAGNITUDE = 99;

function legalOperator(op: PostfixOperator, left: number, right: number): boolean {
  if (op === '/') {
    if (right === 0 || Math.abs(right) === 1 || left % right !== 0) return false;
  }
  return Math.abs(applyOperator(op, left, right)) <= MAGNITUDE;
}

/** The operators whose two operands cannot be swapped without changing the result. */
const ORDERED_OPERATORS: readonly PostfixOperator[] = ['-', '/'];

interface ShapeOptions {
  mode: PostfixMode;
  rng: ArcadeRng;
  spread: number;
  /** A leaf may be negative on this board (one at most, the evaluator's lesson). */
  negatives: number;
  /**
   * The rung whose law IS operand order has to be able to show it: its root
   * operator must be one a swap would break, or the board teaches nothing.
   */
  orderVisible: boolean;
  /** Build one node as an exact division, so the ladder drills the operator applyOp special-cases. */
  wantDivision: boolean;
  /** Letter leaves for the converter, handed out in reading order. */
  nextLetter: () => string;
}

/** A random binary expression with exactly `ops` operators; null when arithmetic cannot keep it small. */
function grow(ops: number, options: ShapeOptions, root = false): ExprNode | null {
  if (ops === 0) {
    if (options.mode === 'prefix') return { token: options.nextLetter(), value: null };
    let value = options.rng.int(1, options.spread);
    if (options.negatives > 0 && options.rng.int(1, 4) === 1) {
      options.negatives -= 1;
      value = -value;
    }
    return { token: String(value), value };
  }
  if (ops === 1 && options.wantDivision && options.mode !== 'prefix') {
    // Random operands almost never divide exactly, so the divisor is drawn
    // first and the dividend is built from it: one guaranteed exact division.
    options.wantDivision = false;
    const right = options.rng.int(2, 9);
    const factor = options.rng.int(2, Math.max(2, Math.floor(MAGNITUDE / (2 * right))));
    const left = right * factor;
    return {
      op: '/',
      left: { token: String(left), value: left },
      right: { token: String(right), value: right },
      value: factor,
    };
  }
  const leftOps = options.rng.int(0, ops - 1);
  const left = grow(leftOps, options);
  const right = grow(ops - 1 - leftOps, options);
  if (!left || !right) return null;
  if (options.mode === 'prefix') {
    return { op: options.rng.pick(OPERATORS), left, right, value: null };
  }
  const candidates = options.rng
    .shuffle(OPERATORS)
    .filter((op) => legalOperator(op, left.value!, right.value!))
    .filter((op) => !root || !options.orderVisible || ORDERED_OPERATORS.includes(op));
  const op = candidates[0];
  if (!op) return null;
  return { op, left, right, value: applyOperator(op, left.value!, right.value!) };
}

function serialize(node: ExprNode, mode: PostfixMode, out: string[]): void {
  if (node.token !== undefined) {
    out.push(node.token);
    return;
  }
  if (mode === 'prefix') {
    out.push(node.op!);
    serialize(node.left!, mode, out);
    serialize(node.right!, mode, out);
    return;
  }
  serialize(node.left!, mode, out);
  serialize(node.right!, mode, out);
  out.push(node.op!);
}

function objectiveFor(mode: PostfixMode, ops: number, tokenCount: number): string {
  const tape = `${countLabel(tokenCount, 'token')}`;
  const each = ops === 1 ? 'the single operator' : `each of the ${countLabel(ops, 'operator')}`;
  if (mode === 'evaluate') {
    return `Scan the ${tape} left to right: push each number, reduce ${each} with its true result, then hand back the one number left.`;
  }
  if (mode === 'tree') {
    return `Scan the ${tape} left to right: push each value, hang two popped nodes under ${each}, then hand back the root.`;
  }
  return `Scan the ${tape} right to left: push each operand, join two popped strings under ${each}, then hand back the postfix string.`;
}

/**
 * One postfix-reduce ladder in this problem's own mode. Par is exact per rung
 * — one push per operand, two pops and a reduce per operator, one answer — so
 * the rungs climb by operator count: 1, 2, 3, 4, then 5 plus the difficulty
 * step, which keeps the boss tape at or under the 30-action cap.
 */
export function buildPostfixArcadeLevels(spec: ProblemArcadeSpec): PostfixLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|postfix`);
  const step = difficultyStep(spec.difficulty);
  const mode = postfixModeForSpec(spec);
  const opsPerRung = [1, 2, 3, 4, 5 + step];
  return LAWS.map((_law, index) => {
    const ops = opsPerRung[index]!;
    return pickArcadeLevel<PostfixLevel>((attempt) => {
      const letters = 'abcdefghijklmnopqrstuvwxyz';
      let letterAt = 0;
      const root = grow(
        ops,
        {
          mode,
          rng,
          spread: 6 + 3 * step + (attempt % 3),
          negatives: index === 4 ? 1 : 0,
          orderVisible: index === 0,
          wantDivision: mode === 'evaluate' && index === 3,
          nextLetter: () => letters[letterAt++ % letters.length]!,
        },
        true,
      );
      const tokens: string[] = [];
      if (root) serialize(root, mode, tokens);
      const draft: PostfixLevel = {
        id: arcadeLevelId(index),
        title: TITLES[mode][index]!,
        objective: objectiveFor(mode, ops, tokens.length),
        lesson: arcadeLesson(spec, index, MECHANICS[mode][index]!),
        mode,
        tokens,
        par: Number.MAX_SAFE_INTEGER,
      };
      if (!root) return draft;
      try {
        const run = simulateCanonical(draft);
        // A number the reduce could not settle (a zero divisor) is not a board.
        if (mode !== 'prefix' && run.state.stack[0]?.value === null) return draft;
        return { ...draft, par: Math.min(30, Math.max(3, run.actions)) };
      } catch {
        return draft;
      }
    }, PAR_WINDOWS[index]!);
  });
}

export { canonicalPar as postfixCanonicalPar };
