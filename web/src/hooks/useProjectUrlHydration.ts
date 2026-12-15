import { useEffect, useRef, useState } from 'react';
import type { ProblemPlugin } from '@/core/types';
import { catalog } from '@/content/catalogStore';
import {
  normalizeThemePreset,
  useWorkspaceAppearance,
  useWorkspaceCanvasProject,
  useWorkspaceChrome,
  useWorkspaceNavigation,
} from '@/store/workspace';
import { useToast } from '@linearbits/shared/ui/toast';

export interface UseProjectUrlHydrationOptions {
  activeItemId: string;
  plugin: ProblemPlugin<any, any> | undefined;
  setInputId: (id: string) => void;
}

/**
 * Handles one-time project hydration from a `?state=` query parameter (lz-string).
 * Manages the multi-stage hydration lifecycle: route/item/mode navigation,
 * appearance and input settings, and delayed canvas project state application.
 */
export function useProjectUrlHydration({
  activeItemId,
  plugin,
  setInputId,
}: UseProjectUrlHydrationOptions) {
  const {
    openProblem,
    enterCanvas,
    setMode,
    route,
    problemFocused,
    activeItemId: focusedItemId,
  } = useWorkspaceNavigation();
  const { setTheme, setPalette, setThemePreset } = useWorkspaceAppearance();
  const { setDir } = useWorkspaceChrome();
  const canvasProject = useWorkspaceCanvasProject();
  const { push: pushToast } = useToast();

  const shareHydratedRef = useRef(false);
  const inputHydratedRef = useRef(false);
  const canvasAppliedRef = useRef(false);
  const [canvasApplied, setCanvasApplied] = useState(false);
  const pendingProjectHydration = useRef(
    typeof location !== 'undefined' && new URLSearchParams(location.search).has('state'),
  );

  useEffect(() => {
    const hubRoute =
      route === 'learn' || route === 'plans' || route === 'scenes' || route === 'memory-rooms';
    if (hubRoute && !problemFocused) {
      pendingProjectHydration.current = false;
      return;
    }
    if (!pendingProjectHydration.current) return;

    let cancelled = false;
    let applyTimer: number | undefined;
    void import('@/store/project-state')
      .then(({ loadProjectFromUrl }) => {
        if (cancelled) return;
        const project = loadProjectFromUrl();
        if (!project?.share) {
          pendingProjectHydration.current = false;
          if (new URLSearchParams(location.search).has('state')) {
            pushToast("Couldn't open that shared link — it looks corrupted or out of date.", 'bad');
          }
          return;
        }

        const s = project.share;
        if (!shareHydratedRef.current) {
          shareHydratedRef.current = true;
          // `state` is preserved across route rewrites, so leaving the studio and
          // opening another item (map card, search, sidebar) remounts this hook
          // with the link still pending. The problem the learner just chose wins
          // over the one frozen in the snapshot. problemFocused separates a real
          // choice from the placeholder item a canvas-only link boots on.
          if (problemFocused && focusedItemId && s.item && focusedItemId !== s.item) {
            pendingProjectHydration.current = false;
            return;
          }
          if (s.item && catalog.getItem(s.item)) {
            openProblem(s.item);
          }
          if (s.focus === 'canvas' || (s.mode === 'visualize' && !s.item)) {
            enterCanvas();
          } else if (s.mode === 'visualize') {
            setMode('visualize');
          } else if (s.mode === 'learn' || s.mode === 'practice' || s.mode === 'code') {
            setMode('learn');
          } else if (s.mode === 'play') {
            setMode('play');
          }
          if (s.theme) setTheme(s.theme === 'light' ? 'light' : 'dark');
          if (s.palette) setPalette(s.palette === 'cb' ? 'cb' : 'default');
          if (s.themePreset) setThemePreset(normalizeThemePreset(s.themePreset));
          if (s.dir === 'TB' || s.dir === 'LR') setDir(s.dir);
        }

        if (!inputHydratedRef.current) {
          if (!s.input) {
            inputHydratedRef.current = true;
          } else if (!s.item || s.item === activeItemId) {
            if (plugin?.inputs.some((candidate) => candidate.id === s.input)) {
              setInputId(s.input);
            }
            if (plugin) inputHydratedRef.current = true;
          }
        }

        const expectsCanvas =
          s.focus === 'canvas' || (s.mode === 'visualize' && !s.item) || Boolean(canvasProject);
        if (!expectsCanvas && inputHydratedRef.current) {
          pendingProjectHydration.current = false;
          return;
        }
        if (canvasAppliedRef.current || !canvasProject) return;
        // Claim the apply only once it has actually run. Marking it here instead
        // meant the cleanup below (which fires as soon as openProblem above moves
        // activeItemId) cancelled the timer while the re-run saw the work as done,
        // so the shared project silently never landed on the canvas.
        applyTimer = window.setTimeout(() => {
          canvasAppliedRef.current = true;
          canvasProject.applyProjectState(project);
          pendingProjectHydration.current = false;
          setCanvasApplied(true);
        }, 100);
      })
      .catch(() => {
        if (cancelled) return;
        pendingProjectHydration.current = false;
        pushToast("Couldn't open that shared link — it looks corrupted or out of date.", 'bad');
      });

    return () => {
      cancelled = true;
      if (applyTimer != null) window.clearTimeout(applyTimer);
    };
  }, [
    activeItemId,
    canvasProject,
    enterCanvas,
    focusedItemId,
    openProblem,
    plugin,
    problemFocused,
    pushToast,
    route,
    setDir,
    setInputId,
    setMode,
    setPalette,
    setTheme,
    setThemePreset,
  ]);

  return {
    pendingProjectHydration,
    shareHydratedRef,
    canvasProject,
    canvasApplied,
  };
}
