import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import type { MemoryRoomSceneSpec } from './decoder/types';
import { depthRoomAsset } from './depthRoomAsset';

export const THREE_SUM_SECOND_ROOM_ID = 'free-three-sum-solution-2-v1-2026-11-01';
const IMAGE_PATH = '/assets/memory-scene-previews/free-three-sum-solution-2-v1-2026-11-01.png';
const TURN =
  'Ness checks the stored complement before filing the incoming envelope, then keeps each zero-sum bundle once.';
const LOOKUP_CODE =
  'second := -nums[first] - nums[third]; if previous[second] { ... }; previous[nums[third]] = true';

export const THREE_SUM_SECOND_SOLUTION_ITEM_IDS = ['prep-sorting-3sum', 'three-sum-core'] as const;

function isThreeSum(itemId: string): boolean {
  return (THREE_SUM_SECOND_SOLUTION_ITEM_IDS as readonly string[]).includes(itemId);
}

export function localThreeSumSecondSolutionRoom(
  itemId: string,
  label: string,
): ProblemMemoryRoom | null {
  if (!isThreeSum(itemId)) return null;
  const asset = depthRoomAsset(IMAGE_PATH);
  return {
    id: THREE_SUM_SECOND_ROOM_ID,
    kind: 'problem',
    sceneId: 'problem',
    name: label,
    variant: '2nd Solution · Pair complement hash set · Sorting Depth',
    approachId: 'pair-complement-hash-set',
    blurb: TURN,
    imageLogicalPath: asset.logicalPath,
    imageAssetKey: asset.assetKey,
    imageWidth: asset.imageWidth ?? 1536,
    imageHeight: asset.imageHeight ?? 1024,
    imageUrl: asset.imageUrl,
    gifUrl: null,
    videoUrl: null,
  };
}

export function withThreeSumSecondSolutionScene(
  scene: MemoryRoomSceneSpec,
  itemId: string,
  roomId?: string,
): MemoryRoomSceneSpec {
  if (!isThreeSum(itemId) || roomId !== THREE_SUM_SECOND_ROOM_ID) return scene;
  return {
    ...scene,
    imageWidth: 1536,
    imageHeight: 1024,
    grammar: 'v3.1',
    cueCodeLanguage: 'go',
    verification: 'authored',
    status: 'verified',
    plateAlignment: 'aligned',
    turn: TURN,
    characters: [
      {
        id: 'ness',
        role: 'anchor',
        mode: 'pair complement hash set',
        action: 'Ness holds the incoming 2 outside the cabinet while its stored -1 hook lifts.',
      },
    ],
    facts: [
      {
        id: 'sorted-anchor',
        slot: 'data',
        label: 'Sort and fix an anchor',
        value: 'The cedar rail reads -4,-1,-1,0,1,2; the first -1 is clipped.',
        detail: 'Skip the second -1 when its turn as the fixed first value arrives.',
        code: 'sort.Ints(nums); for first := 0; first < len(nums); first++ { if first > 0 && nums[first] == nums[first-1] { continue }; previous := make(map[int]bool)',
      },
      {
        id: 'previous-lookup',
        slot: 'anchor',
        label: 'Check before inserting',
        value: 'The earlier -1 hook answers the incoming 2 while 2 remains in Ness’s hand.',
        detail:
          'With fixed -1 and current 2, the needed complement is -1 from an earlier suffix position.',
        code: LOOKUP_CODE,
      },
      {
        id: 'unique-triples',
        slot: 'turn',
        label: 'File unique triplets',
        value: 'Two ordered trays hold [-1,-1,2] and [-1,0,1]; the duplicate gate stays shut.',
        detail:
          'The found set guards each append, and the final result is sorted lexicographically.',
        code: 'if !found[triple] { found[triple] = true; result = append(result, []int{triple[0], triple[1], triple[2]}) }; sort.Slice(result, ...); return result',
      },
    ],
    hotspots: [
      {
        id: 'sorted-anchor',
        label: 'Sorted anchor rail',
        x: 37,
        y: 72,
        detail: 'Only later envelopes can join the clipped -1.',
        characterId: 'ness',
        factId: 'sorted-anchor',
        placement: 'authored',
        code: 'sort.Ints(nums); for first := 0; first < len(nums); first++ { if first > 0 && nums[first] == nums[first-1] { continue } }',
      },
      {
        id: 'previous-lookup',
        label: 'Stored complement hook',
        x: 35,
        y: 36,
        detail: 'The stored -1 rises before Ness files the incoming 2.',
        characterId: 'ness',
        factId: 'previous-lookup',
        placement: 'authored',
        code: LOOKUP_CODE,
      },
      {
        id: 'unique-triples',
        label: 'One-copy result trays',
        x: 73,
        y: 37,
        detail: 'Both distinct zero-sum bundles are filed once.',
        characterId: 'ness',
        factId: 'unique-triples',
        placement: 'authored',
        code: 'if !found[triple] { found[triple] = true; result = append(result, []int{triple[0], triple[1], triple[2]}) }',
      },
    ],
    probe: {
      room: 'the sunlit budget workshop with a sorted rail and previous-value cabinet',
      who: 'Ness holding the incoming 2 outside the cabinet',
      impossible: 'The stored -1 hook answers before the 2 has been filed.',
      means:
        'For each fixed value, look up the earlier suffix complement before inserting the current value, then keep each triplet once.',
      identity: '3Sum — Pair complement hash set; the sunlit budget workshop',
    },
  };
}
