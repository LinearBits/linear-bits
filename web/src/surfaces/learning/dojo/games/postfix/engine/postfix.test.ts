import { describe, expect, it } from 'vitest';
import { buildPostfixArcadeLevels } from '@/surfaces/learning/dojo/problem-arcade/levels/postfixLevels';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  applyOperator,
  canonicalPar,
  combine,
  createState,
  firstSlot,
  incoming,
  isComplete,
  phaseOf,
  referenceResult,
  scanIndex,
  simulateCanonical,
  tokens,
  type PostfixLevel,
  type PostfixMove,
  type PostfixState,
} from './postfix';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const evaluate: PostfixLevel = {
  id: 'test-eval',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'evaluate',
  tokens: tokens('5 3 -'),
  par: 6,
};

const prefix: PostfixLevel = {
  id: 'test-prefix',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'prefix',
  tokens: tokens('- 5 3'),
  par: 6,
};

const tree: PostfixLevel = {
  id: 'test-tree',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'tree',
  tokens: tokens('3 4 + 2 *'),
  par: 10,
};

function walk(level: PostfixLevel, moves: PostfixMove[], start = createState(level)): PostfixState {
  let state = start;
  for (const move of moves) {
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`${move.kind} refused: ${result.reason}`);
    state = result.state;
  }
  return state;
}

const push: PostfixMove = { kind: 'push' };
const popRight: PostfixMove = { kind: 'pop', slot: 'right' };
const popLeft: PostfixMove = { kind: 'pop', slot: 'left' };

