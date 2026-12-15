import { describe, expect, it } from 'vitest';
import { hasOwn } from './hasOwn';

describe('hasOwn', () => {
  it('works when Object.hasOwn is unavailable in an older browser', () => {
    const nativeHasOwn = Object.hasOwn;
    let own = false;
    let inherited = true;
    Object.defineProperty(Object, 'hasOwn', { configurable: true, value: undefined });
    try {
      const value = Object.create({ inherited: true }) as { own?: boolean };
      value.own = true;
      own = hasOwn(value, 'own');
      inherited = hasOwn(value, 'inherited');
    } finally {
      Object.defineProperty(Object, 'hasOwn', {
        configurable: true,
        value: nativeHasOwn,
        writable: true,
      });
    }

    expect(own).toBe(true);
    expect(inherited).toBe(false);
  });
});
