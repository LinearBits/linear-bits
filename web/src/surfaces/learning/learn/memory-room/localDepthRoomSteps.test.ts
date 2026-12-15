import { describe, expect, it } from 'vitest';
import { buildMemoryRoomSceneSpec } from './decoder/roomDecodeRegistry';
import { arraysDepthRooms } from './localArraysDepthRooms';
import {
  AUTHOR_BEAST_PAGE_ITEM_IDS,
  AUTHOR_BEAST_STANDALONE_ITEM_IDS,
  withAuthorBeastDepthScene,
} from './localAuthorBeastDepthRooms';
import { designDepthRoomsA } from './localDesignDepthRoomsA';
import { designDepthRoomsB } from './localDesignDepthRoomsB';
import { designDepthRoomsC } from './localDesignDepthRoomsC';
import { dynamicProgrammingDepthRooms } from './localDynamicProgrammingDepthRooms';
import { remainingDepthRooms } from './localRemainingDepthRooms';
import { buildStepLanguage, memoryRoomDepthLadder } from './study/depthLadder';

function ladderFor(itemId: string) {
  const base = buildMemoryRoomSceneSpec({
    key: `depth/${itemId}`,
    assetPath: `depth/${itemId}`,
    title: itemId,
    roomName: itemId,
    kindLabel: 'Problem room',
    encoding: 'Problem-specific inference',
  });
  const scene = withAuthorBeastDepthScene(base, itemId);
  return scene === base ? null : { scene, ladder: memoryRoomDepthLadder(scene) };
}

/** Block-brace depth across the composed steps, string literals ignored. */
function braceWalk(snippets: readonly string[]) {
  let depth = 0;
  let lowest = 0;
  for (const snippet of snippets) {
    for (const ch of snippet.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '')) {
      if (ch === '{') depth += 1;
      if (ch === '}') lowest = Math.min(lowest, (depth -= 1));
    }
  }
  return { depth, lowest };
}

describe('depth room Build steps', () => {
  it('composes Two Sum II into one program: each move once, no stray braces', () => {
    const { scene, ladder } = ladderFor('two-sum-sorted')!;
    expect(buildStepLanguage(ladder, scene.cueCodeLanguage)).toBe('go');
    const snippets = ladder.steps.map((step) => step.snippet ?? '');
    const lines = snippets.join('\n').split('\n');
    expect(lines.filter((line) => /\} *\}/.test(line))).toEqual([]);
    expect(lines.filter((line) => line.trim() === 'right--')).toHaveLength(1);
    expect(lines.filter((line) => line.trim() === 'left++')).toHaveLength(1);
    expect(snippets[2]).toContain('if sum == target {');
    expect(braceWalk(snippets)).toEqual({ depth: 0, lowest: 0 });
  });

  it('never shows a brace with no block to close in any bundled depth room', () => {
    const ids = new Set<string>([
      ...Object.keys(arraysDepthRooms),
      ...Object.keys(designDepthRoomsA),
      ...Object.keys(designDepthRoomsB),
      ...Object.keys(designDepthRoomsC),
      ...Object.keys(dynamicProgrammingDepthRooms),
      ...Object.keys(remainingDepthRooms),
      ...AUTHOR_BEAST_PAGE_ITEM_IDS,
      ...AUTHOR_BEAST_STANDALONE_ITEM_IDS,
    ]);
    const stray: string[] = [];
    let goRooms = 0;
    for (const itemId of ids) {
      const built = ladderFor(itemId);
      if (!built || built.scene.cueCodeLanguage !== 'go') continue;
      goRooms += 1;
      const snippets = built.ladder.steps.map((step) => step.snippet ?? '');
      if (braceWalk(snippets).lowest < 0) stray.push(itemId);
      if (snippets.some((snippet) => snippet.split('\n').some((line) => /^\s*\} *\}/.test(line))))
        stray.push(itemId);
    }
    expect(goRooms).toBeGreaterThan(300);
    expect(stray).toEqual([]);
  });
});
