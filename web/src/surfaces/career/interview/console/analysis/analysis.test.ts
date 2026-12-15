import { describe, expect, it } from 'vitest';
import type { AnalysisInput, AnalysisMatch, ResumeMapping } from './types';
import { analyzeResume } from './resumeAnalysis';
import { extractQuestions } from './questionExtraction';
import { suggestFollowUps } from './followUps';
import {
  followUpsWithInsights,
  getAnalysisProvider,
  getConfiguredAnalysisProvider,
  listAnalysisProviders,
} from './analysisProvider';

function mapping(overrides: Partial<ResumeMapping> = {}): ResumeMapping {
  return {
    contact: { name: 'Ada Lovelace', email: '', phone: '', location: '', links: [] },
    summary: 'Senior engineer focused on distributed systems and developer tooling.',
    skills: [
      { name: 'TypeScript', category: 'lang', tags: [], weight: 9 },
      { name: 'React', category: 'frontend', tags: [], weight: 8 },
      { name: 'PostgreSQL', category: 'data', tags: [], weight: 5 },
    ],
    experience: [
      {
        company: 'Acme',
        role: 'Staff Engineer',
        start: '2020',
        end: 'now',
        bullets: [{ text: 'Rebuilt the billing pipeline, cutting p99 latency by 40%.', tags: [] }],
      },
    ],
    projects: [
      {
        name: 'OpenReplay',
        tags: ['react'],
        bullets: [{ text: 'Session replay tool.', tags: [] }],
      },
    ],
    education: [],
    certifications: [],
    ...overrides,
  };
}

const match: AnalysisMatch = {
  score: 72,
  skillScore: 70,
  roleScore: 80,
  matchedSkills: ['TypeScript', 'React'],
  matchedRoleTerms: ['engineer'],
  missingSkills: ['Kubernetes', 'Go'],
};

describe('resume analysis', () => {
  it('derives strengths, gaps, probes, highlights, and top skills', () => {
    const insights = analyzeResume({ mapping: mapping(), match });
    expect(insights.topSkills[0]?.name).toBe('TypeScript'); // sorted by weight
    expect(insights.topSkills.length).toBeLessThanOrEqual(8);
    expect(insights.strengths.map((s) => s.label)).toContain('TypeScript');
    expect(insights.gaps.map((g) => g.label)).toEqual(expect.arrayContaining(['Kubernetes', 'Go']));
    expect(insights.probes.length).toBeGreaterThan(0);
    expect(insights.highlights.some((h) => h.label.includes('Staff Engineer'))).toBe(true);
    expect(insights.summary).toContain('distributed');
  });

  it('falls back to top skills as strengths with no job match', () => {
    const insights = analyzeResume({ mapping: mapping() });
    expect(insights.strengths.length).toBeGreaterThan(0);
    expect(insights.gaps.length).toBe(0);
  });

  it('mines gaps from a job description when no match is present', () => {
    const insights = analyzeResume({
      mapping: mapping({ skills: [] }),
      jobDescription: 'Kubernetes Kubernetes terraform terraform observability observability',
    });
    expect(insights.gaps.length).toBeGreaterThan(0);
  });
});

describe('question extraction', () => {
  it('generates probing questions across sources', () => {
    const input: AnalysisInput = {
      mapping: mapping(),
      match,
      jobDescription: 'Kubernetes and Go at scale.',
    };
    const qs = extractQuestions(input);
    const sources = new Set(qs.map((q) => q.source));
    expect(sources.has('experience')).toBe(true);
    expect(sources.has('skill-gap')).toBe(true);
    expect(sources.has('project')).toBe(true);
    expect(qs.every((q) => q.id && q.text && q.rationale)).toBe(true);
    expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length); // unique ids
  });
});

describe('follow-ups', () => {
  it('returns category-specific probes plus a gap-linked one', () => {
    const insights = analyzeResume({ mapping: mapping(), match });
    const fus = suggestFollowUps(
      { text: 'Design a URL shortener', category: 'system-design' },
      { insights },
    );
    expect(fus.length).toBeGreaterThanOrEqual(3);
    expect(fus.some((f) => /Kubernetes|Go/.test(f.text))).toBe(true);
  });
});

