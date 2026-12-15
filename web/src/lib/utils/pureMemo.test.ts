import { describe, expect, it, vi } from 'vitest';
import { memoizeByObject, memoizePure, once } from './pureMemo';

describe('pure memo helpers', () => {
  it('derives each primitive key once and evicts the oldest past the limit', () => {
    const derive = vi.fn((key: string) => key.toUpperCase());
    const upper = memoizePure(derive, 2);
    expect(upper('a')).toBe('A');
    expect(upper('a')).toBe('A');
    upper('b');
    upper('c');
    expect(derive).toHaveBeenCalledTimes(3);
    upper('a');
    expect(derive).toHaveBeenCalledTimes(4);
  });

  it('keeps an undefined result instead of deriving it again', () => {
    const derive = vi.fn((_key: number) => undefined);
    const memo = memoizePure(derive);
    memo(1);
    memo(1);
    expect(derive).toHaveBeenCalledTimes(1);
  });

  it('derives once per key object', () => {
    const derive = vi.fn((items: readonly number[]) => items.length);
    const size = memoizeByObject(derive);
    const list = [1, 2];
    expect(size(list)).toBe(2);
    expect(size(list)).toBe(2);
    expect(size([1, 2])).toBe(2);
    expect(derive).toHaveBeenCalledTimes(2);
  });

  it('runs a probe once', () => {
    const probe = vi.fn(() => false);
    const available = once(probe);
    expect(available()).toBe(false);
    expect(available()).toBe(false);
    expect(probe).toHaveBeenCalledTimes(1);
  });
});
