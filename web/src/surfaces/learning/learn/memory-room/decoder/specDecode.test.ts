import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadMemoryRoomSpec, memoryRoomSpecSummary } from '@/content/memoryRoomSpecs';
import { buildMemoryRoomSceneSpec, validateMemoryRoomSceneSpec } from './roomDecodeRegistry';
import { applyAuthoredHotspots, authoredPlacementFor } from './hotspotPlacement';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { decodeMemoryRoom, memoryRoomSceneSpecFromRoomSpec } from './specDecode';
import type { MemoryRoomSceneBase } from './types';
import { MEMORY_ROOM_LEXICON } from '@/content/_generated/memoryRoomLexicon';
import { MEMORY_ROOM_SPEC_INDEX } from '@/content/_generated/memoryRoomSpecIndex';
import { PROBLEM_ROOM_SELECTION_POLICY } from '@linearbits/shared/assets/problem-room-selections';
import ALTERNATE_METHODS from '@/content/memoryRoomAlternateMethods.json';

const pullMemoryRoom = vi.hoisted(() => vi.fn());
vi.mock('@/platform/api/memoryRoomsApi', () => ({ pullMemoryRoom }));

const base: MemoryRoomSceneBase = {
  key: 'two-sum-sorted:plate',
  assetPath: 'memory-scenes/problems/arrays/two-sum-sorted/alternate/visual-cue-edit-1.webp',
  assetKey:
    'memory-scenes/problems/arrays/two-sum-sorted/alternate/visual-cue-edit-1.a358a86ed0ea.webp',
  title: 'Two sum II (sorted)',
  roomName: 'Two sum II (sorted)',
  kindLabel: 'Problem room',
  encoding: 'Two pointers from both ends.',
  imageWidth: 1376,
  imageHeight: 768,
};

beforeEach(() => {
  pullMemoryRoom.mockReset().mockImplementation(async (id: string) => {
    const spec = await loadMemoryRoomSpec(id);
    const summary = memoryRoomSpecSummary(id);
    if (!spec || !summary) return { ok: false, status: 404, error: 'memory room not found' };
    return {
      ok: true,
      status: 200,
      data: {
        itemId: summary.id,
        spec,
        summary,
        referencedLexicon: MEMORY_ROOM_LEXICON,
      },
    };
  });
});

