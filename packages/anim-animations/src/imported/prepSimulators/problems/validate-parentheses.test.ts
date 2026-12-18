import { describe, expect, it } from 'vitest';
import { PREP_DATA } from '../../prepManifest';
import { loadPrepSimulator } from '../runtime';
import { simulator } from './validate-parentheses';

describe('validate-parentheses stack walk', () => {
  it('attaches the authored simulator instead of the mnemonic scene', async () => {
    const problem = PREP_DATA.find(
      (entry) => entry.id === 'prep-stacks-queues-validate-parentheses',
    );
    expect(problem).toBeDefined();
    const loaded = await loadPrepSimulator(problem!);
    expect(loaded?.inputs.map((input) => input.id)).toEqual(['vp1', 'vp2', 'vp3', 'vp4']);
    expect(loaded?.record({ str: '([{}])' }).map((frame) => frame.move.type)).toEqual([
      'INIT',
      'PUSH',
      'PUSH',
      'PUSH',
      'POP',
      'POP',
      'POP',
      'DONE',
    ]);
  });

  it('pushes openers keyed by input index and pops a matching closer', () => {
    const frames = simulator.record({ str: '([{}])' });
    const afterOpenBrace = frames.find(
      (frame) => frame.move.type === 'PUSH' && frame.state.i === 2,
    );
    expect(afterOpenBrace?.state.stack).toEqual(['(', '[', '{']);
    expect(afterOpenBrace?.state.openAt).toEqual([0, 1, 2]);

    const afterCloseBrace = frames.find(
      (frame) => frame.move.type === 'POP' && frame.state.i === 3,
    );
    expect(afterCloseBrace?.state.stack).toEqual(['(', '[']);
    expect(afterCloseBrace?.state.openAt).toEqual([0, 1]);
    expect(afterCloseBrace?.state.matchAt).toBe(2);

    const done = frames[frames.length - 1]!;
    expect(done.move.type).toBe('DONE');
    expect(done.state.stack).toEqual([]);
    expect(done.state.result).toBe(true);
    expect(simulator.verdict?.(frames)).toEqual({ ok: true, label: 'true' });
  });

  it('fails on a closer that does not match the top without popping', () => {
    const frames = simulator.record({ str: '([)]' });
    const fail = frames[frames.length - 1]!;
    expect(fail.move.type).toBe('FAIL');
    expect(fail.state.stack).toEqual(['(', '[']);
    expect(fail.state.openAt).toEqual([0, 1]);
    expect(fail.state.matchAt).toBe(1);
    expect(fail.state.result).toBe(false);
    expect(simulator.verdict?.(frames)).toMatchObject({ ok: false, label: 'false' });
  });
});
