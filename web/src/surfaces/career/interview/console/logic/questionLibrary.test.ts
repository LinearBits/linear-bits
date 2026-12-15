import { describe, it, expect } from 'vitest';
import { QUESTION_LIBRARY, searchLibrary, type LibraryQuestion } from './questionLibrary';

const CATEGORIES = ['general', 'technical', 'behavioral', 'system-design', 'coding'] as const;
const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
const FOCUSES = ['coding', 'system-design', 'behavioral', 'general'] as const;

describe('QUESTION_LIBRARY', () => {
  it('has at least 36 entries', () => {
    expect(QUESTION_LIBRARY.length).toBeGreaterThanOrEqual(36);
  });

  it('has unique, non-empty kebab-case ids', () => {
    const ids = QUESTION_LIBRARY.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it('has non-empty text and at least one tag per entry', () => {
    for (const q of QUESTION_LIBRARY) {
      expect(q.text.length).toBeGreaterThan(0);
      expect(q.tags.length).toBeGreaterThan(0);
    }
  });

  it('spans every category, difficulty, and focus', () => {
    for (const c of CATEGORIES) {
      expect(QUESTION_LIBRARY.some((q) => q.category === c)).toBe(true);
    }
    for (const d of DIFFICULTIES) {
      expect(QUESTION_LIBRARY.some((q) => q.difficulty === d)).toBe(true);
    }
    for (const f of FOCUSES) {
      expect(QUESTION_LIBRARY.some((q) => q.focus === f)).toBe(true);
    }
  });
});

describe('searchLibrary', () => {
  it('returns all questions with no filter', () => {
    expect(searchLibrary()).toHaveLength(QUESTION_LIBRARY.length);
    expect(searchLibrary({})).toHaveLength(QUESTION_LIBRARY.length);
  });

  it('matches query case-insensitively on text', () => {
    const upper = searchLibrary({ query: 'LINKED LIST' });
    const lower = searchLibrary({ query: 'linked list' });
    expect(upper).toEqual(lower);
    expect(upper.length).toBeGreaterThan(0);
    expect(upper.every((q) => q.text.toLowerCase().includes('linked list'))).toBe(true);
  });

  it('matches query on tags', () => {
    const results = searchLibrary({ query: 'topological-sort' });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((q: LibraryQuestion) => q.tags.includes('topological-sort'))).toBe(true);
  });

  it('returns [] for an unknown query', () => {
    expect(searchLibrary({ query: 'zzz-nonexistent-term-qqq' })).toEqual([]);
  });

  it('filters by category', () => {
    const results = searchLibrary({ category: 'behavioral' });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((q) => q.category === 'behavioral')).toBe(true);
  });

  it('composes category, difficulty, and focus filters', () => {
    const results = searchLibrary({
      category: 'coding',
      difficulty: 'hard',
      focus: 'coding',
    });
    expect(results.length).toBeGreaterThan(0);
    expect(
      results.every(
        (q) => q.category === 'coding' && q.difficulty === 'hard' && q.focus === 'coding',
      ),
    ).toBe(true);
  });

  it('composes a query with structured filters', () => {
    const results = searchLibrary({
      query: 'design',
      category: 'system-design',
      difficulty: 'medium',
    });
    expect(results.length).toBeGreaterThan(0);
    expect(
      results.every(
        (q) =>
          q.category === 'system-design' &&
          q.difficulty === 'medium' &&
          `${q.text} ${q.tags.join(' ')}`.toLowerCase().includes('design'),
      ),
    ).toBe(true);
  });

  it("treats 'all' sentinels as no filter", () => {
    expect(searchLibrary({ category: 'all', difficulty: 'all', focus: 'all' })).toHaveLength(
      QUESTION_LIBRARY.length,
    );
  });
});
