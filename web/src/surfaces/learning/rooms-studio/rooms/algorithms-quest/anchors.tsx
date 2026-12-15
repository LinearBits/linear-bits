import type { ComponentType } from 'react';
import { ALGORITHM_ANCHORS } from '../algorithms-house/anchors';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';

export const QUEST_ANCHORS: Readonly<Record<string, ComponentType<AnchorProps>>> =
  Object.fromEntries(
    Object.entries(ALGORITHM_ANCHORS).map(([roomId, anchor]) => [`q-${roomId}`, anchor]),
  );
