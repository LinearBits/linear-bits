import { lazy, type ComponentType } from 'react';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';

type Anchor = ComponentType<AnchorProps>;

export const GRAPH_MANOR_ANCHORS: Readonly<Record<string, Anchor>> = {
  'graph-manor-arrival': lazy(() =>
    import('./graph-manor-arrival/arrival').then((module) => ({
      default: module.GraphManorArrivalAnchor,
    })),
  ),
  'graph-manor-bfs-shortest-reach': lazy(() =>
    import('./graph-manor-bfs-shortest-reach/wavefront').then((module) => ({
      default: module.GraphManorWavefrontAnchor,
    })),
  ),
};
