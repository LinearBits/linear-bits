import type { DepthRoom } from './localAuthorBeastDepthRooms';

type Stage = Readonly<{
  id: string;
  slot: 'data' | 'anchor' | 'turn';
  label: string;
  value: string;
  detail: string;
  code: string;
  hotspot: string;
  visual: string;
  x: number;
  y: number;
}>;

type RoomInput = Readonly<{
  roomId: string;
  canonicalName: string;
  imagePath: string;
  turn: string;
  mode: string;
  action: string;
  stages: readonly [Stage, Stage, Stage];
  probe: DepthRoom['probe'];
}>;

function brunoRoom(input: RoomInput): DepthRoom {
  return {
    roomId: input.roomId,
    canonicalName: input.canonicalName,
    domain: 'Union Find',
    imagePath: input.imagePath,
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: input.turn,
    performer: 'bruno',
    mode: input.mode,
    action: input.action,
    facts: input.stages.map(({ id, slot, label, value, detail, code }) => ({
      id,
      slot,
      label,
      value,
      detail,
      code,
    })),
    hotspots: input.stages.map(({ id, hotspot, visual, x, y, code }) => ({
      id,
      label: hotspot,
      x,
      y,
      detail: visual,
      characterId: 'bruno' as const,
      factId: id,
      placement: 'authored' as const,
      code,
    })),
    probe: input.probe,
  };
}

export const remainingDepthRoomsH: Readonly<Record<string, DepthRoom>> = {
  'prep-hash-maps-remove-duplicate-contacts': brunoRoom({
    roomId: 'graph-remove-duplicate-contacts-depth-v3-2026-10-27',
    canonicalName: 'Remove Duplicate Contacts',
    imagePath:
      '/assets/memory-scene-previews/graph-remove-duplicate-contacts-depth-v4-rug-2026-10-29.png',
    turn: 'Bruno clips contact cards sharing an email into one cluster, then keeps each cluster’s last original card in first-group order.',
    mode: 'email-owner index with DSU and last-member output',
    action:
      'Bruno places the latest original card from one linked contact cluster into the output tray.',
    stages: [
      {
        id: 'index',
        slot: 'data',
        label: 'Claim each email once',
        value: 'An email index points from each address to the first card that carried it.',
        detail: 'Contacts 1 and 2 share b@x; contacts 3 and 4 share c@x.',
        code: 'emailOwner := make(map[string]int); byID := make(map[int]Contact)',
        hotspot: 'Email tag index',
        visual: 'Bruno lays the original cards and address slips in input order.',
        x: 18,
        y: 54,
      },
      {
        id: 'union',
        slot: 'anchor',
        label: 'Join cards on a shared address',
        value: 'A repeated email joins two contact roots; chains of shared emails are transitive.',
        detail: 'The contact cards themselves remain unchanged while only group cords join.',
        code: 'if owner, ok := emailOwner[e]; ok { union(c.ID, owner) } else { emailOwner[e] = c.ID }',
        hotspot: 'Matching-email clasp',
        visual: 'Two cards with the same email-tag color clip into one balloon-string cluster.',
        x: 50,
        y: 53,
      },
      {
        id: 'select',
        slot: 'turn',
        label: 'Keep last card, first group order',
        value:
          'Each new matching card becomes its cluster root; scan cards in input order and emit each root once.',
        detail:
          'The four-card sample yields original cards 2 and 4, with their own unmodified email lists.',
        code: 'seen := make(map[int]bool); var out []Contact; for _, c := range contacts { root := find(c.ID); if seen[root] { continue }; seen[root] = true; out = append(out, byID[root]) }; return out',
        hotspot: 'Two last-card survivors',
        visual: 'Bruno places the uppermost card from each cluster in first-group order.',
        x: 81,
        y: 53,
      },
    ],
    probe: {
      room: 'a family address-book desk with contact cards, repeated email tags, DSU cords, and a two-card survivor tray',
      who: 'canonical bald, bearded builder Bruno in his black UNO tee',
      impossible:
        'the latest card wins inside each cluster while the clusters leave in the order they first appeared',
      means:
        'Map email to its first owner, make each later matching card the root, then emit each root once in first-group order.',
    },
  }),
};
