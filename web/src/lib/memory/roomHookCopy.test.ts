import { describe, expect, it } from 'vitest';
import type { MemoryRoomPayload } from './roomSpec';
import { roomHookLine, withRoomHookCopy } from './roomHookCopy';

describe('roomHookLine', () => {
  it('puts the three authored styles into one: sentence case, no trailing period', () => {
    expect(roomHookLine('sum too big, right steps in')).toBe('Sum too big, right steps in');
    expect(roomHookLine('Ends match, step both inward')).toBe('Ends match, step both inward');
    expect(roomHookLine('Deep first, or level first.')).toBe('Deep first, or level first');
  });

  it('keeps a code word, a question, an ellipsis and inner capitals as written', () => {
    expect(roomHookLine('dp[i] reads two cells back.')).toBe('dp[i] reads two cells back');
    expect(roomHookLine('lo meets hi')).toBe('lo meets hi');
    expect(roomHookLine('i walks, j writes')).toBe('i walks, j writes');
    expect(roomHookLine('Which side is heavier?')).toBe('Which side is heavier?');
    expect(roomHookLine('keep shrinking...')).toBe('Keep shrinking...');
    expect(roomHookLine('  push  BFS   frontier. ')).toBe('Push BFS frontier');
  });

  it('passes an absent hook through', () => {
    expect(roomHookLine(undefined)).toBeUndefined();
    expect(roomHookLine('')).toBe('');
  });
});

describe('withRoomHookCopy', () => {
  const payload = (turn: string) =>
    ({
      itemId: 'two-sum-sorted',
      spec: { id: 'two-sum-sorted', turn },
      summary: { id: 'two-sum-sorted', turn },
      referencedLexicon: {},
    }) as unknown as MemoryRoomPayload;

  it('normalizes the summary and spec hook together', () => {
    const next = withRoomHookCopy(payload('sum too big, right steps in'));
    expect(next.summary.turn).toBe('Sum too big, right steps in');
    expect(next.spec.turn).toBe('Sum too big, right steps in');
  });

  it('returns the same payload when the hook is already in house style', () => {
    const ready = payload('Ends match, step both inward');
    expect(withRoomHookCopy(ready)).toBe(ready);
  });

  it('tolerates a payload without a spec', () => {
    const partial = { itemId: 'x', summary: { turn: 'one move.' } } as unknown as MemoryRoomPayload;
    expect(withRoomHookCopy(partial).summary.turn).toBe('One move');
  });
});
