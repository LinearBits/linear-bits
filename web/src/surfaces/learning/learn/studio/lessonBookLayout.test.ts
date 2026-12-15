import { describe, expect, it } from 'vitest';
import { BOOK_PAGE_LESSON_IDS, lessonHostsCatalogPagerOnBook } from './lessonBookLayout';

describe('lessonHostsCatalogPagerOnBook', () => {
  it('is true for notebook-skin micro coding lessons', () => {
    expect(
      lessonHostsCatalogPagerOnBook({
        id: 'go-tiny-program-shape-output',
        kind: 'reading',
        courseId: 'golang-tiny',
      }),
    ).toBe(true);
  });

  it('is true for compact book-page algorithm lessons', () => {
    for (const id of BOOK_PAGE_LESSON_IDS) {
      expect(lessonHostsCatalogPagerOnBook({ id, kind: 'reading' })).toBe(true);
    }
  });

  it('is true for every lesson book, including course-pack lessons', () => {
    for (const id of ['lesson-arrays', 'ext-math-limits-intuition']) {
      expect(lessonHostsCatalogPagerOnBook({ id, kind: 'reading', courseId: 'algorithms' })).toBe(
        true,
      );
    }
  });

  it('is false for non-readings', () => {
    expect(
      lessonHostsCatalogPagerOnBook({
        id: 'two-sum',
        kind: 'problem',
        courseId: 'algorithms',
      }),
    ).toBe(false);
    expect(lessonHostsCatalogPagerOnBook(undefined)).toBe(false);
  });
});
