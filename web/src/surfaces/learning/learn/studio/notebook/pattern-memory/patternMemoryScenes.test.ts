import patternNotebooks from '@linearbits/course-algorithms/notebooks';
import { catalogEntry } from '@linearbits/shared/assets';
import { CATALOG_MANIFEST } from '@linearbits/shared/assets/catalog-manifest-full';
import { describe, expect, it } from 'vitest';
import { allPatternLessons } from '@/content/patternLessons';
import {
  MEMORY_SCENE_LOGICAL_PATHS,
  palaceMemorySceneAssetPath,
  resolveMemorySceneImageId,
} from '@/lib/memory/palaceMemorySceneAssets';
import {
  CANVAS_ONLY_PATTERN_MEMORY_SCENES,
  CANVAS_PATTERN_MEMORY_SCENE_ID_BY_LESSON_ID,
  DIRECTED_CYCLE_PATTERN_MEMORY_SCENE_ID,
  getPatternMemoryScene,
  PATTERN_MEMORY_SCENE_BY_ID,
  PATTERN_MEMORY_SCENE_IDS,
  PATTERN_MEMORY_SCENES,
  resolvePatternMemorySceneId,
} from './patternMemoryScenes';
import { getPatternMusicSignature, PATTERN_MUSIC_SIGNATURES } from './patternMusicSignatures';

const COURSE_PATTERN_IDS = Object.keys(patternNotebooks)
  .filter((id) => id.startsWith('pattern-'))
  .sort();

const CHARACTER_MEMORY_HOUSE_IDENTITY = {
  'pattern-two-pointers': ['Array Motion', 'Meet in the Middle'],
  'pattern-sliding-window': ['Array Motion', 'One Out, One In'],
  'pattern-prefix-sum': ['Array Motion', 'Pour Once, Answer Forever'],
  'pattern-hash-map': ['Array Motion', 'One Hop, Zero Searching'],
  'pattern-sorting': ['Ordering Forge', 'The Vault Opens for Order'],
  'pattern-binary-search': ['Ordering Forge', 'Halve It Every Time'],
  'pattern-monotonic-stack': ['Ordering Forge', 'Eat the Bigger, Keep Climbing'],
  'pattern-intervals': ['Ordering Forge', 'Overlaps Fuse, Gaps Stay'],
  'pattern-heap-top-k': ['Structure Conservatory', 'Guard the Weakest Throne'],
  'pattern-cycle-detection': ['Structure Conservatory', 'The Loop Trap'],
  'pattern-linked-list-reversal': ['Structure Conservatory', 'Save Next, Then Flip'],
  'pattern-trie': ['Structure Conservatory', 'One Address per Leaf'],
  'pattern-bit-manipulation': ['State & Traversal', 'The XOR Cancel'],
  'pattern-bfs': ['State & Traversal', 'The Ripple Wins'],
  'pattern-dfs': ['State & Traversal', 'Dead Ends Are the Map'],
  'pattern-2-coloring': ['State & Traversal', 'Neighbors Never Match'],
  'pattern-topological-sort': ['Network Foundry', 'Unlock in Order'],
  'pattern-union-find': ['Network Foundry', 'Crown Under Crown'],
  'pattern-mst': ['Network Foundry', 'Cut the Loop'],
  'pattern-dijkstra': ['Network Foundry', 'Cheapest Total Wins'],
  'pattern-greedy': ['Strategy Sanctum', 'The Biggest Donut First'],
  'pattern-backtracking': ['Strategy Sanctum', 'Erase and Retry'],
  'pattern-dp': ['Strategy Sanctum', 'Solve Once, Reuse Forever'],
  'pattern-divide-and-conquer': ['Strategy Sanctum', 'Split, Solve, Merge'],
} as const;

