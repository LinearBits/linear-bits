import { memo } from 'react';
import { Background, MiniMap } from '@xyflow/react';
import { CanvasCollabOverlays, CommentLayer } from '@/surfaces/collaboration/collab';
import { CanvasFollowBridge } from '@/surfaces/collaboration/collab/sync';
import { InterviewHud } from '@/surfaces/career/interview';
import { InterviewCanvasIntents } from '@/surfaces/career/interview/practice/InterviewCanvasIntents';
import { minimapNodeColor } from './canvasFlowChrome';
import { backgroundVariantFor } from './canvasStageModel';
import type { BgVariant } from './layout/layout';
import { type AlignmentGuides } from './layout/alignmentGuides';
import { AlignmentGuideLayer, CanvasFloatingHud, CanvasToolbar } from './ui';
import { ConnectionPresenceBridge } from './edges/ConnectionPresenceBridge';
import type { useCanvasStageWorkspace } from './hooks';

// The stage re-renders on every drag/resize pointermove; these read their own
// contexts/stores, so memo lets those frames stop here.
const MemoCanvasToolbar = memo(CanvasToolbar);
const MemoCanvasFloatingHud = memo(CanvasFloatingHud);
const MemoInterviewHud = memo(InterviewHud);
const MemoInterviewCanvasIntents = memo(InterviewCanvasIntents);
const MemoCommentLayer = memo(CommentLayer);
const MemoCanvasCollabOverlays = memo(CanvasCollabOverlays);
const MemoCanvasFollowBridge = memo(CanvasFollowBridge);
const MemoAlignmentGuideLayer = memo(AlignmentGuideLayer);

type StageWorkspace = ReturnType<typeof useCanvasStageWorkspace>;

interface CanvasStageFlowLayersProps {
  bg: BgVariant;
  present: boolean;
  consoleMode: boolean;
  /** Hide the graph minimap — a single docked workbench has nothing to map. */
  docked?: boolean;
  /** Toolbar is rendered in the canvas header instead of over the board. */
  toolbarInHeader?: boolean;
  isInterviewCanvas: boolean;
  lock: boolean;
  alignGuides: AlignmentGuides | null;
  onToggleLock: () => void;
  onTidy: () => void;
  onMinimapClick: StageWorkspace['onMinimapClick'];
  onMinimapNodeClick: StageWorkspace['onMinimapNodeClick'];
}

const MINIMAP_STYLE: React.CSSProperties = Object.freeze({ width: 132, height: 92 });

/** Everything rendered inside <ReactFlow>: background, minimap, HUDs and collab layers. */
export const CanvasStageFlowLayers = memo(function CanvasStageFlowLayers({
  bg,
  present,
  consoleMode,
  docked = false,
  toolbarInHeader = false,
  isInterviewCanvas,
  lock,
  alignGuides,
  onToggleLock,
  onTidy,
  onMinimapClick,
  onMinimapNodeClick,
}: CanvasStageFlowLayersProps) {
  const editorChrome = !present && !consoleMode;
  return (
    <>
      {bg !== 'none' && !docked && (
        <Background
          variant={backgroundVariantFor(bg)}
          gap={20}
          size={1}
          color="color-mix(in srgb, var(--text) 12%, transparent)"
        />
      )}
      {editorChrome && !docked && (
        <MiniMap
          pannable
          zoomable
          position="bottom-right"
          nodeColor={minimapNodeColor}
          nodeStrokeWidth={2}
          maskColor="color-mix(in srgb, var(--bg) 62%, transparent)"
          bgColor="color-mix(in srgb, var(--surface) 88%, transparent)"
          className="!bottom-[calc(var(--chrome-bottom,0px)+8px)] !right-2 !m-0 hidden overflow-hidden rounded-md border border-edge shadow-[var(--shadow-md)] lg:block"
          style={MINIMAP_STYLE}
          onClick={onMinimapClick}
          onNodeClick={onMinimapNodeClick}
        />
      )}
      <MemoAlignmentGuideLayer guides={alignGuides} />
      {editorChrome && !docked && <MemoCanvasFloatingHud />}
      {editorChrome && !toolbarInHeader && (
        <MemoCanvasToolbar lock={lock} onToggleLock={onToggleLock} onTidy={onTidy} />
      )}
      {editorChrome && <MemoInterviewHud />}
      {/* Practice HUD + off-canvas resume-intent handler — both self-gate
        (render nothing until practice/resume is active), and need the
        ReactFlow + collab contexts. */}
      {isInterviewCanvas && <MemoInterviewCanvasIntents />}
      <MemoCanvasFollowBridge />
      <ConnectionPresenceBridge />
      <MemoCanvasCollabOverlays />
      <MemoCommentLayer toggleInToolbar={editorChrome} />
    </>
  );
});
