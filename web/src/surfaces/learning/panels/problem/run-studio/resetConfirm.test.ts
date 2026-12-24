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
  it('resets a short draft without asking', async () => {
    const ask = vi.fn(async () => false);
    await expect(confirmCodeReset(2, ask)).resolves.toBe(true);
    expect(ask).not.toHaveBeenCalled();
  });

  it('keeps a long draft unless the learner confirms', async () => {
    const decline = vi.fn(async () => false);
    await expect(confirmCodeReset(40, decline)).resolves.toBe(false);
    expect(decline).toHaveBeenCalledWith(
      expect.objectContaining({ title: RESET_CONFIRM_PROMPT, confirmLabel: 'Reset code' }),
    );
    await expect(confirmCodeReset(40, async () => true)).resolves.toBe(true);
  });
});
