import { describe, expect, it } from 'vitest';
import { MEMORY_ROOM_CHARACTERS, memoryRoomCharacterId } from './characterRegistry';
import {
  AUTHORED_MEMORY_ROOM_ASSET_PATHS,
  buildMemoryRoomSceneSpec,
  resolveMemoryRoomScene,
  validateMemoryRoomSceneSpec,
} from './roomDecodeRegistry';
import { MEMORY_ROOM_CHARACTER_IDS, type MemoryRoomSceneSpec } from './types';
import { PROBLEM_ROOM_SELECTION_POLICY } from '@linearbits/shared/assets/problem-room-selections';

describe('memory-room decoder registry', () => {
  it('covers the full v1.10 cast without substituting missing portraits', () => {
    expect(Object.keys(MEMORY_ROOM_CHARACTERS)).toEqual([...MEMORY_ROOM_CHARACTER_IDS]);
    // Lumen's and Cogs' sheets landed 2026-08-17 as bundled assets (see
    // characterRegistry) — the whole v1.10 cast now has art.
    expect(MEMORY_ROOM_CHARACTERS.lumen.portrait.status).toBe('available');
    expect(MEMORY_ROOM_CHARACTERS.cogs.portrait.status).toBe('available');
    expect(MEMORY_ROOM_CHARACTERS['prof-quest'].portrait.status).toBe('available');
    expect(memoryRoomCharacterId('TESS')).toBe('ness');
    expect(memoryRoomCharacterId('Digger')).toBe('badger');
    expect(memoryRoomCharacterId('Professor Quest')).toBe('prof-quest');
  });

  it('keys authored cast and dots to the exact logical plate', () => {
    const canonical = resolveMemoryRoomScene(
      'memory-scenes/problems/greedy/interval-scheduling.webp',
      'memory-scenes/problems/greedy/interval-scheduling.679127af5aa3.webp',
    );
    expect(canonical?.characters.map((character) => character.id)).toEqual(['ben']);
    expect(canonical?.hotspots.length).toBeGreaterThan(0);
    expect(canonical?.plateAlignment).toBe('aligned');
    const legacy = resolveMemoryRoomScene(
      'memory-scenes/problems/greedy/interval-scheduling.webp',
      'memory-scenes/problems/greedy/interval-scheduling.6e0a0b024b03.webp',
    );
    expect(legacy?.roomName).toBe('Booking office');
    expect(legacy?.characters.length).toBe(3);
    expect(legacy?.plateAlignment).toBe('aligned');
    // A path nobody has authored a decode for still resolves to nothing.
    expect(
      resolveMemoryRoomScene('memory-scenes/problems/greedy/interval-scheduling-lighthouse.webp'),
    ).toBeNull();
    expect(AUTHORED_MEMORY_ROOM_ASSET_PATHS).toContain(
      'memory-scenes/problems/greedy/interval-scheduling.webp',
    );
  });

  it('decodes the Alien Dictionary cue with Gigabyte at all three depth stations', () => {
    const assetPath = 'memory-scenes/problems/graphs/imp-2-alien-dictionary/visual-cue.webp';
    const assetKey =
      'memory-scenes/problems/graphs/imp-2-alien-dictionary/visual-cue.e5ffe9f6edfe.webp';
    const scene = buildMemoryRoomSceneSpec({
      key: assetPath,
      assetPath,
      assetKey,
      title: 'Alien Dictionary',
      roomName: 'Alien Dictionary',
      kindLabel: 'Problem room',
      encoding: 'Topological sort',
    });
    expect(scene.plateAlignment).toBe('aligned');
    expect(scene.grammar).toBe('v3.1');
    expect(scene.characters.map((character) => character.id)).toEqual(['gigabyte']);
    expect(scene.hotspots.filter((hotspot) => hotspot.characterId === 'gigabyte')).toHaveLength(3);
    expect(scene.facts.map((fact) => fact.value).join(' ')).toContain('wrt, wrf, er, ett, rftt');
    expect(scene.facts.map((fact) => fact.value).join(' ')).toContain('w e r t f');
    expect(validateMemoryRoomSceneSpec(scene)).toEqual([]);
  });

  it('degrades to the newest decode when the plate revision is unrecognised', () => {
    // THE REGRESSION THIS GUARDS. These pins used to be exact-match only, and
    // the catalog manifest was republished on 2026-08-17 — every pinned key went
    // stale at once, `resolveMemoryRoomScene` returned null for all three
    // authored rooms, and no learner saw a dot again. Nothing failed, because
    // "fall back to the catalog passport" is a legal state.
    //
    // Falling back to the newest authored decode keeps the room readable and
    // moves the claim into `plateAlignment`, which is rendered as a visible
    // badge and hollow dots rather than silence.
    for (const assetKey of [
      undefined,
      'memory-scenes/problems/greedy/interval-scheduling.unknown.webp',
    ]) {
      const drifted = resolveMemoryRoomScene(
        'memory-scenes/problems/greedy/interval-scheduling.webp',
        assetKey,
      );
      expect(drifted).not.toBeNull();
      expect(drifted?.hotspots.length).toBeGreaterThan(0);
      expect(drifted?.plateAlignment).toBe('legacy');
    }
  });

  it('does not show stale handwritten dots on the published N-Queens repaint', () => {
    const selection = PROBLEM_ROOM_SELECTION_POLICY.selections.find(
      (item) => item.itemId === 'n-queens',
    )!;
    const room = selection.publishedRooms.find((item) => item.roomId === 'problem')!;
    expect(resolveMemoryRoomScene(room.logicalPath, room.assetKey)).toBeNull();
    const waiting = buildMemoryRoomSceneSpec({
      key: room.logicalPath,
      assetPath: room.logicalPath,
      assetKey: room.assetKey,
      title: selection.title,
      roomName: selection.title,
      kindLabel: 'Problem room',
      encoding: 'Place one queen per row.',
    });
    expect(waiting.hotspots).toEqual([]);
  });

  it('builds a useful catalog passport without inferring cast or dots', () => {
    const scene = buildMemoryRoomSceneSpec({
      key: 'alternate',
      assetPath: 'memory-scenes/problems/arrays/example-alternate.webp',
      title: 'Example',
      roomName: 'Example room',
      kindLabel: 'Problem room',
      encoding: 'A verified catalog caption.',
      route: 'Memory House / Arrays / Example',
    });
    expect(scene.status).toBe('needs-review');
    expect(scene.characters).toEqual([]);
    expect(scene.hotspots).toEqual([]);
    expect(scene.facts.some((fact) => fact.detail === 'A verified catalog caption.')).toBe(true);
  });

  it('uses published semantic metadata for a useful fallback without inventing dots', () => {
    const scene = buildMemoryRoomSceneSpec({
      key: 'extended',
      assetPath: 'memory-scenes/problems/arrays/example/extended.webp',
      title: 'Example',
      roomName: 'Example room',
      kindLabel: 'Problem room',
      encoding: 'Fallback caption',
      metadata: {
        setting: { id: 'pantry-run', structure: 'Array / list' },
        techniques: {
          pattern: 'Opposing two pointers',
          beacons: [{ id: 'long-arms', meaning: 'Pointers begin at opposite ends.' }],
          modifiers: ['sorted input'],
        },
        characters: [{ id: 'ness', roles: ['performer', 'cast'] }],
        props: [
          { id: 'numbered-jars', meaning: 'The sorted values.' },
          { id: 'target-balance', meaning: 'The target sum.' },
        ],
        channels: {
          difficulty: 'Easy',
          complexity: 'O(n)',
          trap: 'Do not discard the sorted order.',
        },
        mnemonic: 'Move the end whose value can repair the sum.',
        solutionCue: 'Compare both ends and move only the end that can repair the sum.',
        enrichment: 'Both endpoints and the target remain visible.',
      },
    });

    expect(scene.hotspots).toEqual([]);
    expect(scene.characters).toEqual([]);
    expect(scene.facts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Pattern', value: 'Opposing two pointers' }),
        expect.objectContaining({
          label: 'Characters',
          value: 'ness (performer, cast)',
        }),
        expect.objectContaining({
          label: 'Coding props',
          value: 'numbered-jars: The sorted values.; target-balance: The target sum.',
        }),
        expect.objectContaining({ label: 'Complexity', value: 'O(n)' }),
        expect.objectContaining({ label: 'Trap', value: 'Do not discard the sorted order.' }),
      ]),
    );
  });

  it('marks a decode as approximate when the plate has been republished under it', () => {
    const scene = buildMemoryRoomSceneSpec({
      key: 'drifted-primary',
      assetPath: 'memory-scenes/problems/backtracking/n-queens.webp',
      assetKey: 'memory-scenes/problems/backtracking/n-queens.future.webp',
      title: 'N-Queens',
      roomName: 'N-Queens',
      kindLabel: 'Problem room',
      encoding: 'One queen per row.',
    });
    // The room is still explained; what changes is the claim about the dots.
    expect(scene.characters.length).toBeGreaterThan(0);
    expect(scene.hotspots.length).toBeGreaterThan(0);
    expect(scene.plateAlignment).toBe('legacy');
  });

  it('rejects out-of-bounds and dangling authored hotspots', () => {
    const valid = resolveMemoryRoomScene(
      'memory-scenes/problems/backtracking/n-queens.webp',
      'memory-scenes/problems/backtracking/n-queens.e21bd160aab0.webp',
    )!;
    const invalid = {
      ...valid,
      hotspots: [
        ...valid.hotspots,
        valid.hotspots[0]!,
        {
          id: 'outside',
          label: 'Outside',
          x: 101,
          y: -1,
          characterId: 'h',
          factId: 'missing',
          detail: 'Invalid fixture',
        },
      ],
    } satisfies MemoryRoomSceneSpec;
    expect(validateMemoryRoomSceneSpec(invalid)).toEqual([
      `duplicate hotspot id: ${valid.hotspots[0]!.id}`,
      'hotspot outside plate: outside',
      'unknown fact for hotspot outside: missing',
      'unknown character for hotspot outside: h',
    ]);
  });
});
