import type { ReactNode } from 'react';
import type { SceneArchetypeId, SceneArtSpec, SceneRendererProps } from './sceneArtTypes';
import {
  CraneScene,
  CubbiesScene,
  HeapScene,
  RailScene,
  RingScene,
  ScaleScene,
  SkylineScene,
  StackScene,
  SweepScene,
  TallyScene,
  TreeScene,
  TwinLanesScene,
  WindowScene,
} from './sceneArtArray';
import { CapacityScene, GridScene, IntervalScene, LadderScene, ModesScene } from './sceneArtDp';
import { ForestScene, GraphScene, IslandsScene, LayersScene } from './sceneArtGraphs';
import { ChainScene, HierarchyScene, QueueScene } from './sceneArtStructures';

type Renderer = (props: SceneRendererProps) => ReactNode;

/**
 * One renderer per archetype. Keyed by `SceneArchetypeId`, so adding an
 * archetype to SCENE_ARCHETYPES fails to compile until it can be drawn.
 */
const RENDERERS: Record<SceneArchetypeId, Renderer> = {
  rail: RailScene,
  'twin-lanes': TwinLanesScene,
  cubbies: CubbiesScene,
  window: WindowScene,
  skyline: SkylineScene,
  crane: CraneScene,
  stack: StackScene,
  ring: RingScene,
  scale: ScaleScene,
  tally: TallyScene,
  sweep: SweepScene,
  tree: TreeScene,
  heap: HeapScene,
  grid: GridScene,
  loom: (props) => <GridScene {...props} headers />,
  ladder: LadderScene,
  capacity: CapacityScene,
  interval: IntervalScene,
  modes: ModesScene,
  graph: ({ spec }) => <GraphScene spec={spec} />,
  islands: IslandsScene,
  layers: LayersScene,
  forest: ForestScene,
  chain: ChainScene,
  queue: QueueScene,
  'binary-tree': HierarchyScene,
  trie: (props) => <HierarchyScene {...props} edgeLabels />,
};

export function renderArchetype(spec: SceneArtSpec, markerId: string): ReactNode {
  // Server-shipped specs are checked on arrival; an archetype newer than this
  // bundle still draws nothing rather than throwing.
  const Scene = (RENDERERS as Partial<Record<string, Renderer>>)[spec.archetype];
  return Scene ? <Scene spec={spec} markerId={markerId} /> : null;
}
