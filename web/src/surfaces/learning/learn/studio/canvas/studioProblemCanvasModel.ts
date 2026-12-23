import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { readShareFromUrl } from '@/store/navigation';
import {
  canonicalStudioStage,
  getCarriedStage,
  studioStageFromShare,
  writeStudioStageShare,
} from '@/store/study/studioStageCarry';

export { canonicalStudioStage, studioStageFromShare, writeStudioStageShare };

function heroKind(stage: string): string {
  // Understand is one full-page node that splits Brief | design board internally.
  if (stage === 'overview') return 'overview';
  return stage;
}

export function getStudioWorkspaceKind(
  activeStage: string,
  _selectedPatternLessonId: string | null,
  _mobileSingleStage = false,
): string {
  // Pattern lessons expand inline under Pattern chips in the problem aside —
  // they no longer replace the studio workspace node.
  // Understand is always the full-page overview composite (Brief | design board),
  // including phones — StudioSplitLayout stacks the columns there.
  return heroKind(canonicalStudioStage(activeStage));
}

/**
 * Opening stage for a studio open. The URL owns it: without `?tab=` every link
 * lands on Understand — the problem book — rather than resuming whatever stage
 * this problem was left on. Sequential next/prev is the one in-app exception; it
 * arms a carry so the stage travels with the pager.
 */
export function seedStudioStage(runtime: AppRuntime = currentAppRuntime()): string {
  return canonicalStudioStage(readShareFromUrl()?.tab ?? getCarriedStage(runtime) ?? 'overview');
}
