import { describe, expect, it, vi } from 'vitest';
import { createVisibleUpdateCheck } from './serviceWorkerUpdateCheck';

describe('createVisibleUpdateCheck', () => {
  it('coalesces visible checks and permits the next check after settlement', async () => {
    let release: () => void = () => undefined;
    const update = vi
      .fn<() => Promise<void>>()
      .mockImplementationOnce(() => new Promise<void>((resolve) => (release = resolve)))
      .mockResolvedValue(undefined);
    const check = createVisibleUpdateCheck(update, () => 'visible');

    const first = check();
    expect(check()).toBe(first);
    expect(update).toHaveBeenCalledOnce();
    release();
    await first;
    await check();
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('does not check while hidden', () => {
    const update = vi.fn(async () => undefined);
    const check = createVisibleUpdateCheck(update, () => 'hidden');
    expect(check()).toBeNull();
    expect(update).not.toHaveBeenCalled();
  });
});
