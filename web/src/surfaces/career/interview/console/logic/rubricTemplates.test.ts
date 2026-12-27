import { describe, it, expect } from 'vitest';
import {
  RUBRIC_TEMPLATES,
  DEFAULT_RUBRIC_TEMPLATE_ID,
  getRubricTemplate,
  buildRubric,
  buildRubricFromTemplate,
} from './rubricTemplates';

describe('getRubricTemplate', () => {
  it('returns the matching template by id', () => {
    expect(getRubricTemplate('coding').id).toBe('coding');
    expect(getRubricTemplate('system-design').id).toBe('system-design');
  });

  it('returns the default template for unknown ids', () => {
    expect(getRubricTemplate('nope').id).toBe(DEFAULT_RUBRIC_TEMPLATE_ID);
    expect(getRubricTemplate(null).id).toBe(DEFAULT_RUBRIC_TEMPLATE_ID);
    expect(getRubricTemplate(undefined).id).toBe(DEFAULT_RUBRIC_TEMPLATE_ID);
  });

  it('has balanced as the default', () => {
    expect(DEFAULT_RUBRIC_TEMPLATE_ID).toBe('balanced');
    expect(getRubricTemplate('balanced').id).toBe('balanced');
  });
});

describe('RUBRIC_TEMPLATES', () => {
  it('exposes the expected template ids', () => {
    expect(RUBRIC_TEMPLATES.map((t) => t.id)).toEqual([
      'balanced',
      'coding',
      'system-design',
      'behavioral',
      'full-loop',
      'frontend',
      'backend-api',
      'data-ml',
      'code-review',
      'debugging',
      'early-career',
      'engineering-manager',
      'product-manager',
      'product-design',
      'sales',
      'customer-support',
    ]);
  });

  it('every template has id, label, and 4-7 weighted criteria with weight >= 1', () => {
    for (const template of RUBRIC_TEMPLATES) {
      expect(template.id).toBeTruthy();
      expect(template.label).toBeTruthy();
      expect(template.description).toBeTruthy();
      expect(template.criteria.length).toBeGreaterThanOrEqual(4);
      expect(template.criteria.length).toBeLessThanOrEqual(7);
      for (const criterion of template.criteria) {
        expect(criterion.label).toBeTruthy();
        expect(criterion.weight).toBeGreaterThanOrEqual(1);
        expect(criterion.lookFor).toBeTruthy();
      }
    }
  });
});

describe('buildRubricFromTemplate', () => {
  it('maps criteria to rubric criteria with score 0 and empty comment', () => {
    const rubric = buildRubricFromTemplate('coding');
    const template = getRubricTemplate('coding');
    expect(rubric).toHaveLength(template.criteria.length);
    for (const criterion of rubric) {
      expect(criterion.score).toBe(0);
      expect(criterion.comment).toBe('');
    }
  });

  it('produces stable kebab ids from labels', () => {
    const rubric = buildRubricFromTemplate('coding');
    expect(rubric.map((c) => c.id)).toEqual([
      'rubric-problem-solving',
      'rubric-code-quality',
      'rubric-correctness',
      'rubric-complexity-analysis',
      'rubric-communication',
    ]);
  });

  it('gives every row its own id when names share a slug or have none', () => {
    const labels = ['Код', '设计', 'Code!', 'code'];
    const ids = buildRubric({ criteria: labels.map((label) => ({ label, weight: 1 })) }).map(
      (row) => row.id,
    );
    expect(new Set(ids).size).toBe(4);
  });

  it('falls back to the default template for unknown ids', () => {
    const rubric = buildRubricFromTemplate('nope');
    const fallback = getRubricTemplate(DEFAULT_RUBRIC_TEMPLATE_ID);
    expect(rubric).toHaveLength(fallback.criteria.length);
  });
});
