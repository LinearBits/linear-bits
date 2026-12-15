/**
 * Deterministic résumé analysis — turns a parsed ResumeMapping (+ optional
 * JD text) into interview-ready strengths, gaps, probes, and highlights.
 * No LLM: everything is derived from data we already have.
 */
import type { AnalysisInput, InsightItem, ResumeInsights } from './types';
import { clip, jdKeywords, slug } from './text';

function synthSummary(
  topSkills: { name: string }[],
  experience: AnalysisInput['mapping']['experience'],
): string {
  const lead = experience?.[0];
  const skills = topSkills.slice(0, 4).map((s) => s.name);
  const parts: string[] = [];
  if (lead?.role) parts.push(lead.role + (lead.company ? ` at ${lead.company}` : ''));
  if (skills.length) parts.push(`Core skills: ${skills.join(', ')}`);
  return parts.join('. ') || 'No résumé summary available — probe background directly.';
}

export function analyzeResume(input: AnalysisInput): ResumeInsights {
  const { mapping, match, jobDescription } = input;
  const skills = [...(mapping.skills ?? [])].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0));
  const topSkills = skills.slice(0, 8).map((s) => ({ name: s.name, weight: s.weight ?? 0 }));
  const skillNames = new Set(skills.map((s) => s.name.toLowerCase()));

  const strengths: InsightItem[] = [];
  const seen = new Set<string>();
  for (const skill of match?.matchedSkills ?? []) {
    const key = skill.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    strengths.push({
      id: `strength-${slug(skill)}`,
      label: skill,
      detail: 'Required by the role and evidenced on the résumé.',
      source: 'match',
    });
  }
  for (const term of match?.matchedRoleTerms ?? []) {
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    strengths.push({
      id: `strength-role-${slug(term)}`,
      label: term,
      detail: 'Aligns with the target role / department.',
      source: 'role alignment',
    });
  }
  if (strengths.length === 0) {
    for (const skill of skills.slice(0, 5)) {
      strengths.push({
        id: `strength-${slug(skill.name)}`,
        label: skill.name,
        detail: `Emphasized on the résumé${skill.category ? ` (${skill.category})` : ''}.`,
        source: 'résumé',
      });
    }
  }

  const gaps: InsightItem[] = [];
  const probes: InsightItem[] = [];
  for (const gap of match?.missingSkills ?? []) {
    gaps.push({
      id: `gap-${slug(gap)}`,
      label: gap,
      detail: 'Required by the role but not evidenced on the résumé.',
      source: 'skill gap',
    });
    probes.push({
      id: `probe-gap-${slug(gap)}`,
      label: `Probe · ${gap}`,
      detail: `Ask how they have applied ${gap} — it is not shown directly.`,
      source: gap,
    });
  }
  if (gaps.length === 0 && jobDescription) {
    for (const word of jdKeywords(jobDescription, 24)) {
      if (skillNames.has(word) || gaps.length >= 5) continue;
      gaps.push({
        id: `gap-${slug(word)}`,
        label: word,
        detail: 'Appears in the job description but not on the résumé.',
        source: 'job description',
      });
      probes.push({
        id: `probe-gap-${slug(word)}`,
        label: `Probe · ${word}`,
        detail: `The role emphasizes "${word}" — explore their exposure to it.`,
        source: word,
      });
    }
  }

  const highlights: InsightItem[] = [];
  for (const exp of (mapping.experience ?? []).slice(0, 3)) {
    const bullet = exp.bullets?.[0]?.text;
    const label = [exp.role, exp.company].filter(Boolean).join(' · ') || 'Experience';
    highlights.push({
      id: `hl-exp-${slug(`${exp.company}-${exp.role}`)}`,
      label,
      detail: bullet ? clip(bullet) : [exp.start, exp.end].filter(Boolean).join(' – '),
      source: 'experience',
    });
    if (bullet && probes.length < 12) {
      probes.push({
        id: `probe-exp-${slug(`${exp.role}-${exp.company}`)}`,
        label: `Deep-dive · ${exp.role || exp.company || 'role'}`,
        detail: `"${clip(bullet)}" — ask for their specific contribution and the trade-offs.`,
        source: 'experience',
      });
    }
  }
  for (const proj of (mapping.projects ?? []).slice(0, 2)) {
    const bullet = proj.bullets?.[0]?.text;
    highlights.push({
      id: `hl-proj-${slug(proj.name)}`,
      label: proj.name || 'Project',
      detail: bullet ? clip(bullet) : (proj.tags ?? []).join(', '),
      source: 'project',
    });
  }

  const summary = (mapping.summary ?? '').trim() || synthSummary(topSkills, mapping.experience);

  return { summary, topSkills, strengths, gaps, probes, highlights };
}
