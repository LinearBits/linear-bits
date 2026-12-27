import { describe, expect, it } from 'vitest';
import { fitsShape, payloadShape } from './payloadShape';

const SHAPE = payloadShape([
  { title: 'Sprint', days: 14, columns: [{ name: 'To do', cards: ['Plan'] }], owner: null },
  { title: 'Launch', days: 30, columns: [{ name: 'Now', cards: [], color: 'blue' }], notes: 'x' },
]);

describe('fitsShape', () => {
  it('takes what the surface itself would save', () => {
    expect(fitsShape(SHAPE, { title: 'Mine', days: '7', columns: [] })).toBe(true);
    expect(fitsShape(SHAPE, { title: null, columns: [{ name: 'A', cards: ['b'] }] })).toBe(true);
    expect(fitsShape(SHAPE, { title: '', days: 1, columns: [], extra: { any: 'thing' } })).toBe(
      true,
    );
  });

  it('refuses a payload the page would break on', () => {
    for (const bad of [
      null,
      'text',
      [],
      { title: 'No columns' },
      { title: 'A', columns: 'To do' },
      { title: { en: 'A' }, columns: [] },
      { title: 'A', columns: [null] },
      { title: 'A', columns: [{ name: 'A' }] },
      { title: 'A', columns: [{ name: 'A', cards: [{}] }] },
    ]) {
      expect(fitsShape(SHAPE, bad), JSON.stringify(bad)).toBe(false);
    }
  });

  it('takes one that keeps only some parts, where the surface saves those', () => {
    expect(fitsShape(SHAPE, { title: 'Mine' }, true)).toBe(true);
    expect(fitsShape(SHAPE, { title: 'Mine', columns: 'To do' }, true)).toBe(false);
    expect(fitsShape(SHAPE, { columns: [{ name: 'A' }] }, true)).toBe(false);
  });

  it('has nothing to say about a surface that ships no templates', () => {
    expect(fitsShape(payloadShape([]), { any: ['thing'] })).toBe(true);
  });
});
