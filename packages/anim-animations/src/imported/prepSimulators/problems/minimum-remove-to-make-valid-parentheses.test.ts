import { describe, expect, it } from 'vitest';
import { PREP_DATA } from '../../prepManifest';
import { loadPrepSimulator } from '../runtime';
import { simulator } from './minimum-remove-to-make-valid-parentheses';

describe('minimum-remove-to-make-valid-parentheses stack walk', () => {
  it('attaches the authored simulator instead of the mnemonic scene', async () => {
    const problem = PREP_DATA.find(
      (entry) => entry.id === 'prep-strings-minimum-remove-to-make-valid-parentheses',
    );
    expect(problem).toBeDefined();
    const loaded = await loadPrepSimulator(problem!);
    expect(loaded?.inputs.map((input) => input.id)).toEqual(['mr1', 'mr2', 'mr3']);
  });

  it('pushes opener indices and pops a matching closer without dropping it', () => {
    const frames = simulator.record({ s: 'a)b(c)d' });
    const pushOpen = frames.find((frame) => frame.move.type === 'PUSH' && frame.state.i === 3);
    expect(pushOpen?.state.stack).toEqual([3]);

    const match = frames.find((frame) => frame.move.type === 'MATCH' && frame.state.i === 5);
    expect(match?.state.stack).toEqual([]);
    expect(match?.state.removed).toEqual([1]);

    const done = frames[frames.length - 1]!;
    expect(done.move.type).toBe('DONE');
    expect(done.state.result).toBe('ab(c)d');
  });

  it('drops a closer when the stack is empty and leaves leftover opens marked', () => {
    const frames = simulator.record({ s: 'a)b(c' });
    const drop = frames.find((frame) => frame.move.type === 'DROP' && frame.state.i === 1);
    expect(drop?.state.stack).toEqual([]);
    expect(drop?.state.removed).toEqual([1]);

    const done = frames[frames.length - 1]!;
    expect(done.state.removed).toEqual([1, 3]);
    expect(done.state.result).toBe('abc');
  });
});
