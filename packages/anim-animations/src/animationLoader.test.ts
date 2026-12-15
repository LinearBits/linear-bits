import type { ProblemPlugin } from '@linear-anim/runtime';
import { describe, expect, it, vi } from 'vitest';
import { createAnimationLoader } from './animationLoader';

const plugin = (id: string) => ({ meta: { id } }) as ProblemPlugin<any, any>;

describe('animation loader', () => {
  it('coalesces by generation and ignores an obsolete completion after the replacement', async () => {
    let finish!: (value: ProblemPlugin<any, any>) => void;
    const previous = new Promise<ProblemPlugin<any, any>>((resolve) => {
      finish = resolve;
    });
    const fresh = plugin('fresh');
    const read = vi.fn(async (_id: string) => fresh).mockReturnValueOnce(previous);
    const loader = createAnimationLoader(read);
    const first = loader.load('a');
    expect(loader.load('a')).toBe(first);
    loader.invalidate('a');
    expect(await loader.load('a')).toBe(fresh);
    finish(plugin('old'));
    await first;
    expect(await loader.load('a')).toBe(fresh);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('keeps the replacement pending when the invalidated request rejects', async () => {
    let fail!: (error: Error) => void;
    let finish!: (value: ProblemPlugin<any, any>) => void;
    const read = vi
      .fn(async (_id: string) => plugin('retry'))
      .mockReturnValueOnce(
        new Promise((_resolve, reject) => {
          fail = reject;
        }),
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
    const loader = createAnimationLoader(read);
    const stale = loader.load('a');
    loader.invalidate();
    const pending = loader.load('a');
    fail(new Error('obsolete'));
    await expect(stale).rejects.toThrow('obsolete');
    expect(loader.load('a')).toBe(pending);
    finish(plugin('current'));
    await pending;
    read.mockRejectedValueOnce(new Error('missing'));
    await expect(loader.load('b')).rejects.toThrow('missing');
    expect((await loader.load('b'))?.meta.id).toBe('retry');
  });

  it('promotes a hit, evicts the least recent of nine and isolates separate loaders', async () => {
    const read = vi.fn(async (id: string) => plugin(id));
    const one = createAnimationLoader(read);
    const two = createAnimationLoader(read);
    for (let i = 0; i < 8; i++) await one.load(String(i));
    const zero = await one.load('0');
    await one.load('8');
    expect(await one.load('0')).toBe(zero);
    expect(read).toHaveBeenCalledTimes(9);
    await one.load('1');
    expect(read).toHaveBeenCalledTimes(10);
    expect(await two.load('0')).not.toBe(zero);
    two.invalidate();
    expect(await one.load('0')).toBe(zero);
    expect(read).toHaveBeenCalledTimes(11);
  });
});