describe('memoryRoomSceneSpecFromRoomSpec', () => {
  it('decodes a room into ordered facts, cast and dots', async () => {
    const spec = await loadMemoryRoomSpec('two-sum-sorted');
    expect(spec).toBeTruthy();

    const scene = memoryRoomSceneSpecFromRoomSpec(spec!, base, 'legacy', MEMORY_ROOM_LEXICON);
    expect(scene.grammar).toBe('v2.0');
    expect(scene.verification).toBe('authored');
    expect(scene.turn).toBe(spec!.turn);

    // The read path the grammar mandates: door -> anchor -> data -> oddity.
    expect(scene.facts.slice(0, 4).map((fact) => fact.slot)).toEqual([
      'setting',
      'anchor',
      'data',
      'oddity',
    ]);

    // Every dot points at a fact, and every fact with a dot is reachable.
    expect(scene.hotspots.length).toBeGreaterThan(4);
    expect(validateMemoryRoomSceneSpec(scene)).toEqual([]);
    expect(scene.hotspots.every((hotspot) => hotspot.placement === 'derived')).toBe(true);

    const rug = scene.facts.find((fact) => fact.slot === 'rug');
    expect(rug?.value).toBe('Medium · 2 border stripes');
    expect(rug?.detail).toContain('Color does not encode difficulty');

    // The probe is what makes the plate a memory rather than a picture.
    expect(scene.probe?.means).toBe(spec!.probe.means);
  });

  it('keeps a witness off the cast member’s own technique', async () => {
    const spec = await loadMemoryRoomSpec('valid-palindrome-core');
    const scene = memoryRoomSceneSpecFromRoomSpec(spec!, base, 'legacy', MEMORY_ROOM_LEXICON);
    const witness = scene.characters.find((character) => character.id === 'bruno');
    expect(witness?.role).toBe('witness');
    expect(witness?.beaconMeaning).toBeUndefined();
    expect(witness?.action).toContain('rail');
  });

  it('names the beacon rather than the human performing it', async () => {
    const spec = await loadMemoryRoomSpec('two-sum-sorted');
    const scene = memoryRoomSceneSpecFromRoomSpec(spec!, base, 'legacy', MEMORY_ROOM_LEXICON);
    const anchor = scene.characters.find((character) => character.role === 'anchor');
    expect(anchor?.beaconId).toBe(spec!.anchor.beacon);
    expect(anchor?.beaconMeaning).toBeTruthy();
  });

  it('names the owner technique and tags its legacy code cue language', async () => {
    const spec = await loadMemoryRoomSpec('imp-0-07-shortest-distance-from-all-buildings');
    const scene = memoryRoomSceneSpecFromRoomSpec(spec!, base, 'legacy', MEMORY_ROOM_LEXICON);
    const anchor = scene.facts.find((fact) => fact.id === 'anchor');
    expect(anchor?.value).toBe('Gigabyte · breadth-first search');
    expect(anchor?.code).toContain('deque');
    expect(scene.cueCodeLanguage).toBe('python');
  });

  it('uses plate-specific example facts only for the historical revision', async () => {
    const itemId = 'imp-39-different-ways-to-add-parentheses';
    const spec = await loadMemoryRoomSpec(itemId);
    const selection = PROBLEM_ROOM_SELECTION_POLICY.selections.find(
      (item) => item.itemId === itemId,
    )!;
    const alternate = selection.publishedRooms.find((room) =>
      room.logicalPath.endsWith('/alternate/visual-cue-v2.6.webp'),
    )!;
    const scene = memoryRoomSceneSpecFromRoomSpec(
      spec!,
      { ...base, assetPath: alternate.logicalPath, assetKey: alternate.assetKey },
      'legacy',
      MEMORY_ROOM_LEXICON,
    );
    expect(scene.facts.find((fact) => fact.id === 'data')?.value).toContain('2 × 3 − 4 × 5');
    expect(scene.probe?.impossible).toContain('Miniature Quest');
    expect(scene.hotspots.find((hotspot) => hotspot.id === 'oddity')?.detail).toContain(
      'Miniature Quest',
    );

    const selected = memoryRoomSceneSpecFromRoomSpec(
      spec!,
      { ...base, assetPath: selection.selectedLogicalPath, assetKey: selection.selectedAssetKey },
      'legacy',
      MEMORY_ROOM_LEXICON,
    );
    expect(selected.facts.find((fact) => fact.id === 'data')?.value).toBe(spec!.data);
  });

  it('decodes a distinct design alternate without borrowing its parent method', async () => {
    const itemId = 'lru-cache-core';
    const spec = await loadMemoryRoomSpec(itemId);
    const selection = PROBLEM_ROOM_SELECTION_POLICY.selections.find(
      (item) => item.itemId === itemId,
    )!;
    const alternate = selection.publishedRooms.find((room) =>
      room.roomId.includes('alt-timestamp-eviction-scan'),
    )!;
    const scene = memoryRoomSceneSpecFromRoomSpec(
      spec!,
      { ...base, assetPath: alternate.logicalPath, assetKey: alternate.assetKey },
      'legacy',
      MEMORY_ROOM_LEXICON,
    );
    expect(scene.variantLabel).toBe('Timestamp eviction scan');
    expect(scene.facts.find((fact) => fact.id === 'anchor')?.value).toContain(
      'last-used timestamp',
    );
    expect(scene.facts.find((fact) => fact.id === 'turn')?.code).toContain('minimum lastUsed');
    expect(scene.facts.find((fact) => fact.id === 'climb')?.value).toContain('O(n)');
    expect(scene.hotspots.find((hotspot) => hotspot.id === 'anchor')?.label).toBe(
      'Timestamp eviction scan',
    );
    expect(scene.probe?.means).toContain('minimum lastUsed');
    expect(scene.turn).not.toBe(spec!.turn);

    const primary = memoryRoomSceneSpecFromRoomSpec(
      spec!,
      { ...base, assetPath: selection.selectedLogicalPath, assetKey: selection.selectedAssetKey },
      'legacy',
      MEMORY_ROOM_LEXICON,
    );
    expect(primary.turn).toBe(spec!.turn);
    expect(primary.facts.find((fact) => fact.id === 'anchor')?.value).not.toContain(
      'last-used timestamp',
    );
  });

  it('authors each published design method alternate', () => {
    const published = PROBLEM_ROOM_SELECTION_POLICY.selections.flatMap((selection) =>
      selection.publishedRooms.filter((room) =>
        room.roomId.startsWith('problem-alternate-implementation-v3'),
      ),
    );
    expect(published).toHaveLength(21);
    expect(Object.keys(ALTERNATE_METHODS).sort()).toEqual(
      published.map((room) => room.logicalPath).sort(),
    );
  });

  it('reports a plate that predates the spec rather than claiming alignment', async () => {
    const spec = await loadMemoryRoomSpec('two-sum-sorted');
    expect(memoryRoomSceneSpecFromRoomSpec(spec!, base).plateAlignment).toBe('legacy');
  });
});

