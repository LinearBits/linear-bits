import { lazy, type ComponentType } from 'react';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';

type Anchor = ComponentType<AnchorProps>;

export const CABIN_ANCHORS: Readonly<Record<string, Anchor>> = {
  array: lazy(() =>
    import('./array/array').then((module) => ({ default: module.BootPegRailAnchor })),
  ),
  'dynamic-array': lazy(() =>
    import('./dynamic-array/dynamicArray').then((module) => ({ default: module.WoodboxAnchor })),
  ),
  'linked-list': lazy(() =>
    import('./linked-list/linkedList').then((module) => ({ default: module.LanternChainAnchor })),
  ),
  stack: lazy(() =>
    import('./stack/stack').then((module) => ({ default: module.FirewoodStackAnchor })),
  ),
  queue: lazy(() =>
    import('./queue/queue').then((module) => ({ default: module.MittenRailAnchor })),
  ),
  'hash-table': lazy(() =>
    import('./hash-table/hashTable').then((module) => ({ default: module.SpiceDrawersAnchor })),
  ),
  set: lazy(() => import('./set/set').then((module) => ({ default: module.AntlerSetAnchor }))),
  'binary-search-tree': lazy(() =>
    import('./binary-search-tree/binarySearchTree').then((module) => ({
      default: module.ForkingLibraryLadderAnchor,
    })),
  ),
  heap: lazy(() => import('./heap/heap').then((module) => ({ default: module.PulleyHoistAnchor }))),
  graph: lazy(() => import('./graph/graph').then((module) => ({ default: module.TrailMapAnchor }))),
  matrix: lazy(() =>
    import('./matrix/matrix').then((module) => ({ default: module.PatchworkQuiltAnchor })),
  ),
  string: lazy(() =>
    import('./string/string').then((module) => ({ default: module.HerbLineAnchor })),
  ),
};
