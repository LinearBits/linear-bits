import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateMemoryRoomSceneSpec } from './decoder/roomDecodeRegistry';
import type { MemoryRoomSceneSpec } from './decoder/types';
import {
  AUTHOR_BEAST_STANDALONE_ITEM_IDS,
  localAuthorBeastDepthRoomSummaries,
  withAuthorBeastDepthScene,
} from './localAuthorBeastDepthRooms';
import { localAuthorBeastStandaloneSolutions } from './localAuthorBeastStandaloneSolutions';
import { cueTokens, matchCueLines } from './study/inferredCode';
import {
  TOPOLOGICAL_DEPTH_IMAGE_PATH,
  withTopologicalDepthScene,
} from './localTopologicalDepthRoom';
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

describe('Author Beast depth room metadata', () => {
  it('keeps the separate Topological Sort preview on its Go cues and image coordinates', () => {
    const scene = withTopologicalDepthScene(base);
    expect(scene.cueCodeLanguage).toBe('go');
    expect(scene.hotspots).toHaveLength(5);
    const file = publicImageFile(TOPOLOGICAL_DEPTH_IMAGE_PATH);
    if (file) {
      const image = readFileSync(file);
      expect(scene.imageWidth).toBe(image.readUInt32BE(16));
      expect(scene.imageHeight).toBe(image.readUInt32BE(20));
    }
    expect(validateMemoryRoomSceneSpec(scene)).toEqual([]);
    expect(
      scene.hotspots.every(
        (hotspot) => hotspot.x >= 0 && hotspot.x <= 100 && hotspot.y >= 0 && hotspot.y <= 100,
      ),
    ).toBe(true);
  });

  it('keeps every preview cue linked, inside its plate, and consistent with its Go note', () => {
    const summaries = localAuthorBeastDepthRoomSummaries();
    const problems: string[] = [];
    const ids = new Set<string>();

    for (const { itemId } of summaries) {
      if (ids.has(itemId)) problems.push(`${itemId}: duplicate item id`);
      ids.add(itemId);
      const scene = withAuthorBeastDepthScene(base, itemId);
      if (scene === base) {
        problems.push(`${itemId}: missing scene`);
        continue;
      }
      problems.push(...validateMemoryRoomSceneSpec(scene).map((error) => `${itemId}: ${error}`));
      if (scene.cueCodeLanguage !== 'go') problems.push(`${itemId}: code language is not Go`);
      if (!scene.facts.length || !scene.hotspots.length) problems.push(`${itemId}: missing cues`);
      const facts = new Map(scene.facts.map((fact) => [fact.id, fact]));
      if (facts.size !== scene.facts.length) problems.push(`${itemId}: duplicate fact id`);
      for (const hotspot of scene.hotspots) {
        const code = hotspot.factId ? facts.get(hotspot.factId)?.code : undefined;
        if (code && hotspot.code && code !== hotspot.code) {
          problems.push(`${itemId}: ${hotspot.id} has a different Go note from its fact`);
        }
      }
    }

    expect(summaries.length).toBeGreaterThan(40);
    expect(problems).toEqual([]);
  });

  it('uses each preview image’s real dimensions for its annotation layer', () => {
    const problems: string[] = [];
    for (const { itemId, imageUrl } of localAuthorBeastDepthRoomSummaries()) {
      const scene = withAuthorBeastDepthScene(base, itemId);
      const file = publicImageFile(imageUrl);
      if (!file) continue;
      const image = readFileSync(file);
      const width = image.readUInt32BE(16);
      const height = image.readUInt32BE(20);
      if (scene.imageWidth !== width || scene.imageHeight !== height) {
        problems.push(
          `${itemId}: ${scene.imageWidth}×${scene.imageHeight} instead of ${width}×${height}`,
        );
      }
    }
    expect(problems).toEqual([]);
  });

  it('keeps preview pin centers distinct at full image size', () => {
    const crowded: string[] = [];
    for (const { itemId } of localAuthorBeastDepthRoomSummaries()) {
      const scene = withAuthorBeastDepthScene(base, itemId);
      for (let index = 0; index < scene.hotspots.length; index += 1) {
        const first = scene.hotspots[index]!;
        for (const second of scene.hotspots.slice(index + 1)) {
          if (
            (Math.abs(first.x - second.x) * (scene.imageWidth ?? 1672)) / 100 < 24 &&
            (Math.abs(first.y - second.y) * (scene.imageHeight ?? 941)) / 100 < 24
          ) {
            crowded.push(`${itemId}: ${first.id} / ${second.id}`);
          }
        }
      }
    }
    expect(crowded).toEqual([]);
  });

  it('publishes Go, Python, and Java solutions aligned with every standalone room cue', () => {
    const failures: string[] = [];
    for (const itemId of AUTHOR_BEAST_STANDALONE_ITEM_IDS) {
      const variants = localAuthorBeastStandaloneSolutions(itemId);
      const langs = variants.map((variant) => variant.lang);
      if (JSON.stringify(langs) !== JSON.stringify(['go', 'python', 'java'])) {
        failures.push(`${itemId}: expected ['go', 'python', 'java'], got ${JSON.stringify(langs)}`);
      }
      const scene = withAuthorBeastDepthScene(base, itemId);
      for (const fact of scene.facts) {
        if (!fact.code) continue;
        const tokens = cueTokens(fact.code, scene.cueCodeLanguage);
        for (const variant of variants) {
          const match = matchCueLines(variant.text, tokens);
          if (!match.lines.length) {
            failures.push(`${itemId} (${variant.lang}): cue "${fact.id}" matched 0 lines`);
          }
        }
      }
    }
    expect(failures).toEqual([]);
  });
});
