/**
 * Registers the Memory Language UI with the Learn hosts that open it: the
 * City Decoder quiz (rooms, landing, Bible page), a room's expanded key (mind
 * maps, room previews), the similar-problems dialog and the problem masthead's
 * memory-room chip. Each loads lazily through `@/shell/memoryLanguageChunks`,
 * so those hosts never import the suite.
 */
import { lazy, Suspense, type ComponentType } from 'react';
import {
  registerSurfaceSlots,
  type ProblemMemoryRoomButtonSlotProps,
} from '@/components/shared/surfaceSlotRegistry';
import { registerMemoryHubHosts } from '@/lib/memory/memoryHubHosts';
import { registerMemoryLanguageQuizDialog } from '@/lib/memory/memoryLanguageQuizHost';
import {
  registerMemoryRoomKeyExplorer,
  registerProblemSimilarDialog,
  type ProblemSimilarDialogProps,
} from '@/lib/memory/memoryRoomHost';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  loadCityWorldStage,
  loadGrammarSpecDrawer,
  loadMemoryLanguageBiblePage,
  loadMemoryLanguageQuizDialog,
  loadMemoryRoomKeyExplorer,
  loadPalaceWorldStage,
  loadPatternVerseGallery,
  loadProblemMemoryRoomButton,
  loadProblemSimilarDialog,
  prefetchMemoryRooms,
} from '@/shell/memoryLanguageChunks';

registerMemoryHubHosts({
  patternVerse: loadPatternVerseGallery,
  bible: () =>
    loadMemoryLanguageBiblePage().then((module) => ({ default: module.MemoryLanguageBiblePage })),
  grammarDrawer: () =>
    loadGrammarSpecDrawer().then((module) => ({ default: module.GrammarSpecDrawer })),
  rooms: () => prefetchMemoryRooms().then((module) => ({ default: module.MemoryRoomsContent })),
  cityStage: () => loadCityWorldStage(),
  palaceStage: () => loadPalaceWorldStage(),
});

export function registerMemoryLanguageHosts(runtime: AppRuntime): void {
  registerMemoryLanguageQuizDialog(
    () =>
      loadMemoryLanguageQuizDialog().then((module) => ({
        default: module.MemoryLanguageQuizDialog,
      })),
    runtime,
  );

  registerMemoryRoomKeyExplorer(
    () =>
      loadMemoryRoomKeyExplorer().then((module) => ({
        default: module.MemoryRoomExpandedKeyExplorer,
      })),
    runtime,
  );

  registerProblemSimilarDialog(
    () =>
      loadProblemSimilarDialog().then((module) => ({
        // The dialog takes the catalog Item that `ProblemSimilarButton` hands it.
        default: module.ProblemSimilarDialog as ComponentType<ProblemSimilarDialogProps>,
      })),
    runtime,
  );
}

const LazyProblemMemoryRoomButton = lazy(() =>
  loadProblemMemoryRoomButton().then((module) => ({ default: module.ProblemMemoryRoomButton })),
);

function ProblemMemoryRoomButtonSlot(props: ProblemMemoryRoomButtonSlotProps) {
  return (
    <Suspense fallback={null}>
      <LazyProblemMemoryRoomButton {...props} />
    </Suspense>
  );
}

registerSurfaceSlots({ ProblemMemoryRoomButton: ProblemMemoryRoomButtonSlot });
