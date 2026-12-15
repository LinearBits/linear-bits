import { describe, expect, it, vi } from 'vitest';
import { AsyncLruCache } from './asyncLruCache';

describe('AsyncLruCache', () => {
  it('deduplicates in-flight work and keeps the resolved value', async () => {
    let resolve!: (value: string) => void;
    const load = vi.fn(() => new Promise<string>((done) => (resolve = done)));
    const cache = new AsyncLruCache<string, string>();

    const first = cache.getOrLoad('a', load);
    const second = cache.getOrLoad('a', load);
    expect(first).toBe(second);
    resolve('value');
    await expect(first).resolves.toBe('value');
    await expect(cache.getOrLoad('a', load)).resolves.toBe('value');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('evicts least-recently-used resolved entries while retaining pending work', async () => {
    const cache = new AsyncLruCache<string, string>({ maxResolved: 2 });
    const loads = new Map<string, number>();
    const load = (key: string) => {
      loads.set(key, (loads.get(key) ?? 0) + 1);
      return Promise.resolve(key);
    };

    await cache.getOrLoad('a', () => load('a'));
    await cache.getOrLoad('b', () => load('b'));
    await cache.getOrLoad('a', () => load('a'));
    await cache.getOrLoad('c', () => load('c'));
    await cache.getOrLoad('b', () => load('b'));

    expect(loads.get('a')).toBe(1);
    expect(loads.get('b')).toBe(2);
    expect(cache.size).toBe(2);
  });

  it('expires values on access and drops rejected or unwanted resolutions', async () => {
    let now = 0;
    const cache = new AsyncLruCache<string, string | null>({
      ttlMs: 100,
      now: () => now,
      keep: (value) => value != null,
    });
    const load = vi
      .fn<() => Promise<string | null>>()
      .mockResolvedValueOnce('old')
      .mockResolvedValueOnce('fresh')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('after-null');

    await cache.getOrLoad('ttl', load);
    now = 100;
    await expect(cache.getOrLoad('ttl', load)).resolves.toBe('fresh');
    await expect(cache.getOrLoad('miss', load)).resolves.toBeNull();
    await expect(cache.getOrLoad('miss', load)).resolves.toBe('after-null');
    await expect(
      cache.getOrLoad('reject', () => Promise.reject(new Error('offline'))),
    ).rejects.toThrow('offline');
    expect(cache.size).toBe(2);
  });

  it('defaults to 32 resolved entries and a ten-minute TTL', async () => {
    let now = 0;
    const cache = new AsyncLruCache<number, number>({ now: () => now });
    for (let id = 0; id < 33; id++) await cache.getOrLoad(id, () => Promise.resolve(id));
    expect(cache.size).toBe(32);

    now = 10 * 60 * 1_000;
    expect(cache.size).toBe(0);
  });

  it('safely handles non-finite options fallback', async () => {
    const cache = new AsyncLruCache<number, number>({
      maxResolved: Number.NaN,
      ttlMs: Number.NaN,
    });
    await cache.getOrLoad(1, () => Promise.resolve(1));
    expect(cache.size).toBe(1);
  });
});
