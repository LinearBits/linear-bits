import { describe, expect, it } from 'vitest';
import { PREP_DATA } from '../../prepManifest';
import { loadPrepSimulator } from '../runtime';
import { simulator } from './design-an-expression-tree-with-evaluate-function';

describe('design-an-expression-tree stack walk', () => {
  it('attaches the authored simulator instead of the mnemonic scene', async () => {
    const problem = PREP_DATA.find(
      (entry) => entry.id === 'prep-design-design-an-expression-tree-with-evaluate-function',
    );
    expect(problem).toBeDefined();
    const loaded = await loadPrepSimulator(problem!);
    expect(loaded?.inputs.map((input) => input.id)).toEqual(['expr1', 'expr2', 'expr3']);
  });

  it('pushes operands and replaces the top two with an operator fragment', () => {
    const frames = simulator.record({ postfix: ['3', '4', '+', '2', '*'] });
    const afterPlus = frames.find((frame) => frame.move.type === 'OP' && frame.state.op === '+');
    expect(afterPlus?.state.stack).toEqual(['(3+4)']);

    const afterStar = frames.find((frame) => frame.move.type === 'OP' && frame.state.op === '*');
    expect(afterStar?.state.stack).toEqual(['((3+4)*2)']);

    const done = frames[frames.length - 1]!;
    expect(done.state.result).toBe(14);
  });
});
