/**
 * "Thorough (local)" analysis engine — a second, deeper deterministic pass.
 * Still fully offline: no LLM, no API keys, no network. It simply runs more
 * extraction passes than the default engine and finally consumes the interview
 * `focus` and `jobTitle` (which the default engine ignores) to weight what it
 * surfaces. Slower and noisier by design — pick it when you want maximum
 * coverage over a tight shortlist rather than a lean, high-signal list.
 */
import type { QuestionCategory } from '@/platform/api/interviewApi';
import type {
  AnalysisInput,
  AnalysisProvider,
  ExtractedQuestion,
  FollowUp,
  InsightItem,
  ResumeInsights,
} from './types';
import { analyzeResume } from './resumeAnalysis';
import { extractQuestions } from './questionExtraction';
import { BY_CATEGORY } from './followUps';
import { categoryForSkill, clip, jdKeywords, slug } from './text';

/** Question categories a focus area cares about — used to float matching items up. */
function focusCategories(focus: string[]): Set<QuestionCategory> {
  const set = new Set<QuestionCategory>();
  for (const f of focus) {
    if (f === 'coding') {
      set.add('coding');
      set.add('technical');
    } else if (f === 'system-design') {
      set.add('system-design');
      set.add('technical');
    } else if (f === 'behavioral') {
      set.add('behavioral');
      set.add('general');
    }
  }
  return set;
}

/** Stable partition: items whose category the focus cares about come first. */
function rankByFocus<T extends { category: QuestionCategory }>(items: T[], focus: string[]): T[] {
  if (focus.length === 0) return items;
  const set = focusCategories(focus);
  const primary = items.filter((i) => set.has(i.category));
  const rest = items.filter((i) => !set.has(i.category));
  return [...primary, ...rest];
}

/** Re-order top skills so the ones the interview focus cares about lead (weights unchanged). */
function rankSkillsByFocus(
  topSkills: { name: string; weight: number }[],
  focus: string[],
): { name: string; weight: number }[] {
  const boostSystem = focus.includes('system-design');
  const boostCoding = focus.includes('coding');
  if (!boostSystem && !boostCoding) return topSkills;
  const isBoosted = (name: string) => {
    const cat = categoryForSkill(name); // 'system-design' | 'technical'
    return (boostSystem && cat === 'system-design') || (boostCoding && cat === 'technical');
  };
  const primary = topSkills.filter((s) => isBoosted(s.name));
  const rest = topSkills.filter((s) => !isBoosted(s.name));
  return [...primary, ...rest];
}

const FOCUS_PROBE: Record<string, { label: string; detail: string }> = {
  coding: {
    label: 'Probe · implementation depth',
    detail: 'Have them write or critique code live — watch edge cases and complexity reasoning.',
  },
  'system-design': {
    label: 'Probe · scale & failure modes',
    detail:
      'Push a design past its first bottleneck: where does it break, and how do they detect it?',
  },
  behavioral: {
    label: 'Probe · collaboration & conflict',
    detail: 'Ask for a concrete disagreement and how they drove it to a decision.',
  },
};

