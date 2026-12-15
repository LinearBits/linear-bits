import { describe, expect, it } from 'vitest';
import {
  hasImpactMetric,
  quantificationStatus,
  startsWithActionVerb,
  strengthLabel,
} from './resumeGrade';

describe('résumé strength helpers', () => {
  it('reads numbers, percentages and amounts as impact, not a bare quarter', () => {
    expect(hasImpactMetric('Cut latency by 40%')).toBe(true);
    expect(hasImpactMetric('Saved $1.2M')).toBe(true);
    expect(hasImpactMetric('Led 3 engineers')).toBe(true);
    expect(hasImpactMetric('Served 2 million users')).toBe(true);
    expect(hasImpactMetric('Led the migration')).toBe(false);
    expect(hasImpactMetric('Planned the Q3 roadmap')).toBe(false);
  });

  it('knows strong opening verbs from both studios', () => {
    expect(startsWithActionVerb('Spearheaded the rewrite')).toBe(true);
    expect(startsWithActionVerb('Wrote the ingest service')).toBe(true);
    expect(startsWithActionVerb('Responsible for the backend')).toBe(false);
  });

  it('grades quantification by share of bullets', () => {
    expect(quantificationStatus([])).toBe('bad');
    expect(quantificationStatus(['Cut cost 30%', 'Owned the API'])).toBe('good');
    expect(quantificationStatus(['Cut cost 30%', 'a', 'b', 'c'])).toBe('warn');
    expect(quantificationStatus(['Owned the API'])).toBe('bad');
  });

  it('labels scores the same way everywhere', () => {
    expect(strengthLabel(90)).toBe('Excellent');
    expect(strengthLabel(72)).toBe('Strong');
    expect(strengthLabel(55)).toBe('Building');
    expect(strengthLabel(10)).toBe('Needs attention');
  });
});
