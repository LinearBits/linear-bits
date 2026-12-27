import { describe, expect, it } from 'vitest';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import { migrationSeedRows } from '@/lib/utils/migrationSeedRows.testSupport';
import { isProProblemId } from '@/content/proProblemIds';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { PLAN_TEMPLATES } from './planTemplates';

describe('PLAN_TEMPLATES', () => {
  it('places the 50-problem Author Beast Plan first among default sets', () => {
    const template = PLAN_TEMPLATES.find((candidate) => candidate.id === 'author-beast-plan');
    expect(PLAN_TEMPLATES[1]?.id).toBe('author-beast-plan');
    expect(template?.title).toBe('Author Beast Plan');
    expect(template?.itemIds).toHaveLength(50);
    expect(new Set(template?.itemIds).size).toBe(50);

    const difficulties = template!.itemIds.map((id) => ({
      id,
      difficulty: authoringCatalog.getItem(id)?.difficulty,
    }));
    expect(
      difficulties.filter(({ difficulty }) => difficulty !== 'Hard' && difficulty !== 'Medium'),
    ).toEqual([]);
    expect(difficulties.filter(({ difficulty }) => difficulty === 'Hard').length).toBeGreaterThan(
      20,
    );
  });

  it('keeps the Author Beast database seed in the same problem order', () => {
    const template = PLAN_TEMPLATES.find((candidate) => candidate.id === 'author-beast-plan');
    const seededItems = migrationSeedRows('learn.plan_template_items')
      .filter((row) => row.template_id === 'author-beast-plan')
      .sort((a, b) => Number(a.position) - Number(b.position))
      .map((row) => [row.item_id, row.position]);
    // The seed holds canonical item ids; the template may still name a legacy
    // alias, which Learn resolves on read.
    expect(seededItems).toEqual(
      template?.itemIds.map((id, position) => [canonicalItemId(id), position]),
    );
    expect(
      migrationSeedRows('learn.plan_templates').find((row) => row.id === 'author-beast-plan'),
    ).toMatchObject({ title: template?.title, sort_order: -10 });
  });

  it('ships the 25-hour Signal Sprint curriculum', () => {
    const template = PLAN_TEMPLATES.find((candidate) => candidate.id === 'crack-code-signal');

    expect(template).toMatchObject({
      title: 'Signal Sprint',
      targetMinutes: 25 * 60,
    });
    expect(template?.itemIds).toHaveLength(25);
  });

  it('mirrors the seeded free practice set exactly, in authored order', () => {
    const template = PLAN_TEMPLATES.find((candidate) => candidate.id === 'free-practice');

    expect(template).toMatchObject({ title: 'Free Practice Plan', isFreeSet: true });
    // The first 10 ids are the guest taste window and
    // the order is the plan's reading order, so drift here silently changes
    // which problems a signed-out visitor may practise.
    expect(template?.itemIds).toEqual(FREE_PRACTICE_ITEM_IDS);
  });

  it('keeps every Free Practice step in the open authored library', () => {
    const proSteps = FREE_PRACTICE_ITEM_IDS.filter((itemId) => {
      const item = authoringCatalog.getItem(itemId);
      expect(item, itemId).toBeDefined();
      return isProProblemId(item?.pluginId ?? itemId);
    });
    expect(proSteps).toEqual([]);
  });

  it('marks exactly one template as the free set', () => {
    expect(PLAN_TEMPLATES.filter((template) => template.isFreeSet).map((t) => t.id)).toEqual([
      'free-practice',
    ]);
  });

  it('has unique template ids', () => {
    const ids = PLAN_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has at least 8 items per template', () => {
    for (const template of PLAN_TEMPLATES) {
      expect(template.itemIds.length, template.id).toBeGreaterThanOrEqual(8);
    }
  });

  it('never lists one problem twice in a plan, even under an older id', () => {
    for (const template of PLAN_TEMPLATES) {
      const canonical = template.itemIds.map(canonicalItemId);
      expect(new Set(canonical).size, template.id).toBe(canonical.length);
    }
  });

  it('keeps Hard problems out of the first two weeks', () => {
    const plan = PLAN_TEMPLATES.find((template) => template.id === 'first-two-weeks');
    expect(
      plan?.itemIds.filter((id) => authoringCatalog.getItem(id)?.difficulty === 'Hard'),
    ).toEqual([]);
  });

  it('resolves every itemId in the authoring catalog', () => {
    const missing: string[] = [];
    for (const template of PLAN_TEMPLATES) {
      for (const itemId of template.itemIds) {
        if (!authoringCatalog.getItem(itemId)) missing.push(`${template.id}: ${itemId}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
