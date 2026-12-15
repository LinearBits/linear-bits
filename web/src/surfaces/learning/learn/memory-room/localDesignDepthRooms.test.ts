import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DESIGN_PROBLEMS } from '@/content/designProblems';
import {
  buildMemoryRoomSceneSpec,
  validateMemoryRoomSceneSpec,
} from './decoder/roomDecodeRegistry';
import {
  localAuthorBeastDepthRoomSummaries,
  localDesignDepthRoomSummaries,
  withAuthorBeastDepthScene,
} from './localAuthorBeastDepthRooms';
import {
  MEMORY_SCENE_PREVIEW_PREFIX,
  memoryScenePreviewFile,
} from './memoryScenePreviews.testSupport';

function paintingExists(imageUrl: string): boolean {
  if (!imageUrl.startsWith(MEMORY_SCENE_PREVIEW_PREFIX)) {
    return existsSync(resolve(process.cwd(), 'public', imageUrl.slice(1)));
  }
  const file = memoryScenePreviewFile(imageUrl.slice(MEMORY_SCENE_PREVIEW_PREFIX.length));
  return file === null || existsSync(file);
}

describe('Design memory rooms', () => {
  it('covers every Design problem with a distinct local painting and an accurate domain', () => {
    const summaries = localDesignDepthRoomSummaries();

    expect(summaries.map(({ itemId }) => itemId)).toEqual(DESIGN_PROBLEMS.map(({ id }) => id));
    expect(new Set(summaries.map(({ imageUrl }) => imageUrl)).size).toBe(DESIGN_PROBLEMS.length);
    for (const [index, summary] of summaries.entries()) {
      const problem = DESIGN_PROBLEMS[index]!;
      expect(summary.canonicalName, problem.id).toBe(problem.title);
      expect(summary.domain, problem.id).toBe(problem.family);
      expect(summary.collection, problem.id).toBe('design');
      expect(paintingExists(summary.imageUrl), problem.id).toBe(true);
    }

    expect(localAuthorBeastDepthRoomSummaries()).toHaveLength(49);
  });

  it('maps each daily-life scene to implementation steps and a problem-identity probe', () => {
    for (const problem of DESIGN_PROBLEMS) {
      const base = buildMemoryRoomSceneSpec({
        key: `design/${problem.id}`,
        assetPath: `design/${problem.id}`,
        title: problem.title,
        roomName: problem.title,
        kindLabel: 'Design problem room',
        encoding: 'Problem-specific inference',
      });
      const scene = withAuthorBeastDepthScene(base, problem.id);

      expect(scene.grammar, problem.id).toBe('v3.1');
      expect(scene.status, problem.id).toBe('verified');
      expect(scene.plateAlignment, problem.id).toBe('aligned');
      expect(scene.turn?.trim(), problem.id).toBeTruthy();
      expect(scene.probe?.identity, problem.id).toContain(problem.title);
      expect(scene.characters.length, problem.id).toBeGreaterThan(0);
      expect(scene.facts.length, problem.id).toBeGreaterThanOrEqual(3);
      expect(scene.hotspots.length, problem.id).toBeGreaterThanOrEqual(3);
      expect(
        scene.facts.every((fact) => fact.code?.trim()),
        problem.id,
      ).toBe(true);
      expect(
        scene.hotspots.every((hotspot) => hotspot.code?.trim()),
        problem.id,
      ).toBe(true);
      expect(validateMemoryRoomSceneSpec(scene), problem.id).toEqual([]);
    }
  });
});
