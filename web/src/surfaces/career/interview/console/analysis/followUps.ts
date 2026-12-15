/**
 * Deterministic follow-up suggestions for the active question — 2-3 sharper
 * probes chosen by question category, enriched with a résumé gap when available.
 */
import type { QuestionCategory } from '@/platform/api/interviewApi';
import type { FollowUp, ResumeInsights } from './types';
import { slug } from './text';

export const BY_CATEGORY: Record<QuestionCategory, string[]> = {
  general: [
    'What would you have done differently with hindsight?',
    'What signal tells you that was actually the right call?',
  ],
  behavioral: [
    'What was your specific contribution versus the team’s?',
    'What did you learn, and how did it change how you work?',
    'How did you handle the disagreement or pushback?',
  ],
  technical: [
    'What were the main trade-offs, and why did you pick this one?',
    'How would this change at 10× the scale or load?',
    'How did you test it and catch failure modes?',
  ],
  'system-design': [
    'Where does this design fail first, and how do you detect it?',
    'How do you keep it observable and recover from a partial outage?',
    'What did you deliberately leave out, and why?',
  ],
  coding: [
    'What is the time/space complexity, and can it be tightened?',
    'Which edge cases would break a naïve version?',
    'How would you make this production-ready?',
  ],
};

export function suggestFollowUps(
  question: { text: string; category: QuestionCategory },
  ctx: { insights?: ResumeInsights | null },
): FollowUp[] {
  const base = BY_CATEGORY[question.category] ?? BY_CATEGORY.general;
  const out: FollowUp[] = base.slice(0, 3).map((text, i) => ({
    id: `fu-${question.category}-${i}`,
    text,
  }));

  const gap = ctx.insights?.gaps?.[0];
  if (gap) {
    out.push({
      id: `fu-gap-${slug(gap.label)}`,
      text: `Connect this to ${gap.label} — the role needs it but the résumé doesn’t show it.`,
    });
  }
  return out.slice(0, 4);
}
