import { describe, expect, it } from 'vitest';
import {
  decodeMemoryAlphabetPersonal,
  encodeMemoryAlphabetPersonal,
  isMemoryAlphabetOptionId,
} from './memoryAlphabetPersonal';

describe('personal memory alphabet pictures', () => {
  it('round trips a learner’s own Unicode picture and a family emoji', () => {
    const personal = { name: ' بيت جدتي ', emoji: '👨‍👩‍👧‍👦', why: 'أعرف هذا المكان جيدًا' };
    const encoded = encodeMemoryAlphabetPersonal('a', personal)!;
    expect(encoded).toMatch(/^custom:v1:[A-Za-z0-9_-]+$/);
    expect(decodeMemoryAlphabetPersonal(encoded)).toEqual({
      pegId: 'a',
      ...personal,
      name: 'بيت جدتي',
    });
    expect(isMemoryAlphabetOptionId(encoded)).toBe(true);
  });

  it('keeps existing saved choices valid and refuses corrupt imports', () => {
    expect(isMemoryAlphabetOptionId('n2-tya-twins')).toBe(true);
    for (const value of [
      '',
      null,
      {},
      'custom:v2:abc',
      'custom:v1:***',
      'custom:v1:' + 'a'.repeat(4000),
      '<script>',
    ]) {
      expect(isMemoryAlphabetOptionId(value)).toBe(false);
      expect(decodeMemoryAlphabetPersonal(value)).toBeUndefined();
    }
  });

  it('validates personal names, emoji, peg identity, and content limits', () => {
    const personal = { name: 'Grandma', emoji: '🌻', why: '' };
    expect(encodeMemoryAlphabetPersonal('n0', personal)).toBeTruthy();
    expect(encodeMemoryAlphabetPersonal('__proto__', personal)).toBeUndefined();
    expect(encodeMemoryAlphabetPersonal('a', { ...personal, name: ' ' })).toBeUndefined();
    expect(
      encodeMemoryAlphabetPersonal('a', { ...personal, name: 'x'.repeat(61) }),
    ).toBeUndefined();
    expect(
      encodeMemoryAlphabetPersonal('a', { ...personal, why: 'x'.repeat(241) }),
    ).toBeUndefined();
    expect(encodeMemoryAlphabetPersonal('a', { ...personal, emoji: '<img>' })).toBeUndefined();
  });
});
