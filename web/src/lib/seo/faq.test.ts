/**
 * The site FAQ is quoted verbatim by answer engines, so a claim that drifts away
 * from the product is not a copy nit — it is a wrong answer served under the
 * site's name. These tests pin the claims that can go stale to the real catalog.
 */
import { describe, expect, it } from 'vitest';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { COVERED_TOPICS, HOME_FAQ } from './faq';
import { LEARNING_ACCESS_CLAIM } from './site';

describe('COVERED_TOPICS', () => {
  const courseTitles = new Set(
    authoringCatalog.courses.map((course) => course.title.trim().toLowerCase()),
  );

  it('names only courses that exist in the catalog', () => {
    for (const topic of COVERED_TOPICS) {
      expect(courseTitles.has(topic.toLowerCase()), `no course titled "${topic}"`).toBe(true);
    }
  });

  it('lists no topic twice', () => {
    expect(new Set(COVERED_TOPICS).size).toBe(COVERED_TOPICS.length);
  });
});

describe('HOME_FAQ', () => {
  it('does not promise a room for every problem', () => {
    // Rooms cover a subset of the catalog; answer engines quote this verbatim.
    for (const entry of HOME_FAQ) {
      expect(entry.answer).not.toMatch(/every\s+problem\s+(gets|has)\s+a\s+room/i);
    }
  });

  it('asks a distinct question per entry', () => {
    const questions = HOME_FAQ.map((entry) => entry.question);
    expect(new Set(questions).size).toBe(questions.length);
  });

  it('answers in complete sentences that stand alone when quoted', () => {
    for (const entry of HOME_FAQ) {
      expect(entry.question.endsWith('?'), entry.question).toBe(true);
      expect(entry.answer.trim().endsWith('.'), entry.question).toBe(true);
      // A quoted fragment starting with "It"/"This"/"We" needs the page around
      // it to make sense, which is exactly what an answer engine strips away.
      expect(entry.answer.trimStart()).not.toMatch(/^(It|This|That|These|They|We)\b/);
    }
  });

  it('quotes no prices — those live next to the billing catalog', () => {
    for (const entry of HOME_FAQ) expect(entry.answer).not.toMatch(/\$\d/);
  });

  it('covers the questions a first-time visitor asks', () => {
    const joined = HOME_FAQ.map((entry) => entry.question.toLowerCase()).join(' ');
    for (const probe of ['what is', 'free', 'topics', 'languages', 'pro']) {
      expect(joined, `no question covers "${probe}"`).toContain(probe);
    }
  });

  it('answers the free question with the current public access policy', () => {
    const free = HOME_FAQ.find((entry) => entry.question.toLowerCase().includes('free'));
    expect(free).toBeDefined();
    expect(free!.answer).toBe(LEARNING_ACCESS_CLAIM);
    expect(free!.answer).toContain(
      'Every problem, lesson, reference solution in every language, Memory Room',
    );
    expect(free!.answer).toContain(
      'Doodle, Code Insight, and recall practice session is free with an account',
    );
    expect(free!.answer).toContain('progress saved in this browser');
    expect(free!.answer).toContain('Pro saves your learning to your account on every device');
    expect(free!.answer).toContain('hosted code execution, verified submissions, debug traces');
    // Static copy names no count; the live pages render it from the catalog.
    expect(free!.answer).not.toMatch(/\d/);
  });

  it('sells account-saved learning and hosted tools as Pro, and keeps Free learning in the browser', () => {
    const pro = HOME_FAQ.find((entry) => entry.question === 'What does Pro add?');
    expect(pro).toBeDefined();
    expect(pro!.answer).toMatch(
      /^Pro saves your progress, notes, drafts, plans, and review history/,
    );
    expect(pro!.answer).toContain('hosted code runs with verified submissions and debug traces');
    expect(pro!.answer).toContain('more live Canvas boards and guest seats');
    expect(pro!.answer).toContain('learning is saved in this browser');
    expect(pro!.answer).toContain('a free account keeps your bookmarks and tags');
    expect(pro!.answer).not.toMatch(/free account saves your (?:notes|progress)/i);
    expect(pro!.answer).not.toContain('token');
    expect(pro!.answer).not.toMatch(/\d/);
  });

  it('never sells a free-plan grant as a Pro feature', () => {
    // Migration 240 moved memorization and printable packs onto the free plan.
    for (const entry of HOME_FAQ) {
      expect(entry.answer, entry.question).not.toMatch(/Pro[^.]*\b(printable|memoriz)/i);
    }
  });
});
