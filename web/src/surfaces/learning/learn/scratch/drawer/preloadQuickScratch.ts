import { preloadableLazy } from '@/shell/preloadableLazy';
import { ensureLearnStudioCssLoaded, ensureTypeAlongCssLoaded } from '@/styles/ensureWorkspaceCss';

/**
 * Shared preloadable chunks for the Quick Scratch drawer and its code editor.
 * Keeping these in a leaf module lets trigger buttons (like ProblemScratchButton)
 * warm the body, CodeMirror, and workspace stylesheets on hover/focus without
 * pulling the drawer or editor statically into the shell bundle.
 */
export const QuickScratchDrawerBody = preloadableLazy(() =>
  import('./QuickScratchDrawerBody').then((module) => module.QuickScratchDrawerBody),
);

export const ScratchCodeMirrorEditor = preloadableLazy(() =>
  import('@/components/code/CodeMirrorEditor').then((module) => module.CodeMirrorEditor),
);

export function preloadQuickScratchDrawer(): void {
  if (import.meta.env.MODE === 'test') return;
  void QuickScratchDrawerBody.preload().catch(() => undefined);
  void ScratchCodeMirrorEditor.preload().catch(() => undefined);
  void ensureLearnStudioCssLoaded().catch(() => undefined);
  void ensureTypeAlongCssLoaded().catch(() => undefined);
}
