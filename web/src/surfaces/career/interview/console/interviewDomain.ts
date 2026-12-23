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

/** Client id; unique within a session without module-level counter state. */
export function newId(prefix = 'i'): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `${prefix}${uuid.replace(/-/g, '').slice(0, 12)}`;
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}
