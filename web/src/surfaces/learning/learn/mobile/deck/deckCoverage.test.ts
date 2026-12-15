import { describe, it, expect, vi } from 'vitest';
import { authoringCatalog as catalog } from '@/plugins/authoringCatalog.testSupport';
import { deckSummary } from './deckModel';

vi.mock('@/platform/api/contentApi', () => ({
  pullContentProblem: () => Promise.resolve(null),
  pullContentItemResult: () =>
    Promise.resolve({ ok: false, status: 503, error: 'Content API unavailable' }),
}));

/** Dev report: mobile deck coverage per topic (run via `node scripts/check-mobile-decks.mjs`). */
describe('mobile deck coverage report', () => {
  it('prints memorize / quiz / rebuild counts per topic', async () => {
    const rows: string[] = [];

    for (const course of catalog.courses) {
      for (const topic of course.topics) {
        const s = await deckSummary(topic);
        if (s.problems === 0) continue;
        const label =
          s.totalQuiz === 0 && s.withReassemble === 0
            ? 'memorize-only'
            : s.totalQuiz > 0 && s.withReassemble > 0
              ? 'full'
              : s.totalQuiz > 0
                ? '+quiz'
                : '+rebuild';
        rows.push(
          `${course.title} / ${topic.title}: ${s.problems} problems, ${s.totalQuiz} quiz, ${s.withReassemble} rebuild (${label})`,
        );
      }
    }

    // The report IS the output — `node scripts/check-mobile-decks.mjs` runs
    // this test to print it. Written straight to stdout: vitest only relays
    // console.* for failing tests.
    process.stdout.write(`\n${rows.join('\n')}\n`);
    expect(rows.length).toBeGreaterThan(0);
  }, 120000); // builds a deck for every topic — loads all group chunks

  it('prep arrays and strings never rebuild from bundled source when the API is unavailable', async () => {
    const arrays = catalog.getTopic('prep-arrays-all');
    const strings = catalog.getTopic('prep-strings-all');
    expect(arrays).toBeDefined();
    expect(strings).toBeDefined();
    const a = await deckSummary(arrays!);
    const s = await deckSummary(strings!);
    expect(a.problems).toBeGreaterThan(0);
    expect(s.problems).toBeGreaterThan(0);
    expect(a.withReassemble).toBe(0);
    expect(s.withReassemble).toBe(0);
  }, 30000);
});
