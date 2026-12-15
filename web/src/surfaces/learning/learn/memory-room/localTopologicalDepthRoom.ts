import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import type { MemoryRoomSceneSpec } from './decoder/types';
import { depthRoomAsset } from './depthRoomAsset';

export const TOPOLOGICAL_DEPTH_ROOM_ID = 'problem-alternate-implementation-depth-v2-2026-10-26';
export const TOPOLOGICAL_DEPTH_IMAGE_PATH =
  '/assets/memory-scene-previews/topological-sort-everyday-v4-rug-2026-10-29.png';
export const TOPOLOGICAL_DEPTH_TURN =
  'Badger checks every bicycle work order, finishes each prerequisite before its parent, then turns the child-first rack into a valid build order.';

export function topologicalDepthImageUrl(): string {
  return depthRoomAsset(TOPOLOGICAL_DEPTH_IMAGE_PATH).imageUrl;
}

export function localTopologicalDepthRoom(itemId: string, label: string): ProblemMemoryRoom | null {
  if (import.meta.env.MODE === 'test' || itemId !== 'topological-sort') return null;
  const imagePath = TOPOLOGICAL_DEPTH_IMAGE_PATH;
  const asset = depthRoomAsset(imagePath);
  return {
    id: TOPOLOGICAL_DEPTH_ROOM_ID,
    kind: 'problem',
    sceneId: 'problem',
    name: label,
    variant: 'Implementation Depth',
    blurb: TOPOLOGICAL_DEPTH_TURN,
    imageLogicalPath: asset.logicalPath,
    imageAssetKey: asset.assetKey,
    imageWidth: 1672,
    imageHeight: 941,
    imageUrl: asset.imageUrl,
    gifUrl: null,
    videoUrl: null,
  };
}

export function withTopologicalDepthScene(scene: MemoryRoomSceneSpec): MemoryRoomSceneSpec {
  const scan = 'for i := 0; i < n; i++ { if !visited[i] { btTopoSort(adj, visited, i, &stack) } }';
  const skip = 'visited[v] = true; if !visited[nb] { btTopoSort(adj, visited, nb, stack) }';
  const finish =
    'visited[v] = true; for _, nb := range adj[v] { if !visited[nb] { btTopoSort(adj, visited, nb, stack) } }; *stack = append(*stack, v)';
  const reverse =
    'for i, j := 0, len(stack)-1; i < j; i, j = i+1, j-1 { stack[i], stack[j] = stack[j], stack[i] }; return stack';
  return {
    ...scene,
    grammar: 'v3.1',
    cueCodeLanguage: 'go',
    verification: 'authored',
    status: 'verified',
    plateAlignment: 'aligned',
    turn: TOPOLOGICAL_DEPTH_TURN,
    characters: [
      {
        id: 'badger',
        role: 'anchor',
        mode: 'DFS post-order topological sort across three sequential echoes',
        action:
          'Plants a paw on the scan row, crouches to hold back ticket 1 until 2 is filed, then turns the completed rack with a wooden crank.',
      },
    ],
    facts: [
      {
        id: 'scan',
        slot: 'data',
        label: '1 · Why scan lonely 4?',
        value:
          'Badger starts at socket 0, but the same row includes isolated 4; the outer loop starts DFS for every unvisited component.',
        code: scan,
      },
      {
        id: 'finish',
        slot: 'anchor',
        label: '2 · Why must 1 wait for 2?',
        value:
          'Crouching Badger holds ticket 1 above an empty slot while 2 is already latched. DFS appends 1 only after its outgoing neighbor 2 finishes.',
        detail: 'The append happens after the neighbor loop, on the return from recursion.',
        code: finish,
      },
      {
        id: 'skip',
        slot: 'modifier',
        label: '3 · Why not file 1 twice?',
        value:
          'The green tab marks 1 on entry. After 1 finishes, DFS reaches 3→1; the same raised tab prevents a second DFS and duplicate ticket.',
        code: skip,
      },
      {
        id: 'reverse',
        slot: 'turn',
        label: '4 · Why flip the rack?',
        value:
          'Full-size Badger cranks the child-first rack around. Lonely 4 finishes last but leads [4,0,3,1,2], where every cord points forward.',
        code: reverse,
      },
      {
        id: 'trap',
        slot: 'trap',
        label: '5 · What is Destiny filing too early?',
        value:
          'Behind the boarded side door, 1 is filed while 2 is still loose. Reversing that early record places 2 before 1 and breaks edge 1→2.',
        detail:
          'On this input, appending every node on entry records [0,1,2,3,4]; reversing it yields the invalid [4,3,2,1,0].',
      },
    ],
    hotspots: [
      {
        id: 'scan',
        label: '1 · Why scan lonely 4?',
        x: 22,
        y: 63,
        detail: 'The outer loop reaches isolated node 4 too.',
        factId: 'scan',
        placement: 'authored',
        code: scan,
      },
      {
        id: 'finish',
        label: '2 · Why must 1 wait for 2?',
        x: 43,
        y: 43,
        detail: 'Badger holds ticket 1 back while ticket 2 sits in its latch.',
        factId: 'finish',
        placement: 'authored',
        code: finish,
      },
      {
        id: 'skip',
        label: '3 · Why not file 1 twice?',
        x: 42,
        y: 36,
        detail: 'The green visited tab on 1 stops a second DFS from 3.',
        factId: 'skip',
        placement: 'authored',
        code: skip,
      },
      {
        id: 'reverse',
        label: '4 · Why flip the rack?',
        x: 68,
        y: 29,
        detail: 'The hand crank reverses [2,1,3,0,4] to [4,0,3,1,2].',
        factId: 'reverse',
        placement: 'authored',
        code: reverse,
      },
      {
        id: 'trap',
        label: '5 · What is Destiny filing too early?',
        x: 92,
        y: 48,
        detail: 'Wrong tray: 1 is filed while 2 is still loose.',
        factId: 'trap',
        placement: 'authored',
      },
    ],
    probe: {
      room: 'the working bike-shop bay with the clamped bicycle and scattered repair parts',
      who: 'Badger grows from the socket sweep to holding back 1 and cranking the final rack',
      impossible: 'marked 1 remains held above an empty slot while child 2 is already filed',
      means:
        'scan every component, mark on entry, skip visited neighbors, append on return, and reverse the finish stack',
      identity: `${scene.title} — directed graphs and depth-first topological ordering in a bicycle repair shop`,
    },
  };
}
