import { useCallback, type MutableRefObject } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { Edge } from '@xyflow/react';
import type { LayoutVisualizeOptions } from '@/lib/canvas/layoutPrefs';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { consumePendingProblemDrop } from '@/store/canvas';
import { getStudioState } from '@/store/interview/studioStore';
import type { CanvasMode, ProblemPlugin } from '../../../core/types';
import { buildCanvasFrame, type CanvasFrameInput } from './frame';
import { anchorFrameAtPointer } from './frame/framePlacement';
import type { useCanvasLayoutPersistence } from './hooks';

type LayoutPersistence = ReturnType<typeof useCanvasLayoutPersistence>;

interface UseCanvasStageBuildForOptions {
  plugin: ProblemPlugin<any, any>;
  itemId: string;
  mode: CanvasMode;
  standalone: boolean;
  isInterviewCanvas: boolean;
  studyBoard?: boolean;
  layoutPreset: NonNullable<LayoutVisualizeOptions['preset']>;
  viewportSize: () => { width: number; height: number };
  dir: CanvasFrameInput['dir'];
  edgeOpts: CanvasFrameInput['edgeOpts'];
  collabActiveRef: MutableRefObject<boolean>;
  layoutRef: LayoutPersistence['layoutRef'];
  removedRef: LayoutPersistence['removedRef'];
  removedEdgesRef: LayoutPersistence['removedEdgesRef'];
}

/**
 * The stage's frame builder: `layoutOpts` for the current mode, and `buildFor`,
 * which assembles the node+edge set for a mode respecting removals, dagre layout,
 * and saved positions/sizes. Pure assembly lives in buildCanvasFrame; this only
 * supplies the current per-mode removal/layout refs.
 */
export function useCanvasStageBuildFor({
  plugin,
  itemId,
  mode,
  standalone,
  isInterviewCanvas,
  studyBoard = false,
  layoutPreset,
  viewportSize,
  dir,
  edgeOpts,
  collabActiveRef,
  layoutRef,
  removedRef,
  removedEdgesRef,
}: UseCanvasStageBuildForOptions) {
  const runtime = useAppRuntime();
  const layoutOpts = useCallback(
    () =>
      ({
        ...(mode === 'visualize' ? { preset: layoutPreset, viewport: viewportSize() } : {}),
      }) satisfies LayoutVisualizeOptions,
    [mode, layoutPreset, viewportSize],
  );

  const buildFor = useCallback(
    (m: CanvasMode, k: string): { nodes: PanelFlowNode[]; edges: Edge[] } => {
      const removed = removedRef.current[k];
      const removedEdges = removedEdgesRef.current[k];
      const saved = layoutRef.current[k];
      const built = buildCanvasFrame(plugin, m, {
        ...(removed ? { removed } : {}),
        ...(removedEdges ? { removedEdges } : {}),
        ...(saved ? { saved } : {}),
        seedProblemCanvas: !standalone,
        seedInterviewCanvas: isInterviewCanvas,
        seedStudyBoard: studyBoard && isInterviewCanvas,
        // Fresh solo boots get the setup board; joins/rejoins — and practice
        // runs, which mimic a live room — get the live one.
        seedInterviewPrep:
          isInterviewCanvas &&
          !studyBoard &&
          !collabActiveRef.current &&
          !getStudioState(runtime).practiceMode,
        layoutOpts: layoutOpts(),
        dir,
        edgeOpts,
      });
      const anchor = !standalone ? consumePendingProblemDrop(itemId) : null;
      if (anchor && m === 'visualize') {
        return { ...built, nodes: anchorFrameAtPointer(built.nodes, anchor) };
      }
      return built;
    },
    [
      plugin,
      edgeOpts,
      dir,
      layoutOpts,
      standalone,
      isInterviewCanvas,
      studyBoard,
      itemId,
      layoutRef,
      removedEdgesRef,
      removedRef,
      collabActiveRef,
      runtime,
    ],
  );

  return { layoutOpts, buildFor };
}
