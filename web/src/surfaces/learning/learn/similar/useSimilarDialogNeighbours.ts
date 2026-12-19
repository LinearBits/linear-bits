import { useMemo } from 'react';
import { useCatalog } from '@/content/catalogLive';
import {
  hasGeneratedSimilarKin,
  useSimilarProblems,
  type SimilarProblem,
  type SimilarRelation,
} from '@/content/similarProblems';
import type { Item } from '@/content/types';
import { TWO_POINTER_MEMORY_BY_ID } from '@/content/twoPointerMemoryFamily';
import { getPackProblemStudy } from '@/core/packAnimations';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { fillByTags, hasTagMatch } from './similarKinship';

const SIMILAR_DIALOG_LIMIT = 8;

/**
 * Section order. Nearby-in-the-path (`curriculum`) stays out of the dialog.
 */
export const SIMILAR_DIALOG_RELATIONS = [
  'echo',
  'technique',
  'pattern',
  'family',
] as const satisfies readonly SimilarRelation[];

type SimilarDialogRelation = (typeof SIMILAR_DIALOG_RELATIONS)[number];

export function isSimilarDialogRelation(
  relation: SimilarRelation,
): relation is SimilarDialogRelation {
  return (SIMILAR_DIALOG_RELATIONS as readonly string[]).includes(relation);
}

type SimilarSource = Pick<
  Item,
  'id' | 'pluginId' | 'difficulty' | 'tags' | 'courseId' | 'topicId'
> &
  Partial<Pick<Item, 'skillIds'>>;

function packNeighbours(items: readonly Item[], ids: readonly string[]): SimilarProblem[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  return ids.flatMap((id) => {
    const item = byId.get(id);
    if (!item || item.kind !== 'problem') return [];
    return [
      {
        itemId: item.id,
        title: item.title,
        ...(item.difficulty ? { difficulty: item.difficulty } : {}),
        ...(item.locked ? { locked: item.locked } : {}),
        ...(item.unlock ? { unlock: item.unlock } : {}),
        relation: 'family',
        relationLabel: 'Same course',
      },
    ];
  });
}

/**
 * Whether the Similar trigger belongs on this problem: the flag is on and the
 * dialog would list someone — a generated non-curriculum neighbour or a
 * tag-filled one. Never loads the generated map, so every problem page can ask.
 */
export function useSimilarProblemsOffered(item: SimilarSource): boolean {
  const enabled = useFeatureFlag('similar_problems');
  const { catalog } = useCatalog();
  const hasKin = useMemo(() => {
    const similar = getPackProblemStudy(item.id)?.similar;
    if (similar) return similar.some((id) => catalog.getItem(id)?.kind === 'problem');
    return (
      TWO_POINTER_MEMORY_BY_ID.has(item.pluginId ?? '') ||
      TWO_POINTER_MEMORY_BY_ID.has(item.id) ||
      hasGeneratedSimilarKin(item) ||
      hasTagMatch(catalog.items, item)
    );
  }, [catalog, item]);
  return enabled && hasKin;
}

/**
 * The neighbour list the Similar dialog actually shows. Curriculum-only
 * neighbours are not similar problems, so a problem with none of these is empty.
 */
export function useSimilarDialogNeighbours(item: SimilarSource): SimilarProblem[] {
  const generated = useSimilarProblems(item, SIMILAR_DIALOG_LIMIT);
  const { catalog } = useCatalog();
  return useMemo(
    () => similarDialogNeighbours(catalog.items, item, generated),
    [catalog.items, generated, item],
  );
}

export function similarDialogNeighbours(
  items: readonly Item[],
  item: SimilarSource,
  generated: readonly SimilarProblem[],
): SimilarProblem[] {
  const authored = getPackProblemStudy(item.id)?.similar;
  if (authored) return packNeighbours(items, authored);
  const onlyEchoOrCurriculum = generated.every(
    (neighbour) => neighbour.relation === 'echo' || neighbour.relation === 'curriculum',
  );
  const nonCurriculum = generated.filter((neighbour) => neighbour.relation !== 'curriculum');
  let methodMatches: SimilarProblem[] | undefined;
  if (onlyEchoOrCurriculum) {
    methodMatches = fillByTags(items, item, [], SIMILAR_DIALOG_LIMIT);
    if (
      methodMatches.length === SIMILAR_DIALOG_LIMIT &&
      methodMatches.every((neighbour) => neighbour.relation === 'technique')
    ) {
      return methodMatches;
    }
  }
  const neighbours =
    nonCurriculum.length === 0 && methodMatches
      ? methodMatches
      : fillByTags(items, item, nonCurriculum, SIMILAR_DIALOG_LIMIT);
  return neighbours.filter((neighbour) => isSimilarDialogRelation(neighbour.relation));
}
