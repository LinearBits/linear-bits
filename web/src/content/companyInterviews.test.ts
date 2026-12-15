import { readFileSync } from 'node:fs';
import { assert, describe, expect, it, vi } from 'vitest';
import { authoringCatalog } from '../plugins/authoringCatalog.testSupport';
import { companyInterviewData as data } from './companyInterviewData';
import {
  getInterviewCompany,
  getProblemCompanyEvidence,
  INTERVIEW_COMPANIES,
} from './companyInterviews';

interface Coverage {
  totalProblems: number;
  reportedProblems: number;
  unmatchedProblems: number;
  problems: { id: string; companyIds: string[]; status: string; reason: string }[];
}

const evidenceIt = it.skipIf(!data);

describe('company interview evidence', () => {
  evidenceIt('accounts for every current problem, including unsupported matches', () => {
    const coverage: Coverage = JSON.parse(
      readFileSync(
        new URL('../../scripts/data/company-interviews/coverage.json', import.meta.url),
        'utf8',
      ),
    );
    const ids = authoringCatalog.items
      .filter((item) => item.kind === 'problem')
      .map((item) => item.id)
      .sort();
    expect(coverage.problems.map((problem) => problem.id).sort()).toEqual(ids);
    expect(coverage.totalProblems).toBe(ids.length);
    expect(coverage.reportedProblems + coverage.unmatchedProblems).toBe(ids.length);
    for (const problem of coverage.problems) {
      expect(getProblemCompanyEvidence(problem).map((entry) => entry.company.id)).toEqual(
        problem.companyIds,
      );
      if (problem.status === 'no-supported-match') expect(problem.reason).toBeTruthy();
    }
  });

  evidenceIt(
    'resolves canonical ids and the promoted plugin alias to the same cached evidence',
    () => {
      const canonical = getProblemCompanyEvidence('number-of-islands');
      expect(canonical.length).toBeGreaterThan(0);
      expect(getProblemCompanyEvidence('imp-24-number-of-islands')).toBe(canonical);
      expect(
        getProblemCompanyEvidence({ id: 'db-item', pluginId: 'imp-24-number-of-islands' }),
      ).toBe(canonical);
      expect(Object.isFrozen(canonical)).toBe(true);
      expect(Object.isFrozen(canonical[0]!.evidence)).toBe(true);
    },
  );

  it('does not transfer a company claim to unknown or merely similar problems', () => {
    for (const id of [
      'unknown',
      'toString',
      '__proto__',
      'union-find',
      'dijkstra',
      'max-subarray-sum-k',
      'prep-trees-nary-tree-diameter',
    ]) {
      expect(getProblemCompanyEvidence(id), id).toEqual([]);
    }
    expect(
      getProblemCompanyEvidence({
        id: 'unreviewed-two-sum-variant',
        source: { url: 'https://example.com/problems/two-sum/' },
      }),
    ).toEqual([]);
  });

  evidenceIt('keeps sorted two-sum, cycle-entry, and binary-tree identities distinct', () => {
    assert(data);
    expect(data.problems['two-sum-sorted']?.catalogId).toBe(167);
    expect(data.problems['prep-arrays-two-sum']?.catalogId).toBe(1);
    expect(data.problems['linked-list-cycle']?.catalogId).toBe(141);
    expect(data.problems['prep-linked-lists-detect-loop']?.catalogId).toBe(142);
    // Titled with its public problem name since 2026-11-04, so the exact-title match is an identity.
    expect(data.problems['prep-arrays-max-profit-selling-stocks']?.catalogId).toBe(121);
    expect(data.problems['prep-trees-get-diameter']?.catalogId).toBe(543);
    expect(data.problems['sorted-matrix-search-core']?.catalogId).toBe(240);
  });

  evidenceIt('places direct reports first and retains historical dates and source labels', () => {
    const report = getProblemCompanyEvidence('prep-design-snapshot-array').find(
      (entry) => entry.company.id === 'google',
    );
    expect(report?.evidence[0]).toMatchObject({
      kind: 'community-report',
      reportedAt: '2019-01',
      label: expect.stringMatching(/google/i),
    });
    for (const problem of authoringCatalog.items.filter((item) => item.kind === 'problem')) {
      for (const group of getProblemCompanyEvidence(problem)) {
        expect(group.evidence.length).toBeGreaterThan(0);
        for (const evidence of group.evidence) {
          expect(evidence.label).toBeTruthy();
          expect(evidence.url).toBeUndefined();
          expect(evidence.retrievedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          expect(['community-report', 'community-dataset']).toContain(evidence.kind);
        }
      }
    }
  });

  evidenceIt('returns unique, existing, evidence-backed problem ids for every company', () => {
    assert(data);
    for (const company of INTERVIEW_COMPANIES) {
      const ids = Object.entries(data.problems)
        .filter(([, problem]) => problem.companyIds.includes(company.id))
        .map(([id]) => id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) {
        expect(authoringCatalog.getItem(id)?.kind).toBe('problem');
        expect(getProblemCompanyEvidence(id).some((entry) => entry.company.id === company.id)).toBe(
          true,
        );
      }
    }
  });

  it('keeps company identities available independently of evidence', () => {
    expect(new Set(INTERVIEW_COMPANIES.map((company) => company.id)).size).toBe(
      INTERVIEW_COMPANIES.length,
    );
    expect(getInterviewCompany(' Facebook ')?.id).toBe('meta');
    expect(getInterviewCompany('facebook')?.id).toBe('meta');
    expect(getInterviewCompany('unknown')).toBeUndefined();
  });

  evidenceIt(
    'supports independently reported problems without inventing a dataset citation',
    () => {
      const matches = getProblemCompanyEvidence('prep-stacks-queues-buildings-with-an-ocean-view');
      expect(matches.map((match) => match.company.id)).toEqual(['meta']);
      expect(matches[0]!.evidence.every((source) => source.kind === 'community-report')).toBe(true);
      expect(
        matches[0]!.evidence.some((source) => source.sourceId === 'meta-ocean-view-phone'),
      ).toBe(true);
    },
  );

  it('withholds badges when the checkout has no company evidence', async () => {
    vi.resetModules();
    vi.doMock('./companyInterviewData', () => ({ companyInterviewData: null }));
    try {
      const { getProblemCompanyEvidence: getEvidenceWithoutData } =
        await import('./companyInterviews');
      expect(getEvidenceWithoutData('number-of-islands')).toEqual([]);
      expect(getEvidenceWithoutData('imp-24-number-of-islands')).toEqual([]);
    } finally {
      vi.doUnmock('./companyInterviewData');
      vi.resetModules();
    }
  });
});
