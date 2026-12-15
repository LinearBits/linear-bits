import type { ProblemPlugin } from '@/core/types';
import { useProblemSampleInput } from './useProblemSampleInput';
import { useProjectUrlHydration } from './useProjectUrlHydration';
import { useWorkspaceUrlSync } from './useWorkspaceUrlSync';

/**
 * Two-way sync between the URL and the workspace's per-problem view state, extracted
 * from Workspace: which sample `input` is selected (+ custom edits), one-time project
 * hydration from a `?state=` link, and writing readable query params on every change.
 * Composes focused composables for sample input selection, project hydration, and URL writing.
 */
export function useWorkspaceUrlState(
  plugin: ProblemPlugin<any, any> | undefined,
  activeItemId: string,
  animationId?: string,
) {
  const { inputId, setInputId, customInput, setCustomInput, selectInput } = useProblemSampleInput(
    plugin,
    activeItemId,
  );

  const { pendingProjectHydration, shareHydratedRef, canvasProject, canvasApplied } =
    useProjectUrlHydration({
      activeItemId,
      plugin,
      setInputId,
    });

  useWorkspaceUrlSync({
    activeItemId,
    inputId,
    defaultInputId: plugin?.inputs[0]?.id,
    animationId,
    pluginNumber: plugin?.meta.number,
    pendingProjectHydration,
    shareHydratedRef,
    canvasProject,
    canvasApplied,
  });

  return { inputId, customInput, setCustomInput, selectInput };
}
