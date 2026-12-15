import { lazy } from 'react';
import type { ProblemStudioMemory } from './problemStudioMemory';

const LazyArrayMemoryScene = lazy(() =>
  import('@/surfaces/learning/learn/memory-scenes/MemorySceneSvg').then((module) => ({
    default: module.MemorySceneSvg,
  })),
);
const LazyTwoSumMemoryScene = lazy(() =>
  import('@/surfaces/learning/learn/memory-scenes/UnsortedTwoSumMemoryScene').then((module) => ({
    default: module.UnsortedTwoSumMemoryScene,
  })),
);
const LazyDpMemoryScene = lazy(() =>
  import('@/surfaces/learning/learn/memory-scenes/DpMemorySceneSvg').then((module) => ({
    default: module.DpMemorySceneSvg,
  })),
);
const LazyDataStructureMemoryScene = lazy(() =>
  import('@/surfaces/learning/learn/memory-scenes/DataStructureMemoryScene').then((module) => ({
    default: module.DataStructureMemoryScene,
  })),
);
const LazyAlgorithmMemoryScene = lazy(() =>
  import('@/surfaces/learning/learn/memory-scenes/AlgorithmMemoryScene').then((module) => ({
    default: module.AlgorithmMemoryScene,
  })),
);

export function ProblemMemoryVisual({
  memory,
  emphasis = 'algorithm',
  input,
}: {
  memory: ProblemStudioMemory;
  emphasis?: 'algorithm' | 'story';
  input?: unknown;
}) {
  if (memory.visual.kind === 'array') {
    if (memory.visual.problemId === 'prep-arrays-two-sum') {
      return <LazyTwoSumMemoryScene emphasis={emphasis} framed={false} input={input} />;
    }
    return (
      <LazyArrayMemoryScene
        problemId={memory.visual.problemId}
        emphasis={emphasis}
        framed={false}
      />
    );
  }
  if (memory.visual.kind === 'dp') {
    return <LazyDpMemoryScene kind={memory.visual.visualKind} title={memory.sceneTitle} />;
  }
  if (memory.visual.kind === 'algorithm') {
    return (
      <LazyAlgorithmMemoryScene
        item={memory.visual.item}
        familyId={memory.visual.familyId}
        phase="reveal"
        districtLabel={memory.visual.districtLabel}
      />
    );
  }
  return (
    <LazyDataStructureMemoryScene
      kind={memory.visual.sceneKind}
      title={memory.sceneTitle}
      accent="var(--accent)"
      model={memory.visual.model}
    />
  );
}
