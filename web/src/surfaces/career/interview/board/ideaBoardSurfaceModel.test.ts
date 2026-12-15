import { describe, expect, it } from 'vitest';
import { cardResetPatch } from './ideaBoardSurfaceModel';

describe('board surface model', () => {
  it("resets a broken card's settings but not its owner, lock, pin, code lock or hint/reference gate", () => {
    expect(
      cardResetPatch({
        owner: 'guest-1',
        lock: true,
        pin: 1700000000000,
        reference: true,
        problem: 'two-sum',
        locked: true,
        blind: true,
        sysElements: '[{"bad":1}]',
        tone: 'warm',
      }),
    ).toEqual({ sysElements: null, tone: null });
    // A guest's own card: no `owner` in the patch, so the write is not refused.
    expect(cardResetPatch({ owner: 'guest-1' })).toEqual({});
  });
});