describe('postfix engine', () => {
  it('scans postfix left to right and prefix right to left', () => {
    expect(scanIndex(evaluate, 0)).toBe(0);
    expect(scanIndex(prefix, 0)).toBe(2);
    expect(incoming(prefix, createState(prefix))).toBe('3');
    expect(firstSlot('evaluate')).toBe('right');
    expect(firstSlot('tree')).toBe('right');
    expect(firstSlot('prefix')).toBe('left');
  });

  it('pushes operands and refuses to push an operator', () => {
    const state = walk(evaluate, [push, push]);
    expect(state.stack.map((item) => item.value)).toEqual([5, 3]);
    expect(applyMove(evaluate, state, push)).toMatchObject({
      ok: false,
      reason: 'notOperand',
      token: '-',
    });
  });

  it('binds the top to the RIGHT slot first on a postfix scan — 5 3 - is 2, not -2', () => {
    const ready = walk(evaluate, [push, push]);
    const wrong = applyMove(evaluate, ready, popLeft);
    expect(wrong).toMatchObject({ ok: false, reason: 'operandOrder', slot: 'right' });
    expect(wrong.ok || wrong.top?.value).toBe(3);
    const bench = walk(evaluate, [popRight], ready);
    expect(bench.bench).toMatchObject({ op: '-', pops: 1, left: null });
    expect(bench.bench?.right?.value).toBe(3);
    // The operator left the tape with the first pop.
    expect(bench.scanned).toBe(3);
    // The second pop can only be the other slot.
    expect(applyMove(evaluate, bench, popRight)).toMatchObject({
      ok: false,
      reason: 'slotTaken',
      slot: 'left',
    });
    const full = walk(evaluate, [popLeft], bench);
    expect(full.bench?.left?.value).toBe(5);
    expect(full.stack).toHaveLength(0);
    expect(applyMove(evaluate, full, { kind: 'reduce', value: -2 })).toMatchObject({
      ok: false,
      reason: 'wrongResult',
    });
    expect(applyMove(evaluate, full, { kind: 'reduce' })).toMatchObject({
      ok: false,
      reason: 'noValue',
    });
    const reduced = applyMove(evaluate, full, { kind: 'reduce', value: 2 });
    expect(reduced.ok && reduced.produced?.value).toBe(2);
  });

  it('binds the top to the LEFT slot first on a prefix scan — - 5 3 becomes 5 3 -', () => {
    const ready = walk(prefix, [push, push]);
    expect(ready.stack.map((item) => item.label)).toEqual(['3', '5']);
    expect(applyMove(prefix, ready, popRight)).toMatchObject({
      ok: false,
      reason: 'operandOrder',
      slot: 'left',
    });
    const full = walk(prefix, [popLeft, popRight], ready);
    expect(full.bench?.left?.label).toBe('5');
    expect(full.bench?.right?.label).toBe('3');
    const reduced = applyMove(prefix, full, { kind: 'reduce' });
    expect(reduced.ok && reduced.produced?.label).toBe('53-');
  });

  it('refuses a reduce with nothing or only one operand on the bench', () => {
    const ready = walk(evaluate, [push, push]);
    expect(applyMove(evaluate, ready, { kind: 'reduce', value: 2 })).toMatchObject({
      ok: false,
      reason: 'noBench',
    });
    const half = walk(evaluate, [popRight], ready);
    expect(applyMove(evaluate, half, { kind: 'reduce', value: 2 })).toMatchObject({
      ok: false,
      reason: 'benchIncomplete',
    });
    // Nor a push or an answer while the bench is open.
    expect(applyMove(evaluate, half, push)).toMatchObject({ ok: false, reason: 'benchOpen' });
    expect(applyMove(evaluate, half, { kind: 'answer' })).toMatchObject({
      ok: false,
      reason: 'benchOpen',
    });
    const full = walk(evaluate, [popLeft], half);
    expect(applyMove(evaluate, full, popLeft)).toMatchObject({ ok: false, reason: 'benchFull' });
  });

  it('refuses to pop from an empty stack or to pop on an operand', () => {
    const fresh = createState(evaluate);
    expect(applyMove(evaluate, fresh, popRight)).toMatchObject({
      ok: false,
      reason: 'notOperator',
      token: '5',
    });
    const starved: PostfixLevel = { ...evaluate, tokens: tokens('5 -') };
    const half = walk(starved, [push, popRight]);
    expect(applyMove(starved, half, popLeft)).toMatchObject({
      ok: false,
      reason: 'stackStarved',
      count: 0,
    });
    const bare: PostfixLevel = { ...evaluate, tokens: tokens('-') };
    expect(applyMove(bare, createState(bare), popRight)).toMatchObject({
      ok: false,
      reason: 'stackStarved',
    });
    expect(() => simulateCanonical(starved)).toThrow();
    expect(() => simulateCanonical(bare)).toThrow();
  });

  it('accepts the answer only once the tape is spent and one item remains', () => {
    const state = walk(evaluate, [push]);
    expect(applyMove(evaluate, state, { kind: 'answer' })).toMatchObject({
      ok: false,
      reason: 'tapeLeft',
    });
    const two: PostfixLevel = { ...evaluate, tokens: tokens('5 3') };
    const both = walk(two, [push, push]);
    expect(applyMove(two, both, { kind: 'answer' })).toMatchObject({
      ok: false,
      reason: 'stackNotSingleton',
      count: 2,
    });
    const done = walk(evaluate, [
      push,
      push,
      popRight,
      popLeft,
      { kind: 'reduce', value: 2 },
      { kind: 'answer' },
    ]);
    expect(isComplete(done)).toBe(true);
    expect(done.stack[0]?.value).toBe(2);
    expect(applyMove(evaluate, done, push)).toEqual({ ok: false, reason: 'done' });
    expect(applyMove(evaluate, createState(evaluate), { kind: 'push' }).ok).toBe(true);
    expect(applyMove(two, both, push)).toMatchObject({ ok: false, reason: 'tapeDone' });
  });

  it('never mutates the state it refuses on', () => {
    const ready = walk(evaluate, [push, push]);
    const before = JSON.stringify(ready);
    applyMove(evaluate, ready, popLeft);
    applyMove(evaluate, ready, push);
    expect(JSON.stringify(ready)).toBe(before);
  });

  it('builds tree nodes whose children are the popped items', () => {
    const run = simulateCanonical(tree);
    const root = run.state.stack[0]!;
    expect(root.label).toBe('((3 + 4) * 2)');
    expect(root.op).toBe('*');
    expect(root.left?.op).toBe('+');
    expect(root.right?.label).toBe('2');
    // The tree evaluates bottom-up to what the postfix reduce would compute.
    expect(root.value).toBe(14);
  });

  it('truncates division toward zero and never reduces a zero divisor to a number', () => {
    expect(applyOperator('/', 6, -132)).toBe(0);
    expect(applyOperator('/', -7, 2)).toBe(-3);
    expect(
      combine('evaluate', '/', { label: '4', value: 4 }, { label: '0', value: 0 }).value,
    ).toBeNull();
  });

  it('completes every authored level under the canonical run at exactly par', () => {
    for (const level of LEVELS) {
      const run = simulateCanonical(level);
      expect(run.actions, level.id).toBe(level.par);
      expect(run.actions, level.id).toBe(canonicalPar(level));
      expect(isComplete(run.state), level.id).toBe(true);
      expect(run.state.stack).toHaveLength(1);
      expect(run.state.stack[0], level.id).toEqual(referenceResult(level));
    }
    expect(simulateCanonical(LEVELS[4]!).state.stack[0]?.value).toBe(22);
    expect(simulateCanonical(LEVELS[3]!).state.stack[0]?.label).toBe('ab+c*de/-');
  });

  it('reads the phase off the bench, not the tape, while a reduce is half done', () => {
    // px-02 style: the first pop already advanced the scan head, so the
    // incoming token is NOT the move on offer — every prompt reads phaseOf.
    const nested: PostfixLevel = { ...evaluate, tokens: tokens('2 3 4 * +'), par: 10 };
    expect(phaseOf(nested, createState(nested))).toBe('push');
    const half = walk(nested, [push, push, push, popRight]);
    expect(incoming(nested, half)).toBe('+');
    expect(phaseOf(nested, half)).toBe('second');
    const full = walk(nested, [popLeft], half);
    expect(phaseOf(nested, full)).toBe('type');
    expect(phaseOf({ ...tree, tokens: nested.tokens }, full)).toBe('reduce');
    const ready = walk(nested, [{ kind: 'reduce', value: 12 }], full);
    expect(phaseOf(nested, ready)).toBe('first');
    const done = walk(evaluate, [push, push, popRight, popLeft, { kind: 'reduce', value: 2 }]);
    expect(phaseOf(evaluate, done)).toBe('answer');
    expect(phaseOf(evaluate, walk(evaluate, [{ kind: 'answer' }], done))).toBe('done');
  });

  it('navigates the authored ladder in order', () => {
    expect(LEVEL_IDS).toEqual(['px-01', 'px-02', 'px-03', 'px-04', 'px-05']);
    expect(getLevel('px-03')?.mode).toBe('tree');
  });

  it('generates a per-problem ladder in the mode that IS the problem', () => {
    const base: ProblemArcadeSpec = {
      pluginId: 'prep-stacks-queues-prefix-to-postfix',
      title: 'Prefix to postfix',
      difficulty: 'Medium',
      pattern: 'Reverse scan prefix stack',
      statement: 'Find the prefix to postfix.',
      invariant: 'the stack holds unresolved work in the exact order it must close.',
      nextMove: 'operand push; operator -> push a+b+op.',
      guardrail: 'g',
      proof: 'p',
    };
    const levels = buildPostfixArcadeLevels(base);
    expect(levels).toHaveLength(5);
    for (const level of levels) {
      expect(level.mode).toBe('prefix');
      expect(simulateCanonical(level).actions).toBe(level.par);
      expect(level.par).toBeGreaterThanOrEqual(3);
      expect(level.par).toBeLessThanOrEqual(30);
    }
    expect(buildPostfixArcadeLevels(base)).toEqual(levels);
    const evalSpec = {
      ...base,
      pluginId: 'prep-stacks-queues-calculate-postfix',
      pattern: 'Postfix evaluation stack',
    };
    const treeSpec = {
      ...base,
      pluginId: 'prep-design-design-an-expression-tree-with-evaluate-function',
      pattern: 'Postfix stack to expression tree',
    };
    expect(buildPostfixArcadeLevels(evalSpec).every((level) => level.mode === 'evaluate')).toBe(
      true,
    );
    expect(buildPostfixArcadeLevels(treeSpec).every((level) => level.mode === 'tree')).toBe(true);
    // Evaluate boards keep the mental arithmetic honest: every division is exact and small.
    const evalLevels = buildPostfixArcadeLevels(evalSpec);
    for (const level of evalLevels) {
      const root = referenceResult(level);
      expect(root.value).not.toBeNull();
      expect(Math.abs(root.value!)).toBeLessThanOrEqual(99);
    }
    // Rung 1 declares operand order as its law, so its one operator has to be
    // one a swap would break: 5 1 + could not show what 5 3 - shows.
    for (const built of [evalLevels, buildPostfixArcadeLevels(treeSpec)]) {
      const first = built[0]!;
      expect(first.tokens, first.mode).toHaveLength(3);
      expect(['-', '/'], first.mode).toContain(first.tokens[2]);
    }
    // The operator applyOp has to special-case is drilled, not left to chance.
    expect(evalLevels.some((level) => level.tokens.includes('/'))).toBe(true);
    // Rung 1 asks for one operator, and the objective says so in the singular.
    expect(evalLevels[0]!.objective).toContain('the single operator');
    expect(evalLevels[1]!.objective).toContain('each of the 2 operators');
  });
});
