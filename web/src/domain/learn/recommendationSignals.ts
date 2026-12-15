import type { Catalog, Item } from '@/content';
import { isRequiredCurriculumItem } from '@/content/courseCompletion';
import type { RecommendationInputs } from './recommendations';

type RecommendationSignals = Pick<RecommendationInputs, 'weakSkills' | 'prerequisiteRepairs'>;

export interface RecommendationItemState {
  mastered: boolean;
  completed: boolean;
}

export interface RecommendationStat {
  attempts: number;
  correct: number;
}

interface SkillSignal {
  attempts: number;
  correct: number;
  candidate: Item | null;
  candidateAccuracy: number;
}

/** A skill is "weak" (and recommendable) when mastery is below this percent. */
export const WEAK_SKILL_MASTERY_CEILING = 80;

/**
 * A learner-readable name for a skill id.
 *
 * `skillIds` default to `[courseId, ...tags]`, so they are slugs. The
 * recommendation reason renders this directly — it used to print the raw id
 * ("Strengthen sliding-window based on your scored evidence.").
 */
function skillLabelFor(catalog: Catalog, skillId: string): string {
  // Optional calls: callers pass narrowed catalog stubs, and the label is
  // cosmetic — a missing lookup must fall back, never throw.
  const named = catalog.getCourse?.(skillId)?.title ?? catalog.getTopic?.(skillId)?.title;
  if (named) return named;
  return skillId
    .split(/[-_]/)
    .filter(Boolean)
    .map((word) => (word.length <= 2 ? word : word[0]!.toUpperCase() + word.slice(1)))
    .join(' ');
}

/**
 * Pure signal builder: callers resolve learning state / stats and pass them in.
 * Domain must not import the persistence store.
 *
 * When `skillMastery` is supplied (server-computed, e.g. from the difficulty
 * model), it decides weakness and drives `masteryPct`; otherwise the builder
 * falls back to the local scored-accuracy heuristic. Candidate item selection
 * always uses local stats so we can point at a concrete unfinished item.
 */
export function buildRecommendationSignals(
  catalog: Catalog,
  stats: Record<string, RecommendationStat>,
  stateFor: (item: Item) => RecommendationItemState,
  skillMastery?: Record<string, number>,
): RecommendationSignals {
  const skills = new Map<string, SkillSignal>();
  for (const item of catalog.items) {
    if (!isRequiredCurriculumItem(item) || !item.pluginId) continue;
    const stat = stats[item.id];
    if (!stat || stat.attempts < 1) continue;
    const unfinished = !stateFor(item).mastered;
    const itemAccuracy = stat.correct / stat.attempts;
    for (const skillId of item.skillIds) {
      const signal = skills.get(skillId) ?? {
        attempts: 0,
        correct: 0,
        candidate: null,
        candidateAccuracy: Number.POSITIVE_INFINITY,
      };
      signal.attempts += stat.attempts;
      signal.correct += stat.correct;
      if (unfinished && itemAccuracy < signal.candidateAccuracy) {
        signal.candidate = item;
        signal.candidateAccuracy = itemAccuracy;
      }
      skills.set(skillId, signal);
    }
  }

  const weakSkills = [...skills.entries()]
    .filter(([, signal]) => signal.candidate !== null)
    .map(([skillId, signal]) => {
      const localPct = Math.round((signal.correct / signal.attempts) * 100);
      const masteryPct = skillMastery?.[skillId] ?? localPct;
      return {
        itemId: signal.candidate!.id,
        title: signal.candidate!.title,
        skillId,
        skillLabel: skillLabelFor(catalog, skillId),
        masteryPct,
      };
    })
    .filter((weak) => weak.masteryPct < WEAK_SKILL_MASTERY_CEILING);

  const completed = (itemId: string): boolean => {
    const item = catalog.getItem(itemId);
    return item ? stateFor(item).completed : false;
  };
  // Only items the learner already tried are "blocked". Every untouched item of
  // an unfinished curriculum has an incomplete prerequisite, so without this
  // a repair always won and the next-core pick could never surface. Catalog
  // order keeps the list in curriculum order for the selector.
  const prerequisiteRepairs = catalog.items.flatMap((blocked) => {
    if (!isRequiredCurriculumItem(blocked) || completed(blocked.id)) return [];
    if (!((stats[blocked.id]?.attempts ?? 0) > 0)) return [];
    const missing = blocked.prereqs
      .map((itemId) => catalog.getItem(itemId))
      .find((item): item is Item =>
        Boolean(item && isRequiredCurriculumItem(item) && !completed(item.id)),
      );
    return missing
      ? [
          {
            itemId: missing.id,
            title: missing.title,
            blockedItemId: blocked.id,
            blockedItemTitle: blocked.title,
          },
        ]
      : [];
  });

  return { weakSkills, prerequisiteRepairs };
}
