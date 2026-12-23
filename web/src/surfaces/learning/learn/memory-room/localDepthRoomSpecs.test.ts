import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildDepthRoomSpecIndex,
  checkServedDepthRooms,
} from '../../../../../scripts/generators/depthRoomSpecIndex.mts';
import type { DepthSceneOverlay } from './depthRoomTypes';
import {
  depthRoomSpecFor,
  withDepthRoomSpec,
  type DepthRoomSpecIndex,
} from './localDepthRoomSpecs';

const chain = {
  visual_paradox: 'A jar shuts before it is touched.',
  constraint_question: 'Why can no jar left of the midpoint hold the target?',
  invariant_rule: 'A sorted interval discards the half that cannot hold the target.',
  code_mapping: 'if nums[mid] < target { lo = mid + 1 }',
  counterfactual: { scenario: 'Unsorted jars.', consequence: 'The discarded half may hold it.' },
};
const record = (publication: 'published' | 'test') => ({
  publication,
  temporal_mode: 'three-zone-depth' as const,
  style_mode: 'grounded-physical' as const,
  causal_inference: chain,
});
const index: DepthRoomSpecIndex = {
  specs: { 'published-room-v3': record('published'), 'test-room-v3': record('test') },
  keys: {
    'id:published-room': 'published-room-v3',
    'id:published-room-v3': 'published-room-v3',
    'id:test-room-v3': 'test-room-v3',
    'plate:test-plate-v5': 'test-room-v3',
  },
};
const authored: DepthSceneOverlay = {
  grammar: 'v3.1',
  status: 'verified',
  plateAlignment: 'aligned',
};

describe('a depth room under its v3.1 spec', () => {
  it('keeps the verified claim of a published spec and carries its chain', () => {
    expect(withDepthRoomSpec(authored, { id: 'published-room' }, index)).toEqual({
      ...authored,
      publicationState: 'published',
      temporal_mode: 'three-zone-depth',
      style_mode: 'grounded-physical',
      causal_inference: chain,
    });
  });

  it('serves a test spec as unreviewed, matched by the plate it shows', () => {
    const room = {
      id: 'older-room-id',
      imageLogicalPath: 'memory-room-previews/test-plate-v5.png',
    };
    expect(depthRoomSpecFor(room, index)?.name).toBe('test-room-v3');
    expect(withDepthRoomSpec(authored, room, index)).toMatchObject({
      status: 'needs-review',
      plateAlignment: 'unknown',
      publicationState: 'test',
      causal_inference: chain,
    });
  });

  it('claims nothing for a room no spec names', () => {
    const overlay = withDepthRoomSpec(authored, { id: 'nobody' }, index);
    expect(overlay).toMatchObject({ status: 'needs-review', plateAlignment: 'unknown' });
    expect(overlay.publicationState).toBeUndefined();
  });
});

describe('the spec index and the export guard', () => {
  const file = (stem: string, room: Record<string, unknown>) => ({
    file: `${stem}.md`,
    stem,
    room,
  });
  const v31 = (extra: Record<string, unknown>) => ({
    grammar: 'v3.1',
    temporal_mode: 'three-zone-depth',
    style_mode: 'grounded-physical',
    causal_inference: chain,
    ...extra,
  });

  it('carries optional Deep Recall fields through index build and overlay', () => {
    const deep = {
      worked_trace: { input: '[11,2,15,7], 9', three_stages: ['s1', 's2', 's3'] },
      extra_inferences: [
        {
          id: 'key-vs-val',
          question: 'Key vs value?',
          visual_cue: 'Tag on shaft, index in pouch.',
          rule: 'Store value -> index.',
          bug_prevented: 'Inverting the map.',
        },
      ],
      edge_case_probes: [
        { case: '[3,3], 6', trace: 'Hit before overwrite.', lesson: 'Check before insert.' },
      ],
      recall_probe: [{ q: 'Which direction?', a: 'seen[target - v]' }],
    };
    const built = buildDepthRoomSpecIndex([
      file('deep-v1', v31({ id: 'deep', publication_state: 'test', ...deep })),
    ]);
    expect(built.specs['deep-v1']).toMatchObject(deep);
    expect(withDepthRoomSpec(authored, { id: 'deep' }, built)).toMatchObject({
      ...deep,
      publicationState: 'test',
      status: 'needs-review',
    });
  });

  it('indexes current specs by id, filename and plate, and skips archived ones', () => {
    const built = buildDepthRoomSpecIndex([
      file(
        'a-v3',
        v31({ id: 'a', publication_state: 'published', reviewed_preview_asset: '/x/a-v5.png' }),
      ),
      file('b-v3', { grammar: 'v3.0', publication_state: 'archived', id: 'b' }),
      file('c', { grammar: 'v2.19', publication_state: 'archived', id: 'c' }),
    ]);
    expect(Object.keys(built.specs)).toEqual(['a-v3']);
    expect(built.keys).toEqual({ 'id:a': 'a-v3', 'id:a-v3': 'a-v3', 'plate:a-v5': 'a-v3' });
  });

  it('refuses a key two specs claim', () => {
    expect(() =>
      buildDepthRoomSpecIndex([
        file('a-v3', v31({ id: 'same', publication_state: 'test' })),
        file('b-v3', v31({ id: 'same', publication_state: 'published' })),
      ]),
    ).toThrow(/id:same is claimed by both/);
  });

  it('fails a room with no spec, a v3.1 card without its chain, or a test room labelled verified', () => {
    const { problems, published, unreviewed } = checkServedDepthRooms([
      {
        id: 'ok',
        depthScene: { grammar: 'v3.1', publicationState: 'published', causal_inference: chain },
      },
      { id: 'orphan', depthScene: { grammar: 'v3.1', causal_inference: chain } },
      { id: 'chainless', depthScene: { grammar: 'v3.1', publicationState: 'published' } },
      {
        id: 'overclaim',
        depthScene: {
          grammar: 'v3.1',
          publicationState: 'test',
          status: 'verified',
          causal_inference: chain,
        },
      },
    ]);
    expect(problems).toEqual([
      'orphan: no v3.1 spec names this room id or its plate',
      'chainless: a v3.1 card without its causal_inference chain',
      'overclaim: labelled verified, but its spec is test',
    ]);
    expect({ published, unreviewed }).toEqual({ published: 2, unreviewed: 1 });
  });
});

describe('the served depth rooms', () => {
  const book = JSON.parse(
    readFileSync(
      resolve(
        __dirname,
        '../../../../../../backend/internal/domains/learning/learning/depth_rooms.json',
      ),
      'utf8',
    ),
  ) as { items: Record<string, { primary: unknown; second: unknown }> };
  const cards = Object.values(book.items).flatMap((entry) =>
    [entry.primary, entry.second].filter(Boolean),
  ) as Parameters<typeof checkServedDepthRooms>[0];

  it('every served room carries its spec chain and claims verified only from a published spec', () => {
    expect(cards.length).toBeGreaterThan(0);
    expect(checkServedDepthRooms(cards).problems).toEqual([]);
  });
});