describe('patternMemoryScenes', () => {
  it('is a 24-scene bijection with the pattern course', () => {
    const ids = PATTERN_MEMORY_SCENES.map((scene) => scene.id);
    const ordinals = PATTERN_MEMORY_SCENES.map((scene) => scene.ordinal);

    expect(PATTERN_MEMORY_SCENE_IDS).toHaveLength(24);
    expect(PATTERN_MEMORY_SCENES).toHaveLength(24);
    expect(new Set(ids)).toHaveLength(24);
    expect(new Set(ordinals)).toHaveLength(24);
    expect([...ids].sort()).toEqual(COURSE_PATTERN_IDS);
    expect([...PATTERN_MEMORY_SCENE_IDS].sort()).toEqual(COURSE_PATTERN_IDS);
    expect(ordinals).toEqual(Array.from({ length: 24 }, (_, index) => index + 1));
    for (const scene of PATTERN_MEMORY_SCENES) {
      expect([scene.room, scene.sceneName], scene.id).toEqual(
        CHARACTER_MEMORY_HOUSE_IDENTITY[scene.id],
      );
    }
  });

  it('attaches one distinct melody blueprint to every course and supplemental scene', () => {
    const scenes = [...PATTERN_MEMORY_SCENES, ...CANVAS_ONLY_PATTERN_MEMORY_SCENES];
    const signatureIds = Object.keys(PATTERN_MUSIC_SIGNATURES).sort();
    const sceneIds = scenes.map((scene) => scene.id).sort();
    const fingerprints = new Set<string>();

    expect(signatureIds).toEqual(sceneIds);
    expect(signatureIds).toHaveLength(25);

    for (const scene of scenes) {
      const signature = getPatternMusicSignature(scene.id);

      expect(signature.bars, scene.id).toBe(4);
      expect(signature.status, scene.id).toBe('designed');
      expect(signature.bpm, scene.id).toBeGreaterThanOrEqual(60);
      expect(signature.bpm, scene.id).toBeLessThanOrEqual(160);
      expect(signature.meter, scene.id).toMatch(/^\d+\/(?:4|8)$/);
      expect(signature.motif.trim().split(/\s+/), scene.id).toHaveLength(8);
      expect(
        [
          signature.tonic,
          signature.mode,
          signature.motif,
          signature.leadTimbre,
          signature.semanticCue,
        ].every((value) => value.trim().length > 0),
        scene.id,
      ).toBe(true);
      expect('generationPrompt' in signature, scene.id).toBe(false);

      fingerprints.add(
        [
          signature.bpm,
          signature.meter,
          signature.tonic,
          signature.mode,
          signature.motif,
          signature.leadTimbre,
        ].join('|'),
      );
    }

    expect(fingerprints.size).toBe(25);
    expect(getPatternMusicSignature('pattern-directed-cycle-detection').motif).not.toBe(
      getPatternMusicSignature('pattern-cycle-detection').motif,
    );
  });

  it('provides complete, focused scene copy', () => {
    for (const scene of PATTERN_MEMORY_SCENES) {
      const scalarFields = [
        scene.id,
        scene.title,
        scene.sceneName,
        scene.room,
        scene.anchor,
        scene.mechanism,
        scene.recall,
        scene.recognition,
        scene.invariant,
        scene.pitfall,
        scene.complexity,
        scene.accent,
      ];

      expect(scalarFields.every((value) => value.trim().length > 0)).toBe(true);
      expect(scene.moves).toHaveLength(3);
      expect(scene.moves.every((move) => move.trim().length > 0)).toBe(true);
    }
  });

  it('indexes each scene by its canonical lesson id', () => {
    for (const scene of PATTERN_MEMORY_SCENES) {
      expect(PATTERN_MEMORY_SCENE_BY_ID[scene.id]).toBe(scene);
      expect(getPatternMemoryScene(scene.id)).toBe(scene);
    }

    expect(getPatternMemoryScene('not-a-pattern')).toBeUndefined();
    expect(getPatternMemoryScene('constructor')).toBeUndefined();
    expect(getPatternMemoryScene('toString')).toBeUndefined();
    expect(getPatternMemoryScene('__proto__')).toBeUndefined();
  });

  it('maps every canvas playbook explicitly without conflating directed and pointer cycles', () => {
    const canvasLessonIds = allPatternLessons()
      .map((lesson) => lesson.id)
      .sort();

    expect(Object.keys(CANVAS_PATTERN_MEMORY_SCENE_ID_BY_LESSON_ID).sort()).toEqual(
      canvasLessonIds,
    );
    for (const lessonId of canvasLessonIds) {
      const sceneId = resolvePatternMemorySceneId(lessonId);
      expect(sceneId, lessonId).toBe(
        CANVAS_PATTERN_MEMORY_SCENE_ID_BY_LESSON_ID[
          lessonId as keyof typeof CANVAS_PATTERN_MEMORY_SCENE_ID_BY_LESSON_ID
        ],
      );
      expect(getPatternMemoryScene(lessonId)?.id, lessonId).toBe(sceneId);
    }

    expect(resolvePatternMemorySceneId('cycle-detection')).toBe(
      DIRECTED_CYCLE_PATTERN_MEMORY_SCENE_ID,
    );
    expect(getPatternMemoryScene('cycle-detection')?.title).toBe('Directed Graph Cycle Detection');
    expect(getPatternMemoryScene('pattern-cycle-detection')?.title).toBe('Fast & Slow Pointers');
  });

  it('keeps the directed-cycle scene outside the canonical 24-course sequence', () => {
    expect(CANVAS_ONLY_PATTERN_MEMORY_SCENES).toHaveLength(1);
    expect(CANVAS_ONLY_PATTERN_MEMORY_SCENES[0]?.id).toBe(DIRECTED_CYCLE_PATTERN_MEMORY_SCENE_ID);
    expect(PATTERN_MEMORY_SCENES).toHaveLength(24);
    expect(PATTERN_MEMORY_SCENE_BY_ID[DIRECTED_CYCLE_PATTERN_MEMORY_SCENE_ID]).toBe(
      CANVAS_ONLY_PATTERN_MEMORY_SCENES[0],
    );
  });

  it('resolves an optimized realistic first-slide image for every scene', () => {
    for (const scene of PATTERN_MEMORY_SCENES) {
      const assetPath = palaceMemorySceneAssetPath(scene.id);
      expect(assetPath, scene.id).not.toBeNull();
      const sceneId = resolveMemorySceneImageId(scene.id);
      expect(sceneId, scene.id).not.toBeNull();
      if (!sceneId) continue;
      const logical = MEMORY_SCENE_LOGICAL_PATHS[sceneId];
      expect(catalogEntry(logical), scene.id).toBeTruthy();
      // Byte counts are publish provenance, not runtime data — the browser
      // manifest no longer carries them, so assert against the full one.
      const published = CATALOG_MANIFEST.assets[logical];
      expect(published, scene.id).toBeTruthy();
      expect(published!.bytes, scene.id).toBeGreaterThan(20_000);
      expect(published!.bytes, scene.id).toBeLessThan(500_000);
    }
  });
});
