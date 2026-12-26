import { describe, expect, it } from 'vitest';
import { migrationSeedRows } from '@/lib/utils/migrationSeedRows.testSupport';
import {
  FREE_PRACTICE_PLAN_SIZE,
  FREE_PRACTICE_PATTERN_COUNT,
  FREE_PRACTICE_ITEM_IDS,
  FREE_TIER_COURSE_IDS,
  FREE_TIER_COURSE_TITLES,
  FREE_TIER_DIFFICULTIES,
} from './freePracticePlan';
import { PLAN_TEMPLATES } from '@/surfaces/learning/learn/plans/data/planTemplates';
import { FALLBACK_PLANS } from '@/platform';
import { staticCatalog } from './staticCatalog';

describe('FREE_PRACTICE_PLAN_SIZE', () => {
  it('matches the free practice plan actually seeded in the templates', () => {
    // Drift here means every quoted claim about the free tier is wrong at
    // once — including the JSON-LD an answer engine repeats and the llms.txt
    // shipped to crawlers. Change the plan, change the constant, regenerate
    // the SEO assets.
    const free = PLAN_TEMPLATES.find((t) => t.isFreeSet);
    expect(free, 'no template is marked isFreeSet').toBeTruthy();
    expect(free!.itemIds).toHaveLength(FREE_PRACTICE_PLAN_SIZE);
  });

  it('is still the size of the shipped curated list', () => {
    // The guest taste window takes its starter from this curated plan.
    expect(PLAN_TEMPLATES.find((t) => t.isFreeSet)?.itemIds.length).toBe(FREE_PRACTICE_PLAN_SIZE);
  });

  it('is the only template marked as the free set', () => {
    // The backend enforces this with a partial unique index; the static seed
    // has to agree or the offline fallback would surface a second free plan.
    expect(PLAN_TEMPLATES.filter((t) => t.isFreeSet)).toHaveLength(1);
  });
});

describe('shipped free-tier launch contract', () => {
  // The migration seed is the record of the live policy. These constants
  // are the only description of it that reaches a crawler or an answer engine,
  // and nothing else would catch them drifting apart.
  const seededFreeItems = migrationSeedRows('learn.plan_template_items')
    .filter((row) => row.template_id === 'free-practice')
    .sort((a, b) => Number(a.position) - Number(b.position))
    .map((row) => [row.item_id, row.position]);
  const freeAccess: unknown = JSON.parse(
    String(
      migrationSeedRows('platform.site_config').find((row) => row.key === 'freeAccess')?.value ??
        'null',
    ),
  );

  it('keeps the SQL, fallback template, and canonical id order identical', () => {
    expect(seededFreeItems).toEqual(FREE_PRACTICE_ITEM_IDS.map((id, position) => [id, position]));
    expect(PLAN_TEMPLATES.find((template) => template.isFreeSet)?.itemIds).toEqual(
      FREE_PRACTICE_ITEM_IDS,
    );
    expect(new Set(FREE_PRACTICE_ITEM_IDS).size).toBe(FREE_PRACTICE_PLAN_SIZE);
    expect(freeAccess).toMatchObject({
      templateId: 'free-practice',
      guestTasteCount: 24,
      keepStarterProblems: false,
      rules: { difficulties: ['Easy'], courseIds: [], guestPreview: true },
    });
  });

  it('contains 24 published Easy problems covering 16 courses', () => {
    const coveredCourses = new Set<string>();
    for (const id of FREE_PRACTICE_ITEM_IDS) {
      const placements = staticCatalog.courses.flatMap((course) =>
        course.topics.flatMap((topic) =>
          topic.items.filter((item) => item.id === id).map(() => course.id),
        ),
      );
      expect(placements, `${id} must resolve to one published catalog placement`).toHaveLength(1);
      coveredCourses.add(placements[0]!);
    }
    expect(coveredCourses.size).toBe(FREE_PRACTICE_PATTERN_COUNT);
  });

  it('keeps the offline Free plan description aligned with the seeded plan', () => {
    const description = FALLBACK_PLANS.find((plan) => plan.id === 'free')?.description ?? '';
    for (const table of ['billing.plans', 'billing.plan_catalog']) {
      const seeded = migrationSeedRows(table).find((row) => row.id === 'free');
      expect(seeded?.description, table).toBe(description);
    }
    expect(description).toContain('The full learning library, Python reference solutions');
    expect(description).toContain('practice saved in this browser');
    expect(description).toContain('a daily taste of hosted runs');
    expect(description).not.toMatch(/saved learning|to your account/);
    expect(description).not.toMatch(/\d/);
  });

  it('keeps the offline Pro plan description aligned after the conditional copy migration', () => {
    const description = FALLBACK_PLANS.find((plan) => plan.id === 'pro')?.description ?? '';
    for (const table of ['billing.plans', 'billing.plan_catalog']) {
      expect(migrationSeedRows(table).find((row) => row.id === 'pro')?.description, table).toBe(
        description,
      );
    }
    expect(description).toContain('Go and Java solutions');
    expect(description).not.toContain('TypeScript solutions');
  });

  it('restricts the free-tier difficulty cut to Easy', () => {
    expect(FREE_TIER_DIFFICULTIES).toEqual(['Easy']);
    expect(FREE_TIER_COURSE_IDS).toEqual([]);
    expect(FREE_TIER_COURSE_TITLES).toEqual([]);
  });
});
