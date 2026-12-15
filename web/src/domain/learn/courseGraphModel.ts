import { isRequiredCurriculumItem } from '@/content/courseCompletion';
import type { Item } from '@/content/types';
import type { GraphInputs, MapNodeStatus } from './mapTypes';

export interface AtlasLabDef {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  meta: string;
}

/** Learner status for one item, derived from the injected signals. */
export function itemMapStatus(item: Item, inputs: GraphInputs): MapNodeStatus {
  // Shared verdict, not the painted bit: static catalogs paint nothing and a
  // stale guest snapshot outlives sign-in.
  const verdict = inputs.lockVerdict(item.id);
  if (verdict.locked || verdict.reason !== undefined) return 'locked';
  const mastered = inputs.isMastered(item.id);
  const complete = inputs.isComplete(item.id);
  // Retention work surfaces for completed or mastered items with a due card.
  if ((mastered || complete) && inputs.reviewDue(item.id)) return 'review-due';
  if (mastered) return 'mastered';
  // Optional banks (practice, reference) never sit behind the prerequisite ladder.
  if (isRequiredCurriculumItem(item) && !inputs.unlocked(item.id)) return 'locked';
  if (complete || inputs.attempted(item.id)) return 'in-progress';
  return 'available';
}
