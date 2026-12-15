import type { ComponentType } from 'react';
import { BIG_O_CITY_ANCHORS } from '@linearbits/rooms-3d/big-o-city/anchors';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';
import { ALGORITHM_ANCHORS } from './algorithms-house/anchors';
import { QUEST_ANCHORS } from './algorithms-quest/anchors';
import { CABIN_ANCHORS } from './data-structures-cabin/anchors';
import { GRAPH_MANOR_ANCHORS } from './graph-manor/anchors';

type AnchorMap = Readonly<Record<string, ComponentType<AnchorProps>>>;

/** Each palace's room → character anchor map. A new palace registers one line here. */
const ANCHORS_BY_PALACE: Readonly<Record<string, AnchorMap>> = {
  'algorithms-house': ALGORITHM_ANCHORS,
  'algorithms-quest': QUEST_ANCHORS,
  'data-structures-cabin': CABIN_ANCHORS,
  'graph-manor': GRAPH_MANOR_ANCHORS,
  'big-o-city': BIG_O_CITY_ANCHORS,
};

/**
 * Own-property lookups: a room id such as `constructor` must miss rather than
 * hand an `Object.prototype` function to React as a component.
 */
export function anchorForRoom(
  palaceId: string,
  roomId: string,
): ComponentType<AnchorProps> | undefined {
  const anchors = Object.hasOwn(ANCHORS_BY_PALACE, palaceId)
    ? ANCHORS_BY_PALACE[palaceId]
    : undefined;
  return anchors && Object.hasOwn(anchors, roomId) ? anchors[roomId] : undefined;
}
