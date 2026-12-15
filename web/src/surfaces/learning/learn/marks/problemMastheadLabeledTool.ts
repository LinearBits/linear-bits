import '@/surfaces/learning/learn/orbit/orbit.css';
import { cn } from '@/lib/utils/cn';

/** Book masthead plate styling shared by Comments, Save, and Tags. */
export const PROBLEM_BOOK_MASTHEAD_LABELED_TOOL = 'problem-book-masthead__labeled-tool';

export function problemMastheadLabeledToolClasses(active: boolean): string {
  return cn(
    'orb-tool',
    'orb-tool--chip',
    'orb-tool--label',
    PROBLEM_BOOK_MASTHEAD_LABELED_TOOL,
    active && 'orb-tool--on',
  );
}
