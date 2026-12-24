import { describe, expect, it, vi } from 'vitest';
import { RESET_CONFIRM_PROMPT, resetNeedsConfirm, resetWhenConfirmed } from './resetConfirm';

describe('resetNeedsConfirm', () => {
  it('asks only past three lines', () => {
    expect(resetNeedsConfirm(1)).toBe(false);
    expect(resetNeedsConfirm(3)).toBe(false);
    expect(resetNeedsConfirm(4)).toBe(true);
    expect(resetNeedsConfirm(40)).toBe(true);
  });
});

describe('resetWhenConfirmed', () => {
  it('resets a short draft at once, without asking', () => {
    const [ask, reset] = [vi.fn(async () => false), vi.fn()];
    void resetWhenConfirmed(2, reset, ask);
    expect(reset).toHaveBeenCalledOnce();
    expect(ask).not.toHaveBeenCalled();
  });

  it('keeps a long draft unless the learner confirms', async () => {
    const [decline, reset] = [vi.fn(async () => false), vi.fn()];
    await resetWhenConfirmed(40, reset, decline);
    expect(decline).toHaveBeenCalledWith(
      expect.objectContaining({ title: RESET_CONFIRM_PROMPT, confirmLabel: 'Reset code' }),
    );
    expect(reset).not.toHaveBeenCalled();
    await resetWhenConfirmed(40, reset, async () => true);
    expect(reset).toHaveBeenCalledOnce();
  });
});