function analyzeResumeThorough(input: AnalysisInput): ResumeInsights {
  const base = analyzeResume(input);
  const { mapping, jobDescription, jobTitle } = input;
  const focus = input.focus ?? [];

  const topSkills = rankSkillsByFocus(base.topSkills, focus);
  const skillNames = new Set((mapping.skills ?? []).map((s) => s.name.toLowerCase()));

  const strengths = [...base.strengths];
  const gaps = [...base.gaps];
  const probes = [...base.probes];
  const highlights = [...base.highlights];
  const ids = new Set<string>([...strengths, ...gaps, ...probes, ...highlights].map((i) => i.id));
  const add = (bucket: InsightItem[], item: InsightItem, cap: number) => {
    if (ids.has(item.id) || bucket.length >= cap) return;
    ids.add(item.id);
    bucket.push(item);
  };

  // jobTitle-aware: name-match strengths + a role-fit probe (base ignores jobTitle entirely).
  if (jobTitle) {
    const low = jobTitle.toLowerCase();
    for (const s of topSkills) {
      if (s.name.length >= 3 && low.includes(s.name.toLowerCase())) {
        add(
          strengths,
          {
            id: `strength-title-${slug(s.name)}`,
            label: s.name,
            detail: 'Named directly by the target role.',
            source: 'job title',
          },
          12,
        );
      }
    }
    add(
      probes,
      {
        id: 'probe-title',
        label: `Role fit · ${clip(jobTitle, 40)}`,
        detail: `Confirm the depth expected of a ${clip(jobTitle, 48)}: scope owned, decisions made, people influenced.`,
        source: 'job title',
      },
      16,
    );
  }

  // Extra gap pass: mine JD + title keywords even when explicit match-gaps exist
  // (the default engine stops after the first source that yields gaps).
  const roleText = [jobTitle, jobDescription].filter(Boolean).join('. ');
  if (roleText) {
    for (const word of jdKeywords(roleText, 30)) {
      if (skillNames.has(word)) continue;
      const inTitle = !!jobTitle && jobTitle.toLowerCase().includes(word);
      add(
        gaps,
        {
          id: `gap-role-${slug(word)}`,
          label: word,
          detail: inTitle
            ? 'In the role title but not evidenced on the résumé.'
            : 'Emphasized in the job description but not evidenced on the résumé.',
          source: inTitle ? 'job title' : 'job description',
        },
        8,
      );
    }
  }

  // focus-targeted probes.
  for (const f of focus) {
    const probe = FOCUS_PROBE[f];
    if (probe) add(probes, { id: `probe-focus-${f}`, ...probe, source: 'focus' }, 16);
  }

  // Deeper experience: later roles as highlights + second-bullet contribution probes.
  (mapping.experience ?? []).slice(0, 5).forEach((exp, i) => {
    if (i >= 3) {
      const label = [exp.role, exp.company].filter(Boolean).join(' · ') || 'Experience';
      add(
        highlights,
        {
          id: `hl-exp2-${slug(`${exp.company}-${exp.role}`)}`,
          label,
          detail: exp.bullets?.[0]?.text
            ? clip(exp.bullets[0].text)
            : [exp.start, exp.end].filter(Boolean).join(' – '),
          source: 'experience',
        },
        10,
      );
    }
    const second = exp.bullets?.[1]?.text;
    if (second) {
      add(
        probes,
        {
          id: `probe-exp2-${slug(`${exp.role}-${exp.company}-${i}`)}`,
          label: `Deep-dive · ${exp.role || exp.company || 'role'}`,
          detail: `"${clip(second)}" — what was hard about it, and what did you specifically own?`,
          source: 'experience',
        },
        16,
      );
    }
  });

  // Third project + education + certifications (base stops at two projects, ignores the rest).
  const proj3 = (mapping.projects ?? [])[2];
  if (proj3) {
    add(
      highlights,
      {
        id: `hl-proj2-${slug(proj3.name || 'project-2')}`,
        label: proj3.name || 'Project',
        detail: proj3.bullets?.[0]?.text
          ? clip(proj3.bullets[0].text)
          : (proj3.tags ?? []).join(', '),
        source: 'project',
      },
      10,
    );
  }
  const edu = (mapping.education ?? [])[0];
  if (edu && (edu.degree || edu.school)) {
    add(
      highlights,
      {
        id: `hl-edu-${slug(`${edu.degree}-${edu.school}`)}`,
        label: [edu.degree, edu.school].filter(Boolean).join(' · ') || 'Education',
        detail: edu.details?.trim() || [edu.start, edu.end].filter(Boolean).join(' – '),
        source: 'education',
      },
      10,
    );
  }
  const certs = (mapping.certifications ?? []).filter(Boolean);
  if (certs.length) {
    add(
      highlights,
      {
        id: 'hl-certs',
        label: 'Certifications',
        detail: clip(certs.join(', ')),
        source: 'certification',
      },
      10,
    );
  }

  return { summary: base.summary, topSkills, strengths, gaps, probes, highlights };
}