describe('applyAuthoredHotspots', () => {
  it('promotes placed dots and leaves the rest derived', async () => {
    const spec = await loadMemoryRoomSpec('two-sum-sorted');
    const scene = memoryRoomSceneSpecFromRoomSpec(spec!, base);
    const applied = applyAuthoredHotspots(scene, {
      placements: { anchor: { x: 12, y: 34 } },
      plateAligned: false,
    });

    const anchor = applied.hotspots.find((hotspot) => hotspot.id === 'anchor');
    expect(anchor).toMatchObject({ x: 12, y: 34, placement: 'authored' });
    expect(applied.hotspots.filter((hotspot) => hotspot.placement === 'derived').length).toBe(
      scene.hotspots.length - 1,
    );
    expect(applied.plateAlignment).toBe('legacy');
  });

  it('matches operator placements by factId when the hotspot id differs', async () => {
    const spec = await loadMemoryRoomSpec('two-sum-sorted');
    const scene = memoryRoomSceneSpecFromRoomSpec(spec!, base);
    const first = scene.hotspots[0];
    expect(first).toBeTruthy();
    const remapped = {
      ...scene,
      hotspots: [{ ...first!, id: 'room', factId: first!.id }, ...scene.hotspots.slice(1)],
    };
    const applied = applyAuthoredHotspots(remapped, {
      placements: { [first!.id]: { x: 9, y: 8 } },
      plateAligned: false,
    });
    expect(applied.hotspots[0]).toMatchObject({ x: 9, y: 8, placement: 'authored' });
  });

  it('prefers factId over hotspot id, then falls back to the hotspot id', () => {
    const placements = { setting: { x: 1, y: 2 }, room: { x: 9, y: 8 } };
    expect(authoredPlacementFor(placements, { id: 'room', factId: 'setting' })).toEqual({
      x: 1,
      y: 2,
    });
    expect(authoredPlacementFor(placements, { id: 'room' })).toEqual({ x: 9, y: 8 });
    expect(authoredPlacementFor(placements, { id: 'missing', factId: 'absent' })).toBeUndefined();
  });

  it('takes alignment from the operator, never from how many dots were placed', async () => {
    const spec = await loadMemoryRoomSpec('two-sum-sorted');
    const scene = memoryRoomSceneSpecFromRoomSpec(spec!, base);
    const everyFact = Object.fromEntries(
      scene.hotspots.map((hotspot) => [hotspot.id, { x: 50, y: 50 }]),
    );

    // Every cue marked, but the operator has NOT said the plate matches the
    // spec. Marking where things are in a picture is a different claim from
    // "this picture is the one the sentence describes".
    expect(
      applyAuthoredHotspots(scene, { placements: everyFact, plateAligned: false }).plateAlignment,
    ).toBe('legacy');

    // One dot placed, and the operator HAS said so.
    expect(
      applyAuthoredHotspots(scene, {
        placements: { anchor: { x: 12, y: 34 } },
        plateAligned: true,
      }).plateAlignment,
    ).toBe('aligned');
  });

  it('ignores placements naming a fact this room does not have', async () => {
    const spec = await loadMemoryRoomSpec('two-sum-sorted');
    const scene = memoryRoomSceneSpecFromRoomSpec(spec!, base);
    expect(
      applyAuthoredHotspots(scene, {
        placements: { 'not-a-fact': { x: 1, y: 1 } },
        plateAligned: true,
      }),
    ).toBe(scene);
  });

  it('demotes a registry-aligned plate when the operator says it is not aligned', async () => {
    const spec = await loadMemoryRoomSpec('two-sum-sorted');
    const scene = {
      ...memoryRoomSceneSpecFromRoomSpec(spec!, base),
      plateAlignment: 'aligned' as const,
    };
    expect(
      applyAuthoredHotspots(scene, { placements: {}, plateAligned: false }).plateAlignment,
    ).toBe('unknown');
    expect(
      applyAuthoredHotspots(scene, {
        placements: { anchor: { x: 12, y: 34 } },
        plateAligned: false,
      }).plateAlignment,
    ).toBe('unknown');
  });
});

