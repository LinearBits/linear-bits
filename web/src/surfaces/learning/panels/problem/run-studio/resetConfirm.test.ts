import { describe, expect, it, vi } from 'vitest';
import { confirmCodeReset, RESET_CONFIRM_PROMPT, resetNeedsConfirm } from './resetConfirm';

describe('resetNeedsConfirm', () => {
  it('asks only past three lines', () => {
    expect(resetNeedsConfirm(1)).toBe(false);
    expect(resetNeedsConfirm(3)).toBe(false);
    expect(resetNeedsConfirm(4)).toBe(true);
    expect(resetNeedsConfirm(40)).toBe(true);
  });
});

describe('confirmCodeReset', () => {
  it('resets a short draft without asking', () => {
    const ask = vi.fn(() => false);
    expect(confirmCodeReset(2, ask)).toBe(true);
    expect(ask).not.toHaveBeenCalled();
  });

  it('keeps a long draft unless the learner confirms', () => {
    const decline = vi.fn(() => false);
    expect(confirmCodeReset(40, decline)).toBe(false);
    expect(decline).toHaveBeenCalledWith(RESET_CONFIRM_PROMPT);
    expect(confirmCodeReset(40, () => true)).toBe(true);
  });
});
