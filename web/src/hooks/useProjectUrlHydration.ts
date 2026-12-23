import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ProblemPlugin } from '@/core/types';
import { getLiveCatalog } from '@/content/catalogStore';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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

  const runtime = useAppRuntime();
  const hubRoute = route === 'learn' || route === 'plans' || route === 'learn-memory';
  if (hubRoute && !problemFocused) {
    pendingProjectHydration.current = false;
  }
  const projectStateQuery = useQuery(
    {
      queryKey: ['project-state-module'],
      queryFn: () => import('@/store/project-state'),
      enabled: pendingProjectHydration.current && !(hubRoute && !problemFocused),
      staleTime: Infinity,
    },
    runtime.queryClient,
  );

  useEffect(() => {
    if (hubRoute && !problemFocused) {
      pendingProjectHydration.current = false;
      return;
    }
    if (!pendingProjectHydration.current) return;
    if (projectStateQuery.isError) {
      pendingProjectHydration.current = false;
      pushToast("Couldn't open that shared link — it looks corrupted or out of date.", 'bad');
      return;
    }
    if (!projectStateQuery.data) return;

    const { loadProjectFromUrl } = projectStateQuery.data;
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
      if (s.item && getLiveCatalog(runtime).getItem(s.item)) {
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
    const applyTimer = window.setTimeout(() => {
      canvasAppliedRef.current = true;
      canvasProject.applyProjectState(project);
      pendingProjectHydration.current = false;
      setCanvasApplied(true);
    }, 100);

    return () => {
      window.clearTimeout(applyTimer);
    };
  }, [
    activeItemId,
    canvasProject,
    enterCanvas,
    focusedItemId,
    hubRoute,
    openProblem,
    plugin,
    problemFocused,
    projectStateQuery.data,
    projectStateQuery.isError,
    pushToast,
    runtime,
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
