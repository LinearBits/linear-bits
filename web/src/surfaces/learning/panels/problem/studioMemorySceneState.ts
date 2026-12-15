import { useCallback, useMemo } from 'react';
import {
  hydrateStudioMemoryScene,
  memoryScenePayload,
  type StudioMemorySceneCard,
  type StudioMemorySceneDraft,
} from '@/lib/memory/memoryScene';
import {
  clearSceneProblemMemoryCard,
  readProblemMemoryCard,
  useProblemMemoryCard,
  writeSceneProblemMemoryCard,
} from '@/store/persistence/problemMemoryCards';

// The scene schema itself lives in `@/lib/memory/memoryScene` so the persistence
// layer validates against the same rules the studio renders with. Re-exported here
// so existing studio imports keep working.
export { createEmptyStudioMemoryScene, hydrateStudioMemoryScene } from '@/lib/memory/memoryScene';
export type {
  MemorySceneShapeKind,
  MemorySceneColorId,
  MemorySceneBackgroundId,
  MemorySceneTemplateId,
  MemorySceneShape,
  StudioMemorySceneCard,
  StudioMemorySceneDraft,
} from '@/lib/memory/memoryScene';

export function readStudioMemoryScene(itemId: string): StudioMemorySceneCard {
  const scene = readProblemMemoryCard(itemId)?.scene;
  return hydrateStudioMemoryScene(scene ? { ...scene.payload, updatedAt: scene.updatedAt } : null);
}

export function writeStudioMemoryScene(
  itemId: string,
  value: StudioMemorySceneDraft | StudioMemorySceneCard,
  updatedAt = Date.now(),
): StudioMemorySceneCard {
  const next = hydrateStudioMemoryScene({ ...value, updatedAt });
  writeSceneProblemMemoryCard(itemId, memoryScenePayload(next), next.updatedAt);
  return next;
}

export function useStudioMemoryScene(
  itemId: string,
): [StudioMemorySceneCard, (value: StudioMemorySceneDraft | StudioMemorySceneCard) => void] {
  const scene = useProblemMemoryCard(itemId)?.scene;
  const value = useMemo(
    () => hydrateStudioMemoryScene(scene ? { ...scene.payload, updatedAt: scene.updatedAt } : null),
    [scene],
  );
  const setValue = useCallback(
    (next: StudioMemorySceneDraft | StudioMemorySceneCard) => {
      writeStudioMemoryScene(itemId, next);
    },
    [itemId],
  );
  return [value, setValue];
}

export function clearStudioMemoryScene(itemId: string): void {
  clearSceneProblemMemoryCard(itemId);
}
