import { BrainIcon, ListOrderedIcon, type LucideIcon } from 'lucide-react';
import type { Item } from '@/content';
import { problemContentIdForItem } from '@/content/catalog';
import { getPatternLesson } from '@/content/patternLessons';
import { patternsForTags } from '@/content/patterns';

export type DesignBoardTabId = 'steps' | 'pattern';

/** Shape matches CompactSegmentedTab so the strip renders these directly. */
export interface DesignBoardTab {
  id: DesignBoardTabId;
  label: string;
  meta: string;
  color: string;
  Icon: LucideIcon;
}

const STEPS_TAB: DesignBoardTab = {
  id: 'steps',
  label: 'Steps',
  meta: 'Algorithm, one move at a time',
  color: 'var(--accent)',
  Icon: ListOrderedIcon,
};

const PATTERN_TAB: DesignBoardTab = {
  id: 'pattern',
  label: 'Pattern',
  meta: 'Pattern guide',
  color: 'var(--accent)',
  Icon: BrainIcon,
};

/**
 * Tabs available on the desktop studio design board.
 * Design problems keep Steps; every board picks up Pattern when that lesson
 * is authored.
 */
export function designBoardTabs(item: Item): DesignBoardTab[] {
  const tabs: DesignBoardTab[] = isDesignProblem(item) ? [STEPS_TAB] : [];

  // The tab hosts the playbook for the leading card, so it is only worth offering
  // when that lesson exists — topic cards (arrays, strings, design…) carry none.
  const [primaryPattern] = patternsForTags(item.tags);
  if (primaryPattern && getPatternLesson(primaryPattern.id)) tabs.push(PATTERN_TAB);

  return tabs;
}

export function isDesignProblem(item: Pick<Item, 'id' | 'pluginId' | 'courseId'>): boolean {
  const problemId = problemContentIdForItem(item);
  return item.courseId === 'design' || problemId.startsWith('prep-design-');
}
