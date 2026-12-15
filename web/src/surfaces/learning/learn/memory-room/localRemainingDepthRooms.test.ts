import { readFileSync } from 'node:fs';
import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import { GENERATED_PROBLEM_BRIEFS } from '@/content/_generated/problemBriefs';
import { describe, expect, it } from 'vitest';
import { validateMemoryRoomSceneSpec } from './decoder/roomDecodeRegistry';
import type { MemoryRoomSceneSpec } from './decoder/types';
import {
  localPracticeDepthRoomSummaries,
  withAuthorBeastDepthScene,
} from './localAuthorBeastDepthRooms';
import { remainingDepthRooms } from './localRemainingDepthRooms';
import { withTopologicalDepthScene } from './localTopologicalDepthRoom';
import { publicImageFile } from './memoryScenePreviews.testSupport';

const base: MemoryRoomSceneSpec = {
  key: 'preview',
  assetPath: 'preview.png',
  title: 'Preview',
  roomName: 'Preview',
  kindLabel: 'Problem room',
  encoding: 'Preview',
  imageWidth: 1672,
  imageHeight: 941,
  grammar: 'v3.1',
  verification: 'catalog',
  status: 'needs-review',
  characters: [],
  facts: [],
  hotspots: [],
};

describe('additional practice depth rooms', () => {
  it('gives every catalog problem an authored depth room', () => {
    const missing = Object.keys(GENERATED_PROBLEM_BRIEFS).filter(
      (itemId) => itemId !== 'topological-sort' && withAuthorBeastDepthScene(base, itemId) === base,
    );
    expect(missing).toEqual([]);
    expect(validateMemoryRoomSceneSpec(withTopologicalDepthScene(base))).toEqual([]);
  });

  it('gives every Free practice problem an authored depth room', () => {
    const missing = FREE_PRACTICE_ITEM_IDS.filter(
      (itemId) => withAuthorBeastDepthScene(base, itemId) === base,
    );
    expect(missing).toEqual([]);
    expect(validateMemoryRoomSceneSpec(withTopologicalDepthScene(base))).toEqual([]);
  });

  it('opens the same authored scene through equivalent catalog ids', () => {
    for (const [catalogId, roomId] of [
      ['trie', 'trie-methods-core'],
      ['prep-tries-implement-trie-methods', 'trie-methods-core'],
      ['prep-strings-is-palindrome', 'valid-palindrome-core'],
      ['prep-intervals-merge-intervals', 'merge-intervals-core'],
      ['imp-24-number-of-islands', 'number-of-islands'],
      ['imp-26-subsets', 'subsets'],
      ['prep-strings-min-window-substring', 'minimum-window-substring-core'],
      ['prep-sliding-window-minimum-window-substring', 'minimum-window-substring-core'],
      ['prep-trees-print-side-view', 'prep-trees-binary-tree-right-side-view'],
      ['prep-trees-print-vertical', 'prep-trees-binary-tree-vertical-order-traversal'],
      ['prep-linked-lists-reverse-linked-list', 'reverse-linked-list'],
      [
        'prep-linked-lists-deep-copy-random-pointers',
        'prep-linked-lists-copy-list-with-random-pointer',
      ],
      ['prep-matrices-print-matrix-in-spiral-order', 'prep-matrices-spiral-matrix'],
      ['prep-sorting-top-k-frequent-elements', 'prep-hash-maps-find-top-k-frequent-elements'],
      ['prep-math-multiply-strings', 'prep-math-multiply-string-numbers'],
      ['prep-math-power-two', 'prep-math-is-binary'],
    ] as const) {
      expect(withAuthorBeastDepthScene(base, catalogId)).toEqual(
        withAuthorBeastDepthScene(base, roomId),
      );
    }
  });

  it('keeps the Hash Maps last-pivot Kth Largest room separate from the first-pivot core', () => {
    const hash = remainingDepthRooms['prep-hash-maps-find-kth-largest'];
    const core = remainingDepthRooms['imp-49-kth-largest-element-in-an-array'];
    expect(hash?.roomId).toBe('hash-maps-kth-largest-last-pivot-depth-v1-2026-10-29');
    expect(hash?.facts.some((fact) => fact.code?.includes('pivot := a[hi]'))).toBe(true);
    expect(core?.facts.some((fact) => fact.code?.includes('pivot:=a[start]'))).toBe(true);
  });

  it('gives Bruno the anchor role in every union-find problem', () => {
    for (const itemId of [
      'union-find',
      'imp-1-subset-component',
      'imp-8-merging-communities',
      'imp-9-similar-string-groups',
      'imp-14-the-earliest-moment-when-everyone-become-friends',
      'imp-18-number-of-good-paths',
      'prep-hash-maps-remove-duplicate-contacts',
    ]) {
      expect(withAuthorBeastDepthScene(base, itemId).characters[0]?.id).toBe('bruno');
    }
  });

  it('shows Gigabyte in every selected BFS plate and Destiny at the completeness guard', () => {
    for (const itemId of [
      'imp-80-race-car',
      'prep-trees-binary-tree-vertical-order-traversal',
      'prep-trees-binary-tree-zigzag-level-order-traversal',
      'prep-trees-is-complete',
      'prep-trees-level-order',
      'prep-trees-nary-tree-level-order',
      'prep-trees-serialize-and-deserialize',
    ]) {
      const scene = withAuthorBeastDepthScene(base, itemId);
      expect(
        scene.characters.map((character) => character.id),
        itemId,
      ).toContain('gigabyte');
    }

    const complete = withAuthorBeastDepthScene(base, 'prep-trees-is-complete');
    expect(complete.characters.map((character) => character.id)).toContain('destiny');
    expect(complete.facts[2]?.code).toContain('if gap { return false }');
  });

  it('keeps Buffer beside math results constructed as strings', () => {
    for (const itemId of [
      'prep-math-base-26-encoding',
      'prep-math-convert-decimal-to-base-n',
      'prep-math-convert-integer-to-roman-numeral',
    ]) {
      const scene = withAuthorBeastDepthScene(base, itemId);
      expect(
        scene.characters.map((character) => character.id),
        itemId,
      ).toContain('buffer');
    }
  });

  it('keeps each new plate, cast, and Go cue aligned with its scene', () => {
    const problems: string[] = [];
    const summaries = localPracticeDepthRoomSummaries().filter(
      ({ itemId }) => itemId in remainingDepthRooms,
    );
    const approved = Object.entries(remainingDepthRooms).filter(
      ([itemId, room]) => itemId !== 'lru-cache-core' && room.plateApproved,
    );
    expect(summaries).toHaveLength(approved.length);

    for (const { itemId, imageUrl } of summaries) {
      const room = remainingDepthRooms[itemId]!;
      const scene = withAuthorBeastDepthScene(base, itemId);
      const file = publicImageFile(imageUrl);
      if (!file) continue;
      const image = readFileSync(file);
      if (image.toString('ascii', 1, 4) !== 'PNG') problems.push(`${itemId}: invalid PNG`);
      if (scene.imageWidth !== image.readUInt32BE(16)) problems.push(`${itemId}: image width`);
      if (scene.imageHeight !== image.readUInt32BE(20)) problems.push(`${itemId}: image height`);
      if (scene.facts.length !== 3 || scene.hotspots.length !== 3)
        problems.push(`${itemId}: expected three code-mapped stages`);
      if (scene.cueCodeLanguage !== (room.codeLanguage ?? 'go'))
        problems.push(`${itemId}: code language`);
      const characterIds = new Set(scene.characters.map((character) => character.id));
      if (
        !characterIds.has(room.performer) ||
        scene.hotspots.some(
          (hotspot) => !hotspot.characterId || !characterIds.has(hotspot.characterId),
        )
      )
        problems.push(`${itemId}: cast differs from scene`);
      if (scene.facts.some((fact) => !fact.code?.trim())) problems.push(`${itemId}: missing code`);
      problems.push(...validateMemoryRoomSceneSpec(scene).map((error) => `${itemId}: ${error}`));
    }

    expect(problems).toEqual([]);
  });
});
