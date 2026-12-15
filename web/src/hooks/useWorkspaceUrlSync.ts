import { useEffect, useRef } from 'react';
import { readShareFromUrl, writeShareToUrl } from '@/store/navigation';
import {
  useWorkspaceAppearance,
  useWorkspaceChrome,
  useWorkspaceNavigation,
  type CanvasProjectApi,
} from '@/store/workspace';

export interface UseWorkspaceUrlSyncOptions {
  activeItemId: string;
  inputId: string;
  defaultInputId?: string | undefined;
  animationId?: string | undefined;
  pluginNumber?: string | undefined;
  pendingProjectHydration: React.MutableRefObject<boolean>;
  shareHydratedRef: React.MutableRefObject<boolean>;
  canvasProject: CanvasProjectApi | null;
  canvasApplied: boolean;
}

/**
 * Persists problem, example, mode, and appearance settings in the URL query string
 * so browser refresh reopens the exact view.
 * Preserves room/sessionKind and studio tab/drill/coach across rewrites.
 */
export function useWorkspaceUrlSync({
  activeItemId,
  inputId,
  defaultInputId,
  animationId,
  pluginNumber,
  pendingProjectHydration,
  shareHydratedRef,
  canvasProject,
  canvasApplied,
}: UseWorkspaceUrlSyncOptions) {
  const { mode, route, problemFocused, hubPage, activeTrackId, activeCategoryId } =
    useWorkspaceNavigation();
  const { theme, palette, themePreset } = useWorkspaceAppearance();
  const { dir } = useWorkspaceChrome();

  const prevItemIdRef = useRef(activeItemId);

  useEffect(() => {
    if (pendingProjectHydration.current && !shareHydratedRef.current) return;
    // Share fields hydrate before the canvas apply, and a rewrite in that window
    // publishes a URL that no longer describes the shared board. Only wait when
    // the canvas is mounted, so a non-canvas share is never blocked on it.
    if (pendingProjectHydration.current && canvasProject && !canvasApplied) return;

    const preserved = readShareFromUrl();
    const roomFields = {
      ...(preserved?.room ? { room: preserved.room } : {}),
      ...(preserved?.sessionKind ? { sessionKind: preserved.sessionKind } : {}),
    };
    const itemChanged = prevItemIdRef.current !== activeItemId;
    prevItemIdRef.current = activeItemId;
    const studioFields = itemChanged
      ? {}
      : {
          ...(preserved?.tab ? { tab: preserved.tab } : {}),
          ...(preserved?.drill ? { drill: preserved.drill } : {}),
          ...(preserved?.coach ? { coach: preserved.coach } : {}),
        };

    if (mode === 'visualize' && !problemFocused) {
      writeShareToUrl({
        mode,
        focus: 'canvas',
        variant: 'interview' as const,
        theme,
        palette,
        themePreset,
        dir,
        ...roomFields,
      });
      return;
    }

    if (problemFocused && activeItemId) {
      writeShareToUrl({
        item: activeItemId,
        ...(pluginNumber ? { id: pluginNumber } : {}),
        ...(inputId && inputId !== defaultInputId ? { input: inputId } : {}),
        ...(animationId ? { animation: animationId } : {}),
        mode,
        focus: 'problem',
        theme,
        palette,
        themePreset,
        dir,
        ...studioFields,
        ...roomFields,
      });
      return;
    }

    writeShareToUrl({
      ...(route === 'workspace' &&
      (hubPage === 'dashboard' || hubPage === 'gallery' || hubPage === 'plans')
        ? { page: hubPage }
        : {}),
      ...(route === 'workspace' && activeTrackId ? { trackId: activeTrackId } : {}),
      ...(route === 'workspace' && activeCategoryId ? { categoryId: activeCategoryId } : {}),
      theme,
      palette,
      themePreset,
      dir,
    });
  }, [
    activeItemId,
    inputId,
    animationId,
    mode,
    route,
    theme,
    palette,
    themePreset,
    dir,
    problemFocused,
    pluginNumber,
    defaultInputId,
    hubPage,
    activeTrackId,
    activeCategoryId,
    canvasProject,
    canvasApplied,
    pendingProjectHydration,
    shareHydratedRef,
  ]);
}