function extractQuestionsThorough(input: AnalysisInput): ExtractedQuestion[] {
  const base = extractQuestions(input);
  const { mapping, match, jobDescription, jobTitle } = input;
  const focus = input.focus ?? [];
  const seen = new Set(base.map((q) => q.id));
  const extra: ExtractedQuestion[] = [];
  const push = (q: ExtractedQuestion) => {
    if (seen.has(q.id)) return;
    seen.add(q.id);
    extra.push(q);
  };

  // Deeper experience mining: more roles, more bullets, an outcome-focused framing.
  (mapping.experience ?? []).slice(0, 6).forEach((exp, i) => {
    (exp.bullets ?? []).slice(0, 3).forEach((bullet, j) => {
      const text = bullet.text?.trim();
      if (!text) return;
      const where = exp.company || exp.role || 'a prior role';
      push({
        id: `tq-exp-${i}-${j}`,
        text: `On "${clip(text, 90)}" at ${where} — what constraints shaped it, and what was the measurable outcome?`,
        category: 'behavioral',
        source: 'experience',
        rationale: `Résumé bullet · ${[exp.role, exp.company].filter(Boolean).join(' · ') || 'experience'}`,
      });
    });
  });

  // Missing-skill ramp framing (complements the default engine's usage framing).
  (match?.missingSkills ?? []).slice(0, 6).forEach((skill, i) => {
    push({
      id: `tq-gap-${i}-${slug(skill)}`,
      text: `If ${skill} were core from day one, how would you ramp in your first week — and how do you know when you’re fluent?`,
      category: categoryForSkill(skill),
      source: 'skill-gap',
      rationale: `Ramp plan for ${skill}`,
    });
  });

  // More JD/title keywords than the default engine surfaces (and reads jobTitle too).
  const roleText = [jobTitle, jobDescription].filter(Boolean).join('. ');
  if (roleText) {
    const skillNames = new Set((mapping.skills ?? []).map((s) => s.name.toLowerCase()));
    jdKeywords(roleText, 16).forEach((keyword, i) => {
      if (skillNames.has(keyword)) return;
      push({
        id: `tq-jd-${i}-${slug(keyword)}`,
        text: `The role leans on "${keyword}". Walk me through the most involved thing you’ve done with it.`,
        category: categoryForSkill(keyword),
        source: 'jd',
        rationale: `Job-description keyword · ${keyword}`,
      });
    });
  }

  // jobTitle-anchored opener (the default engine never reads jobTitle).
  if (jobTitle) {
    push({
      id: 'tq-title',
      text: `For the ${clip(jobTitle, 48)} role specifically, what would you want to own in the first 90 days, and why?`,
      category: 'general',
      source: 'summary',
      rationale: `Target role · ${clip(jobTitle, 48)}`,
    });
  }

  return rankByFocus([...base, ...extra], focus).slice(0, 28);
}

function suggestFollowUpsThorough(
  question: { text: string; category: QuestionCategory },
  ctx: { insights?: ResumeInsights | null },
): FollowUp[] {
  const bank = BY_CATEGORY[question.category] ?? BY_CATEGORY.general;
  // Richer chain: keep the whole category bank rather than trimming to three,
  // then always end on a depth probe, then fold in résumé-derived probes.
  const out: FollowUp[] = bank.map((text, i) => ({ id: `fu-${question.category}-${i}`, text }));

  out.push({
    id: `fu-depth-${question.category}`,
    text: 'Push one level deeper: what is the single riskiest assumption behind that answer?',
  });

  const insights = ctx.insights;
  if (insights) {
    (insights.gaps ?? []).slice(0, 2).forEach((gap, i) => {
      out.push({
        id: `fu-gap-${i}-${slug(gap.label)}`,
        text: `Tie this back to ${gap.label} — the role needs it but the résumé doesn’t show it.`,
      });
    });
    const highlight = insights.highlights?.[0];
    if (highlight) {
      out.push({
        id: `fu-hl-${slug(highlight.label)}`,
        text: `Contrast this with ${highlight.label} — how does that experience shape the answer?`,
      });
    }
  }

  return out.slice(0, 6);
}

/**
 * Second built-in engine. Fully deterministic and offline like the default —
 * honestly "thorough", not "AI": it just does more work per résumé.
 */
export const thoroughProvider: AnalysisProvider = {
  id: 'thorough',
  label: 'Thorough (local)',
  analyzeResume: analyzeResumeThorough,
  extractQuestions: extractQuestionsThorough,
  suggestFollowUps: suggestFollowUpsThorough,
};
