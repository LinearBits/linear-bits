import { describe, expect, it } from 'vitest';
import {
  buildFreeTierCopy,
  categoryPhrase,
  freeProblemCount,
  freeTierCopy,
  FREE_PROBLEM_COUNT_FALLBACK,
} from './freeTierCopy';

describe('freeTierCopy', () => {
  const categories = {
    difficulties: ['Easy'],
    courseTitles: ['System Design', 'Go (Micro)', 'Java (Micro)', 'Python (Micro)'],
  };

  it.each([false, true])(
    'keeps public learning free and account saving on Pro when legacy policy is %s',
    (enabled) => {
      const copy = freeTierCopy(enabled, categories);
      expect(copy).toEqual(freeTierCopy());
      for (const line of Object.values(copy)) {
        expect(line).not.toMatch(/token|unlock/i);
        // Saving learning to an account is Pro (20261122070000_saved_learning_requires_pro).
        expect(line).not.toMatch(/sign in free to save|free accounts? (can )?saves?/i);
        expect(line).not.toMatch(/\b20 (free|core) problems|premium (problems|content)/i);
      }
      expect(copy.freeBlurb).toMatch(
        /^The full problem library with lessons and Memory Rooms.*reference solutions in every language, Doodles, Code Insights, Similarity, and practice saved in this browser/,
      );
      expect(copy.proBlurb).toMatch(
        /^Pro saves your progress, notes, and plans to your account on every device/,
      );
      expect(copy.proBlurb).toMatch(/AI coaching and solution review/);
      expect(copy.faqAnswer).toContain(
        'Your progress stays in this browser. A free account keeps your bookmarks and tags.',
      );
      expect(copy.faqAnswer).toContain('one live Canvas board');
      expect(copy.heroLede).toMatch(
        /^The full problem library with lessons and Memory Rooms\. Pro saves your progress/,
      );
      expect(copy.profileLede).toMatch(
        /bookmarks and tags\. Pro saves your progress, notes, and plans/,
      );
      for (const value of Object.values(copy)) expect(value.length).toBeGreaterThan(0);
    },
  );

  it('reads as a sentence with one chapter and with several', () => {
    expect(categoryPhrase({ difficulties: [], courseTitles: ['System Design'] })).toBe(
      'the whole System Design chapter',
    );
    expect(categoryPhrase({ difficulties: ['Easy', 'Medium'], courseTitles: [] })).toBe(
      'every Easy and Medium problem in every chapter',
    );
    expect(categoryPhrase(categories)).toBe(
      'every Easy problem in every chapter and the whole System Design, Go (Micro), Java (Micro) and Python (Micro) chapters',
    );
  });

  it('uses the billing catalog periods in paid run copy', () => {
    const copy = buildFreeTierCopy(
      90,
      { limit: 40, period: 'week' },
      { limit: 10, period: 'month' },
    );
    expect(copy.proBlurb).toContain('40 hosted runs a week and 10 debug traces a month');
    expect(copy.proBlurb).not.toContain('daily');
    expect(copy.faqAnswer).toContain('A free account keeps your bookmarks and tags');
    const daily = buildFreeTierCopy(
      90,
      { limit: 500, period: 'day' },
      { limit: 200, period: 'day' },
    );
    expect(daily.proBlurb).toContain('500 hosted runs and 200 debug traces a day');
    expect(buildFreeTierCopy(90, null, null).proBlurb).not.toMatch(/runs|traces/);
  });

  it('names the free hosted-run taste only from a non-zero catalog allowance', () => {
    const taste = buildFreeTierCopy(90, null, null, null, { limit: 3, period: 'day' });
    expect(taste.freeBlurb).toContain('with 3 hosted runs a day and one live Canvas board');
    expect(taste.faqAnswer).toContain('3 hosted runs a day, one live Canvas board');
    const none = buildFreeTierCopy(90, null, null, null, { limit: 0, period: 'day' });
    expect(none.freeBlurb).toContain('saved in this browser, with one live Canvas board.');
    expect(none.freeBlurb).not.toMatch(/hosted runs?/);
  });

  it('names the full library when every live problem is free', () => {
    const open = buildFreeTierCopy(391, null, null, 391);
    expect(open.freeBlurb).toMatch(/^The full problem library/);
    expect(open.proBlurb).not.toMatch(/problem library/);
    const customized = buildFreeTierCopy(60, null, null, 391);
    expect(customized.freeBlurb).toMatch(/^60 free Easy problems/);
    expect(customized.proBlurb).toMatch(/^Pro opens every Medium and Hard problem,/);
    const defaultCopy = buildFreeTierCopy(FREE_PROBLEM_COUNT_FALLBACK, null, null);
    expect(defaultCopy.freeBlurb).toMatch(/^The full problem library/);
    expect(defaultCopy.proBlurb).toMatch(/^Pro saves your progress,/);
  });

  it('keeps the build-time copy free of quota numbers', () => {
    expect(freeTierCopy().proBlurb).not.toMatch(/\d+ (daily )?(runs|debug traces)/);
    expect(freeTierCopy().faqAnswer).not.toMatch(/\d+ (daily )?(runs|debug traces)/);
  });

  it('counts the problems outside the Pro library', () => {
    const items = [
      { id: 'a', kind: 'problem', accessTier: 'free' },
      { id: 'b', kind: 'problem', accessTier: 'pro' },
      { id: 'c', kind: 'reading' },
    ] as unknown as Parameters<typeof freeProblemCount>[0]['items'];
    expect(freeProblemCount({ items })).toBe(1);
    expect(freeProblemCount({ items: [] })).toBe(FREE_PROBLEM_COUNT_FALLBACK);
  });

  it('uses the public library fallback for unstamped boot samples', () => {
    // The 24-step offline sample is smaller than the full public library.
    const items = [
      ...Array.from({ length: 19 }, (_, index) => ({ id: `free-${index}`, kind: 'problem' })),
      { id: 'edit-distance', kind: 'problem', pluginId: 'imp-61-edit-distance' },
      { id: 'topological-sort', kind: 'problem', pluginId: 'imp-0-08-topological-sort-with-dfs' },
      { id: 'powx-n-core', kind: 'problem', pluginId: 'prep-math-powx-n' },
      {
        id: 'file-line-iterator-core',
        kind: 'problem',
        pluginId: 'prep-streams-io-file-line-iterator',
      },
      {
        id: 'department-salaries-core',
        kind: 'problem',
        pluginId: 'prep-database-department-top-three-salaries',
      },
    ] as unknown as Parameters<typeof freeProblemCount>[0]['items'];
    expect(freeProblemCount({ items })).toBe(FREE_PROBLEM_COUNT_FALLBACK);
  });

  it('counts a problem placed in two courses once', () => {
    const items = [
      { id: 'a1', kind: 'problem', pluginId: 'two-sum', accessTier: 'free' },
      { id: 'a2', kind: 'problem', pluginId: 'two-sum', accessTier: 'free' },
      { id: 'b', kind: 'problem', pluginId: '', accessTier: 'free' },
      { id: 'c', kind: 'problem', pluginId: '', accessTier: 'free' },
    ] as unknown as Parameters<typeof freeProblemCount>[0]['items'];
    expect(freeProblemCount({ items })).toBe(3);
  });
});