describe('buildMemoryRoomSceneSpec', () => {
  it('prefers the authored sentence over the catalog fallback', async () => {
    // A plate with no hand-written decode of its own, so the only thing that can
    // lift it out of the catalog fallback is the generated sentence.
    const unpinned: MemoryRoomSceneBase = {
      ...base,
      assetPath: 'memory-scenes/problems/arrays/jump-game/alternate/visual-cue-draft.webp',
      assetKey:
        'memory-scenes/problems/arrays/jump-game/alternate/visual-cue-draft.50f80aa94f6e.webp',
    };
    const spec = await loadMemoryRoomSpec('prep-arrays-jump-game');
    const authored = memoryRoomSceneSpecFromRoomSpec(spec!, unpinned);
    expect(buildMemoryRoomSceneSpec(unpinned, authored).verification).toBe('authored');
    expect(buildMemoryRoomSceneSpec(unpinned, null).verification).toBe('catalog');
    expect(buildMemoryRoomSceneSpec(unpinned, null).hotspots).toEqual([]);
  });

  it('keeps a hand-written decode pinned to this exact plate revision', () => {
    // The hand-written decodes were verified against specific published bytes.
    // Where the manifest still serves those bytes, they outrank the generated
    // sentence because their coordinates were read off the painting.
    const pinned: MemoryRoomSceneBase = {
      ...base,
      assetPath: 'memory-scenes/problems/greedy/interval-scheduling.webp',
      assetKey: 'memory-scenes/problems/greedy/interval-scheduling.679127af5aa3.webp',
    };
    const scene = buildMemoryRoomSceneSpec(pinned, null);
    expect(scene.grammar).toBe('v1.10');
    expect(scene.plateAlignment).toBe('aligned');
  });

  it('falls back to the newest authored decode when the plate was republished', () => {
    // The regression this guards: pinning only on the content hash meant a
    // republished manifest silently turned every dot off, with no failing test.
    const scene = buildMemoryRoomSceneSpec(
      {
        ...base,
        assetPath: 'memory-scenes/problems/greedy/interval-scheduling.webp',
        assetKey: 'memory-scenes/problems/greedy/interval-scheduling.unknown.webp',
      },
      null,
    );
    expect(scene.hotspots.length).toBeGreaterThan(0);
    expect(scene.plateAlignment).toBe('legacy');
  });
});

describe('every authored room', () => {
  it('decodes without a dangling fact or character link', async () => {
    const summaries = Object.values(MEMORY_ROOM_SPEC_INDEX);
    expect(summaries.length).toBe(381);

    const problems: string[] = [];
    for (const summary of summaries) {
      const spec = await loadMemoryRoomSpec(summary.id);
      if (!spec) {
        problems.push(`${summary.id}: no spec in shard ${summary.shard}`);
        continue;
      }
      const scene = memoryRoomSceneSpecFromRoomSpec(spec, { ...base, key: summary.id });
      const errors = validateMemoryRoomSceneSpec(scene);
      if (errors.length) problems.push(`${summary.id}: ${errors.join('; ')}`);
      if (!scene.hotspots.length) problems.push(`${summary.id}: no dots`);

      // Two dots at one coordinate stack their glyphs and only the last-painted
      // one stays hoverable, so a cue the room stages becomes unreachable. This
      // is what clamping repeated slots to their final zone used to do.
      const seen = new Map<string, string>();
      for (const hotspot of scene.hotspots) {
        const at = `${hotspot.x},${hotspot.y}`;
        const other = seen.get(at);
        if (other) problems.push(`${summary.id}: ${hotspot.id} sits on ${other} at ${at}`);
        else seen.set(at, hotspot.id);
      }
    }
    expect(problems).toEqual([]);
  });

  it('resolves by plugin id as well as item id', () => {
    expect(memoryRoomSpecSummary('imp-56-squares-of-a-sorted-array')).toBeTruthy();
  });
});

describe('decodeMemoryRoom', () => {
  // The one-call entry point every surface uses. It exists so the spec index
  // and the asset lexicon stay behind an `import()` instead of riding into the
  // studio's static closure.
  it('decodes by id, accepting either name the problem goes by', async () => {
    const runtime = createTestRuntime();
    const byItemId = await decodeMemoryRoom('two-sum-sorted', undefined, base, 'legacy', runtime);
    expect(byItemId?.grammar).toBe('v2.0');
    expect(byItemId?.hotspots.length).toBeGreaterThan(0);

    const byPluginId = await decodeMemoryRoom(
      'unknown-item',
      'imp-56-squares-of-a-sorted-array',
      base,
      'legacy',
      runtime,
    );
    expect(byPluginId?.verification).toBe('authored');
  });

  it('resolves null for an item with no authored room', async () => {
    const runtime = createTestRuntime();
    expect(await decodeMemoryRoom('not-a-problem', undefined, base, 'legacy', runtime)).toBeNull();
  });
});
