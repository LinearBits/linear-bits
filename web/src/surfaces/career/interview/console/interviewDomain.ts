/**
 * Shared interview domain constants + id helper. Previously inlined in
 * interviewWidgets.tsx; extracted so panels, rubric templates, and recap/debrief
 * all import one source of truth.
 */
import type { QuestionCategory, Recommendation } from '@/platform/api/interviewApi';

export const QUESTION_CATEGORIES: QuestionCategory[] = [
  'general',
  'technical',
  'behavioral',
  'system-design',
  'coding',
];

export const RECOMMENDATIONS: { value: Recommendation; label: string }[] = [
  { value: 'strong_hire', label: 'Strong hire' },
  { value: 'hire', label: 'Hire' },
  { value: 'lean_hire', label: 'Lean hire' },
  { value: 'no_hire', label: 'No hire' },
];

export function recommendationLabel(value: Recommendation): string {
  return RECOMMENDATIONS.find((r) => r.value === value)?.label ?? '';
}

let nseq = 0;
/** Monotonic-ish client id; unique within a session without a uuid dependency. */
export function newId(prefix = 'i'): string {
  return `${prefix}${Date.now().toString(36)}${(nseq++).toString(36)}`;
}
