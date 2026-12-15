/**
 * Deterministic question extraction — turns a résumé (+ job match + JD) into
 * concrete, probing interview questions the host can add to the bank.
 */
import type { QuestionCategory } from '@/platform/api/interviewApi';
import type { AnalysisInput, ExtractedQuestion } from './types';
import { categoryForSkill, clip, jdKeywords, slug } from './text';

export function extractQuestions(input: AnalysisInput): ExtractedQuestion[] {
  const { mapping, match, jobDescription } = input;
  const out: ExtractedQuestion[] = [];
  const seen = new Set<string>();
  const push = (q: ExtractedQuestion) => {
    if (seen.has(q.id)) return;
    seen.add(q.id);
    out.push(q);
  };

  // Experience bullets → contribution / trade-off probes.
  (mapping.experience ?? []).slice(0, 4).forEach((exp, i) => {
    (exp.bullets ?? []).slice(0, 2).forEach((bullet, j) => {
      const text = bullet.text?.trim();
      if (!text) return;
      const where = exp.company || exp.role || 'a prior role';
      push({
        id: `xq-exp-${i}-${j}`,
        text: `You listed "${clip(text, 90)}" at ${where}. What was your specific contribution, and what would you do differently now?`,
        category: 'behavioral',
        source: 'experience',
        rationale: `Résumé bullet · ${[exp.role, exp.company].filter(Boolean).join(' · ') || 'experience'}`,
      });
    });
  });

  // Missing skills → skill-gap questions.
  (match?.missingSkills ?? []).slice(0, 5).forEach((skill, i) => {
    push({
      id: `xq-gap-${i}-${slug(skill)}`,
      text: `The role calls for ${skill}. Tell me about a time you used ${skill} — or the closest thing — and how you got up to speed.`,
      category: categoryForSkill(skill),
      source: 'skill-gap',
      rationale: `Role needs ${skill}; not evidenced on the résumé`,
    });
  });

  // Projects → deep-dive.
  (mapping.projects ?? []).slice(0, 3).forEach((proj, i) => {
    push({
      id: `xq-proj-${i}-${slug(proj.name || `project-${i}`)}`,
      text: `Walk me through ${proj.name || 'a project you built'} — the hardest technical decision and why you made it.`,
      category: 'technical',
      source: 'project',
      rationale: `Project · ${proj.name || 'from résumé'}`,
    });
  });

  // JD keywords → targeted (only when no explicit skill gaps drove the list).
  if (jobDescription) {
    const skillNames = new Set((mapping.skills ?? []).map((s) => s.name.toLowerCase()));
    jdKeywords(jobDescription, 8).forEach((keyword, i) => {
      if (skillNames.has(keyword)) return;
      push({
        id: `xq-jd-${i}-${slug(keyword)}`,
        text: `This role emphasizes "${keyword}". How have you worked with ${keyword} in practice?`,
        category: categoryForSkill(keyword) as QuestionCategory,
        source: 'jd',
        rationale: `Job-description keyword · ${keyword}`,
      });
    });
  }

  // Summary → warm opener.
  const summary = (mapping.summary ?? '').trim();
  if (summary) {
    push({
      id: 'xq-summary',
      text: `Your summary highlights "${clip(summary, 80)}". Which part are you proudest of, and why?`,
      category: 'general',
      source: 'summary',
      rationale: 'Résumé summary',
    });
  }

  return out.slice(0, 20);
}
