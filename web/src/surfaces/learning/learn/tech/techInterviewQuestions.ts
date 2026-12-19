import type { TechSkillDef } from '@/content/techSkills.data';

export const KIND_LABELS: Record<string, string> = {
  concept: 'Concept',
  tradeoff: 'Trade-off',
  pitfall: 'Pitfall',
  debugging: 'Debugging',
  system_design: 'System Design',
  resume_verify: 'Resume Verify',
};

export interface FlattenedInterviewQuestion {
  skill: TechSkillDef;
  id: string;
  kind: string;
  difficulty: 'core' | 'production' | 'staff';
  question: string;
  whyAsked: string;
  keyPoints: readonly string[];
  conciseAnswer: string;
  deepAnswer: string;
  redFlags: readonly string[];
  followUps: readonly string[];
  roles: readonly string[];
  source: 'curated' | 'derived';
}

export function flattenInterviewQuestions(
  skills: readonly TechSkillDef[],
): FlattenedInterviewQuestion[] {
  const out: FlattenedInterviewQuestion[] = [];
  for (const skill of skills) {
    if (skill.interviewQuestions?.length) {
      for (const q of skill.interviewQuestions) {
        out.push({
          skill,
          id: q.id,
          kind: q.kind,
          difficulty: q.difficulty,
          question: q.question,
          whyAsked: q.whyAsked,
          keyPoints: q.keyPoints,
          conciseAnswer: q.conciseAnswer,
          deepAnswer: q.deepAnswer,
          redFlags: q.redFlags,
          followUps: q.followUps,
          roles: q.roles ?? [],
          source: q.source,
        });
      }
    } else {
      for (const [idx, angle] of (skill.interviewAngles ?? []).entries()) {
        out.push({
          skill,
          id: `${skill.id}-angle-${idx}`,
          kind: 'concept',
          difficulty: 'production',
          question: angle.prompt,
          whyAsked: `Verifies applied depth in ${skill.name}.`,
          keyPoints: (skill.reviewPoints ?? []).slice(0, 3).map((rp) => rp.point),
          conciseAnswer: angle.notes ?? skill.summary,
          deepAnswer: angle.notes ?? skill.summary,
          redFlags: [],
          followUps: [],
          roles: [],
          source: 'derived',
        });
      }
    }
  }
  return out;
}
