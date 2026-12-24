// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { adjustmentDismissGuard } from './adjustmentDismissGuard';

const requestConfirm = vi.hoisted(() => vi.fn(async () => false));
vi.mock('@/lib/chrome/confirmDialogStore', () => ({ requestConfirm }));

afterEach(() => vi.clearAllMocks());

describe('closing a balance panel', () => {
  it('closes at once while nothing was entered', () => {
    expect(adjustmentDismissGuard({ busy: false, amount: '10', reason: '  ' })()).toBe(true);
    expect(requestConfirm).not.toHaveBeenCalled();
  });

  it.each([
    { amount: '25', reason: '' },
    { amount: '10', reason: 'goodwill' },
  ])('asks before dropping $amount / "$reason"', async (form) => {
    expect(await adjustmentDismissGuard({ busy: false, ...form })()).toBe(false);
    expect(requestConfirm).toHaveBeenCalledOnce();
  });

  it('stays open while the movement is being sent', () => {
    expect(adjustmentDismissGuard({ busy: true, amount: '10', reason: '' })()).toBe(false);
    expect(requestConfirm).not.toHaveBeenCalled();
  });
});