describe('analysis provider seam', () => {
  it('resolves the deterministic provider by default and by id', () => {
    expect(getAnalysisProvider().id).toBe('deterministic');
    expect(getAnalysisProvider('nope').id).toBe('deterministic');
    expect(typeof getAnalysisProvider().analyzeResume).toBe('function');
  });

  it('registers a second selectable engine so the settings select can render', () => {
    const ids = listAnalysisProviders().map((p) => p.id);
    expect(ids).toContain('deterministic');
    expect(ids).toContain('thorough');
    expect(listAnalysisProviders().length).toBeGreaterThan(1); // gates the ConsoleSettingsSheet select
  });

  it('routes the configured id through getConfiguredAnalysisProvider', () => {
    expect(getConfiguredAnalysisProvider({ analysisProviderId: 'thorough' }).id).toBe('thorough');
    expect(getConfiguredAnalysisProvider({ analysisProviderId: 'deterministic' }).id).toBe(
      'deterministic',
    );
    expect(getConfiguredAnalysisProvider(null).id).toBe('deterministic'); // safe fallback
    expect(getConfiguredAnalysisProvider({}).id).toBe('deterministic');
  });
});

describe('thorough engine', () => {
  const input: AnalysisInput = {
    mapping: mapping({
      experience: [
        {
          company: 'Acme',
          role: 'Staff Engineer',
          start: '2020',
          end: 'now',
          bullets: [
            { text: 'Rebuilt the billing pipeline, cutting p99 latency by 40%.', tags: [] },
            { text: 'Led the migration off the legacy monolith.', tags: [] },
          ],
        },
      ],
      education: [{ school: 'MIT', degree: 'BSc CS', start: '2012', end: '2016', details: '' }],
      certifications: ['CKA'],
    }),
    match,
    jobTitle: 'Senior Platform Engineer',
    jobDescription: 'Kubernetes and Go at scale, distributed systems, observability.',
    focus: ['system-design'],
  };

  it('goes deeper than the default engine (more questions)', () => {
    const thorough = getAnalysisProvider('thorough');
    const baseCount = extractQuestions(input).length;
    const deepCount = thorough.extractQuestions(input).length;
    expect(deepCount).toBeGreaterThan(baseCount);
  });

  it('consumes jobTitle: anchors an opener the default engine never produces', () => {
    const thorough = getAnalysisProvider('thorough');
    const qs = thorough.extractQuestions(input);
    expect(qs.some((q) => q.id === 'tq-title' && /Senior Platform Engineer/.test(q.text))).toBe(
      true,
    );
    expect(extractQuestions(input).some((q) => q.id === 'tq-title')).toBe(false);
  });

  it('consumes focus: focus-matching questions are ranked first', () => {
    const thorough = getAnalysisProvider('thorough');
    const qs = thorough.extractQuestions({ ...input, focus: ['system-design'] });
    const firstNonMatch = qs.findIndex(
      (q) => q.category !== 'system-design' && q.category !== 'technical',
    );
    const lastMatch = qs.map((q) => q.category).lastIndexOf('system-design');
    // every system-design/technical item precedes the first unrelated one
    if (firstNonMatch !== -1) expect(lastMatch).toBeLessThan(firstNonMatch);
  });

  it('consumes jobTitle/JD in résumé insights (extra gaps + role-fit probe)', () => {
    const thorough = getAnalysisProvider('thorough');
    const insights = thorough.analyzeResume(input);
    const baseGaps = analyzeResume(input).gaps.length;
    expect(insights.gaps.length).toBeGreaterThanOrEqual(baseGaps);
    expect(insights.probes.some((p) => p.id === 'probe-title')).toBe(true);
    expect(insights.highlights.some((h) => h.source === 'education')).toBe(true);
  });

  it('produces richer follow-up chains including gap and highlight probes', () => {
    const thorough = getAnalysisProvider('thorough');
    const insights = thorough.analyzeResume(input);
    const fus = thorough.suggestFollowUps(
      { text: 'Design a rate limiter', category: 'system-design' },
      { insights },
    );
    expect(fus.length).toBeGreaterThanOrEqual(4);
    expect(fus.some((f) => /Kubernetes|Go/.test(f.text))).toBe(true);
    expect(fus.some((f) => f.id.startsWith('fu-depth-'))).toBe(true);
  });
});

describe('followUpsWithInsights flow', () => {
  it('threads résumé insights so the gap-enrichment branch is reachable', () => {
    const provider = getAnalysisProvider(); // deterministic default
    const input: AnalysisInput = { mapping: mapping(), match };
    const withInput = followUpsWithInsights(
      provider,
      { text: 'Tell me about a project', category: 'behavioral' },
      input,
    );
    expect(withInput.some((f) => /Kubernetes|Go/.test(f.text))).toBe(true);
    // no input → no insights → no gap-linked follow-up (branch cleanly skipped)
    const withoutInput = followUpsWithInsights(provider, {
      text: 'Tell me about a project',
      category: 'behavioral',
    });
    expect(withoutInput.some((f) => /Kubernetes|Go/.test(f.text))).toBe(false);
  });
});
