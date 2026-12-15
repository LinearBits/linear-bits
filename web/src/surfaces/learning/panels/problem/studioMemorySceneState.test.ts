/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetProblemMemoryCardsForTesting } from '@/store/persistence/problemMemoryCards';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  clearStudioMemoryScene,
  createEmptyStudioMemoryScene,
  hydrateStudioMemoryScene,
  readStudioMemoryScene,
  writeStudioMemoryScene,
  type StudioMemorySceneDraft,
} from './studioMemorySceneState';

describe('studioMemorySceneState', () => {
  beforeEach(() => {
    localStorage.clear();
    resetProblemMemoryCardsForTesting();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('falls back safely and normalizes malformed scene fields', () => {
    expect(hydrateStudioMemoryScene(null)).toEqual(createEmptyStudioMemoryScene());

    const scene = hydrateStudioMemoryScene({
      version: 99,
      title: `  ${'T'.repeat(80)}  `,
      note: `  ${'N'.repeat(500)}  `,
      background: 'lava',
      templateId: 'missing',
      updatedAt: -15.7,
      shapes: [
        {
          id: ' hero ',
          kind: 'label',
          x: Number.POSITIVE_INFINITY,
          y: -100,
          scale: 9,
          rotation: -450,
          color: 'missing',
          text: `  ${'R'.repeat(30)}  `,
        },
        {
          id: 'hero',
          kind: 'dog',
          x: 100,
          y: 100,
          scale: 1,
          rotation: 0,
          color: 'blue',
        },
        {
          id: 'unknown',
          kind: 'spaceship',
        },
        {
          id: 'dog',
          kind: 'dog',
          x: 999,
          y: 999,
          scale: 0,
          rotation: 721,
          color: 'rose',
          text: 'not stored on non-label shapes',
        },
      ],
    });

    expect(scene).toEqual({
      version: 1,
      title: 'T'.repeat(72),
      note: 'N'.repeat(480),
      background: 'grid',
      templateId: 'custom',
      shapes: [
        {
          id: 'hero',
          kind: 'label',
          x: 320,
          y: 28,
          scale: 2.2,
          rotation: 270,
          color: 'mint',
          text: 'R'.repeat(18),
        },
        {
          id: 'dog',
          kind: 'dog',
          x: 612,
          y: 332,
          scale: 0.55,
          rotation: 1,
          color: 'rose',
        },
      ],
      updatedAt: 0,
    });
  });

  it('keeps at most twenty-four valid shapes', () => {
    const scene = hydrateStudioMemoryScene({
      shapes: Array.from({ length: 30 }, (_, index) => ({
        id: `shape-${index}`,
        kind: index === 0 ? 'unknown' : 'star',
        x: 100,
        y: 100,
        scale: 1,
        rotation: 0,
        color: 'amber',
      })),
    });

    expect(scene.shapes).toHaveLength(24);
    expect(scene.shapes[0]?.id).toBe('shape-1');
    expect(scene.shapes.at(-1)?.id).toBe('shape-24');
  });

  it('writes a normalized scene through the aggregate problem-memory store', () => {
    const itemId = 'prep-arrays-merge-two-sorted-arrays-round-trip';
    const draft: StudioMemorySceneDraft = {
      title: '  Tail-first feast  ',
      note: '  The dog takes the larger burger from the back.  ',
      background: 'night',
      templateId: 'hungry-dog',
      shapes: [
        {
          id: 'dog-1',
          kind: 'dog',
          x: 180,
          y: 190,
          scale: 1.25,
          rotation: -1,
          color: 'blue',
        },
        {
          id: 'burger-1',
          kind: 'burger',
          x: 430,
          y: 190,
          scale: 0.9,
          rotation: 8,
          color: 'amber',
        },
      ],
    };

    const saved = writeStudioMemoryScene(itemId, draft, 1234.9);

    expect(saved).toEqual({
      ...draft,
      version: 1,
      title: 'Tail-first feast',
      note: 'The dog takes the larger burger from the back.',
      shapes: [
        {
          ...draft.shapes[0],
          rotation: 359,
        },
        {
          ...draft.shapes[1],
        },
      ],
      updatedAt: 1234,
    });
    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROBLEM_MEMORY_CARDS) ?? 'null');
    expect(persisted.cards[itemId].scene).toEqual({
      payload: {
        version: 1,
        title: saved.title,
        note: saved.note,
        background: saved.background,
        templateId: saved.templateId,
        shapes: saved.shapes,
      },
      updatedAt: saved.updatedAt,
    });
    expect(readStudioMemoryScene(itemId)).toEqual(saved);

    clearStudioMemoryScene(itemId);
    expect(readStudioMemoryScene(itemId)).toEqual(createEmptyStudioMemoryScene());
  });
});
