import { assert, describe, expect, it } from 'vitest';
import { getProblemCompanyEvidence } from '@/content/companyInterviews';
import { companyInterviewData } from '@/content/companyInterviewData';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { migrationSeedRows } from '@/lib/utils/migrationSeedRows.testSupport';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import {
  COMPANY_PLAN_TEMPLATES,
  companyForPlanTemplate,
  nextCompanyTemplateItemId,
} from './companyPlanTemplates';

describe('company interview practices', () => {
  it('uses published problems for the named company', () => {
    expect(COMPANY_PLAN_TEMPLATES.length).toBeGreaterThanOrEqual(8);
    for (const template of COMPANY_PLAN_TEMPLATES) {
      expect(template.itemIds, template.id).toHaveLength(12);
      expect(new Set(template.itemIds).size, template.id).toBe(12);
      expect(companyForPlanTemplate(template.id)?.id).toBe(template.companyId);
      expect(template.tagline).toContain('reported');
      for (const id of template.itemIds) {
        const item = authoringCatalog.getItem(id);
        expect(item?.kind, `${template.id}: ${id}`).toBe('problem');
      }
    }
  });

  it.skipIf(!companyInterviewData)('matches the configured interview evidence', () => {
    assert(companyInterviewData);
    const { problems } = companyInterviewData;
    for (const template of COMPANY_PLAN_TEMPLATES) {
      expect(new Set(template.itemIds.map((id) => problems[id]?.catalogId)).size, template.id).toBe(
        12,
      );
      for (const id of template.itemIds) {
        expect(
          getProblemCompanyEvidence(id).some(({ company }) => company.id === template.companyId),
          `${template.id}: ${id} has no company evidence`,
        ).toBe(true);
      }
    }
  });

  it('varies patterns and ramps difficulty in each practice', () => {
    const difficultyOrder = { Easy: 0, Medium: 1, Hard: 2 } as const;
    for (const template of COMPANY_PLAN_TEMPLATES) {
      const items = template.itemIds.map((id) => authoringCatalog.getItem(id)!);
      expect(new Set(items.map((item) => item.courseId)).size, template.id).toBeGreaterThanOrEqual(
        5,
      );
      expect(
        new Set(items.map((item) => item.difficulty)).size,
        template.id,
      ).toBeGreaterThanOrEqual(2);
      const levels = items.map((item) => difficultyOrder[item.difficulty ?? 'Medium']);
      expect(levels, template.id).toEqual([...levels].sort((a, b) => a - b));
    }
  });

  it('matches the database seed of every company practice, in authored order', () => {
    const seededTemplates = migrationSeedRows('public.plan_templates').filter((row) =>
      String(row.id).startsWith('company-'),
    );
    expect(seededTemplates.map((row) => row.id).sort()).toEqual(
      COMPANY_PLAN_TEMPLATES.map((template) => template.id).sort(),
    );
    const seededItems = migrationSeedRows('public.plan_template_items');
    // The seed holds canonical item ids; a practice may still name a legacy
    // alias, which Learn resolves on read.
    for (const template of COMPANY_PLAN_TEMPLATES) {
      expect(
        seededTemplates.find((row) => row.id === template.id),
        template.id,
      ).toMatchObject({ title: template.title, tagline: template.tagline, icon: template.icon });
      expect(
        seededItems
          .filter((row) => row.template_id === template.id)
          .sort((a, b) => Number(a.position) - Number(b.position))
          .map((row) => [row.item_id, row.position]),
        template.id,
      ).toEqual(template.itemIds.map((id, position) => [canonicalItemId(id), position]));
    }
  });

  it('returns the next unfinished company practice item', () => {
    const google = COMPANY_PLAN_TEMPLATES.find((template) => template.companyId === 'google');
    expect(google).toBeTruthy();
    const [first, second] = google!.itemIds;
    expect(nextCompanyTemplateItemId('google', () => false)).toBe(first);
    expect(nextCompanyTemplateItemId('google', (id) => id === first)).toBe(second);
    expect(nextCompanyTemplateItemId('google', () => true)).toBeNull();
    expect(nextCompanyTemplateItemId('acme', () => false)).toBeNull();
  });

  it('does not infer company identity from unrelated template IDs', () => {
    expect(companyForPlanTemplate()).toBeUndefined();
    expect(companyForPlanTemplate('big-tech-interview')).toBeUndefined();
    expect(companyForPlanTemplate('company-unknown')).toBeUndefined();
  });
});
