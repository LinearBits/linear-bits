import type { SceneBookEntry } from '../sceneBookTypes';
import { STACK_QUEUE_SCENE_ENTRIES_PART_1 } from './sceneBookStacksQueuesPart1';
import { STACK_QUEUE_SCENE_ENTRIES_PART_2 } from './sceneBookStacksQueuesPart2';

/**
 * The loading yard: a stack of plates where only the top is reachable, a queue
 * lane where the front is served and the back receives, and a deque open at
 * both ends. Every scene here is a moment the algorithm genuinely reaches, on
 * one small worked example per problem.
 *
 * The volume now speaks in its own vocabulary: the unclosed openers with the
 * innermost on top, the top-only reach, the look-before-you-pop guard, the
 * prefix banked until a bracket closes, the right-to-left walk, and the
 * once-in-once-out accounting behind the deque. Tokens from other volumes
 * appear only where the picture is genuinely theirs — a stack that really is
 * monotonic, a maximum that really is the best wall seen so far.
 */

/** Stacks & queues: the plate stack, the served lane, and the deque open at both ends. */
export const STACK_QUEUE_SCENE_ENTRIES = [
  ...STACK_QUEUE_SCENE_ENTRIES_PART_1,
  ...STACK_QUEUE_SCENE_ENTRIES_PART_2,
] as const satisfies readonly SceneBookEntry[];
