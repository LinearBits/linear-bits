import type { ReactNode } from 'react';
import type { MindMapAtlasTabId } from './mindMapAtlasData';
import {
  MIND_MAP_BRANCH_VISUALS,
  type MindMapBranchVisualSpec,
} from './mindMapBranchVisualRegistry';
import {
  CycleScene,
  HashScene,
  LinkScene,
  PointerScene,
  PrefixScene,
  QueueScene,
  RaceScene,
  SequenceScene,
  SplitScene,
  StackScene,
  TokenScene,
  WindowScene,
} from './mindMapBranchVisualScenesA';
import {
  BacktrackScene,
  BinaryScene,
  DatabaseScene,
  DpScene,
  GraphScene,
  GridScene,
  HeapScene,
  IntervalScene,
  NumberScene,
  SortScene,
  StreamScene,
  SystemScene,
  TreeScene,
  TrieScene,
} from './mindMapBranchVisualScenesB';

export { MIND_MAP_BRANCH_VISUALS };
export type { MindMapBranchVisualSpec };

function sceneFor(spec: MindMapBranchVisualSpec): ReactNode {
  switch (spec.kind) {
    case 'sequence':
      return <SequenceScene variant={spec.variant} />;
    case 'pointers':
      return <PointerScene variant={spec.variant} />;
    case 'prefix':
      return <PrefixScene variant={spec.variant} />;
    case 'cycle':
      return <CycleScene variant={spec.variant} />;
    case 'tokens':
      return <TokenScene variant={spec.variant} />;
    case 'window':
      return <WindowScene variant={spec.variant} />;
    case 'stack':
      return <StackScene variant={spec.variant} />;
    case 'split':
      return <SplitScene variant={spec.variant} />;
    case 'hash':
      return <HashScene variant={spec.variant} />;
    case 'links':
      return <LinkScene variant={spec.variant} />;
    case 'race':
      return <RaceScene variant={spec.variant} />;
    case 'queue':
      return <QueueScene variant={spec.variant} />;
    case 'tree':
      return <TreeScene variant={spec.variant} />;
    case 'trie':
      return <TrieScene variant={spec.variant} />;
    case 'heap':
      return <HeapScene variant={spec.variant} />;
    case 'grid':
      return <GridScene variant={spec.variant} />;
    case 'database':
      return <DatabaseScene variant={spec.variant} />;
    case 'backtrack':
      return <BacktrackScene variant={spec.variant} />;
    case 'graph':
      return <GraphScene variant={spec.variant} />;
    case 'binary':
      return <BinaryScene variant={spec.variant} />;
    case 'dp':
      return <DpScene variant={spec.variant} />;
    case 'sort':
      return <SortScene variant={spec.variant} />;
    case 'interval':
      return <IntervalScene variant={spec.variant} />;
    case 'number':
      return <NumberScene variant={spec.variant} />;
    case 'stream':
      return <StreamScene variant={spec.variant} />;
    case 'system':
      return <SystemScene variant={spec.variant} />;
  }
}

export function mindMapBranchVisualSpec(
  tabId: MindMapAtlasTabId,
  branchId: string,
): MindMapBranchVisualSpec {
  const tabVisuals = MIND_MAP_BRANCH_VISUALS[tabId] as Record<string, MindMapBranchVisualSpec>;
  const spec = tabVisuals[branchId];
  if (!spec) throw new Error(`Missing Mind Map Atlas branch visual: ${tabId}/${branchId}`);
  return spec;
}

export function MindMapBranchVisual({
  tabId,
  branchId,
}: {
  tabId: MindMapAtlasTabId;
  branchId: string;
}) {
  const spec = mindMapBranchVisualSpec(tabId, branchId);
  return (
    <span
      className="mind-map-branch-visual"
      data-testid="mind-map-branch-visual"
      data-visual-key={`${tabId}/${branchId}`}
      data-visual-kind={`${spec.kind}-${spec.variant}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 240 72"
        preserveAspectRatio="xMidYMid meet"
        focusable="false"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      >
        {sceneFor(spec)}
      </svg>
    </span>
  );
}
