import { describe, expect, it } from 'vitest';
import { TECH_SKILLS, enrichTechSkillWithAuthoredExtras } from '@/content/techSkills.data';
import {
  applyCategoryOrder,
  buildIncidentTriageChoices,
  buildSkillQuizQuestions,
  buildTechStudyPackMarkdown,
  buildTechStudyPackPrintHtml,
  distillConciseBullets,
  filterSkillsByDomain,
  masteryLabel,
  masteryPercent,
  reorderCategoryIds,
  stripInlineTicks,
  toRunnableScratchLang,
} from './techPrepModel';

describe('techPrepModel', () => {
  it('labels a skill before, during and after study', () => {
    expect(masteryLabel(undefined)).toBe('Not started');
    expect(masteryLabel('studying')).toBe('Studying');
    expect(masteryLabel('mastered')).toBe('Mastered');
  });

  it('synthesizes deterministic 4-option MCQs with explanations across real encyclopedia skills', () => {
    const sample = TECH_SKILLS.slice(0, 12).map((s) => enrichTechSkillWithAuthoredExtras(s));
    for (const skill of sample) {
      const questions = buildSkillQuizQuestions(skill, sample);
      expect(questions.length).toBeGreaterThanOrEqual(3);
      for (const q of questions) {
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options).size).toBe(4);
        expect(q.correctIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex).toBeLessThan(4);
        expect(q.explanation.trim().length).toBeGreaterThan(10);
      }
      // Deterministic on repeat runs
      const repeat = buildSkillQuizQuestions(skill, sample);
      expect(repeat.map((q) => q.correctIndex)).toEqual(questions.map((q) => q.correctIndex));
    }
  });

  it('synthesizes incident triage root-cause choices with 4 distinct options', () => {
    const sample = TECH_SKILLS.slice(0, 15).map((s) => enrichTechSkillWithAuthoredExtras(s));
    const withIncident = sample.find((s) => (s.incidentPlaybooks?.length ?? 0) > 0)!;
    const triage = buildIncidentTriageChoices(withIncident, 0, sample);
    expect(triage).not.toBeNull();
    expect(triage!.options).toHaveLength(4);
    expect(triage!.options[triage!.correctIndex]).toBe(
      stripInlineTicks(withIncident.incidentPlaybooks![0]!.rootCause),
    );
  });

  it('distills long guidance into concise 30s bullets', () => {
    const bullets = distillConciseBullets(
      'Explain the core mechanism clearly. Give a real workload example with latency numbers. Avoid using it when strong serializable transactions are required. Mention failover recovery.',
    );
    expect(bullets.length).toBe(3);
    expect(bullets[0]).toContain('core mechanism');
    expect(bullets[2]).toContain('failover recovery');
  });

  it('maps runnable Scratch languages cleanly and leaves config languages non-runnable', () => {
    expect(toRunnableScratchLang('ts')).toBe('typescript');
    expect(toRunnableScratchLang('JSX')).toBe('javascript');
    expect(toRunnableScratchLang('py')).toBe('python');
    expect(toRunnableScratchLang('golang')).toBe('go');
    expect(toRunnableScratchLang('java')).toBe('java');
    expect(toRunnableScratchLang('yaml')).toBeNull();
    expect(toRunnableScratchLang('dockerfile')).toBeNull();
  });

  it('filters domains and preserves custom category ordering', () => {
    const fullStack = filterSkillsByDomain(TECH_SKILLS, 'full-stack');
    expect(fullStack.length).toBeGreaterThan(40);
    expect(fullStack.length).toBeLessThan(TECH_SKILLS.length);

    const groups = [
      { category: { id: 'frontend', title: 'Frontend', summary: '', icon: '' }, items: [] },
      { category: { id: 'backend', title: 'Backend', summary: '', icon: '' }, items: [] },
      { category: { id: 'database', title: 'Databases', summary: '', icon: '' }, items: [] },
    ];
    const reorderedIds = reorderCategoryIds(
      ['frontend', 'backend', 'database'],
      'database',
      'frontend',
    );
    expect(reorderedIds).toEqual(['database', 'frontend', 'backend']);
    expect(applyCategoryOrder(groups, reorderedIds).map((g) => g.category?.id)).toEqual([
      'database',
      'frontend',
      'backend',
    ]);
  });

  it('computes mastery progress percentages', () => {
    expect(masteryPercent(undefined)).toBe(0);
    expect(masteryPercent({ mastery: 'studying' })).toBe(50);
    expect(masteryPercent({ mastery: 'mastered' })).toBe(100);
    expect(masteryPercent({ mastery: 'studying' }, 80)).toBe(80);
  });

  it('builds escaped printable HTML and Markdown for Study Pack items', () => {
    // Use un-enriched skill in map to prove Study Pack enriches authored incidents too.
    const rawSkill =
      TECH_SKILLS.find(
        (s) => (enrichTechSkillWithAuthoredExtras(s).incidentPlaybooks?.length ?? 0) > 0,
      ) ?? TECH_SKILLS[0]!;
    const enriched = enrichTechSkillWithAuthoredExtras(rawSkill);
    const firstIncident = enriched.incidentPlaybooks![0]!;
    const map = new Map([[rawSkill.id, rawSkill]]);
    const items = [
      {
        id: `skill:${rawSkill.id}`,
        skillId: rawSkill.id,
        kind: 'skill' as const,
        label: rawSkill.name,
      },
      {
        id: `incident:${rawSkill.id}:0`,
        skillId: rawSkill.id,
        kind: 'incident' as const,
        label: firstIncident.symptom,
      },
      {
        id: 'skill:unknown-removed',
        skillId: 'unknown-removed',
        kind: 'skill' as const,
        label: '<script>xss</script>',
      },
    ];
    const md = buildTechStudyPackMarkdown(items, map);
    expect(md).toContain('Curated items: 2');
    expect(md).toContain(`## ${rawSkill.name}`);
    expect(md).toContain('### When to use');
    expect(md).toContain(firstIncident.symptom);
    expect(md).toContain(firstIncident.mitigation);

    const html = buildTechStudyPackPrintHtml(items, map);
    expect(html).toContain('id="linear-print-root"');
    expect(html).toContain('2 curated items across 1 topic');
    expect(html).toContain(firstIncident.symptom);
    expect(html).not.toContain('<script>xss</script>');
  });
});
