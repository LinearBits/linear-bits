/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  readStudioMemoryCue,
  readStudioPersonalMemoryCard,
  writeStudioMemoryCue,
  writeStudioPersonalMemoryCard,
} from '@/surfaces/learning/panels/problem/studioMemoryCueState';
import {
  readStudioMemoryScene,
  writeStudioMemoryScene,
  type StudioMemorySceneDraft,
} from '@/surfaces/learning/panels/problem/studioMemorySceneState';
import { setSyncActive } from '@/store/persistence/sync/syncSession';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  createEmptyProblemMemoryCards,
  hydrateProblemMemoryCards,
  mergeProblemMemoryCards,
  resetProblemMemoryCardsForTesting,
  writePersonalProblemMemoryCard,
  writeSceneProblemMemoryCard,
  type PersonalProblemMemoryCard,
  type ProblemMemoryCardsData,
  type SceneProblemMemoryCard,
} from './problemMemoryCards';

const fetchSpy = vi.fn();

function personal(label: string, updatedAt: number): PersonalProblemMemoryCard {
  return { title: `${label} title`, body: `${label} body`, updatedAt };
}

function scene(label: string, updatedAt: number): SceneProblemMemoryCard {
  return { payload: { label }, updatedAt };
}

function data(cards: ProblemMemoryCardsData['cards']): ProblemMemoryCardsData {
  return { version: 1, cards };
}

describe('problemMemoryCards', () => {
  beforeEach(() => {
    setSyncActive(false);
    localStorage.clear();
    vi.stubGlobal('fetch', fetchSpy);
    fetchSpy.mockReset();
    resetProblemMemoryCardsForTesting();
    fetchSpy.mockClear();
  });

  afterEach(() => {
    setSyncActive(false);
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('hydrates valid sections while rejecting and bounding malformed data', () => {
    expect(hydrateProblemMemoryCards(null)).toEqual(createEmptyProblemMemoryCards());

    const hydrated = hydrateProblemMemoryCards({
      version: 99,
      cards: {
        ' merge-problem ': {
          personal: {
            title: `  ${'T'.repeat(80)}  `,
            body: `  ${'B'.repeat(740)}  `,
            updatedAt: 12.9,
          },
          scene: {
            payload: {
              background: 'night',
              templateId: 'rear-loader',
              shapes: [
                { id: 'dog-1', kind: 'dog', x: 120, y: 140, scale: 1, rotation: 0, color: 'amber' },
              ],
              nested: { cue: 'dog and burger' },
              updatedAt: 999,
            },
            updatedAt: 34.8,
          },
        },
        empty: {
          problemId: 'empty',
          personal: { title: '   ', body: null, updatedAt: 10 },
          scene: { payload: [], updatedAt: 10 },
        },
        prototype: {
          personal: { title: 'unsafe', body: 'unsafe', updatedAt: 10 },
        },
        oversized: {
          scene: {
            payload: { blob: 'x'.repeat(64 * 1024) },
            updatedAt: 10,
          },
        },
      },
    });

    expect(hydrated).toEqual({
      version: 1,
      cards: {
        'merge-problem': {
          problemId: 'merge-problem',
          personal: {
            title: 'T'.repeat(72),
            body: 'B'.repeat(720),
            updatedAt: 12,
          },
          // `nested` is an unknown key and is stripped; the scene is rebuilt to the
          // exact wire shape the API accepts.
          scene: {
            payload: {
              version: 1,
              title: '',
              note: '',
              background: 'night',
              templateId: 'rear-loader',
              shapes: [
                { id: 'dog-1', kind: 'dog', x: 120, y: 140, scale: 1, rotation: 0, color: 'amber' },
              ],
            },
            updatedAt: 34,
          },
        },
      },
    });
  });

  it('merges personal and scene sections independently by latest update', () => {
    const merged = mergeProblemMemoryCards(
      data({
        merge: {
          problemId: 'merge',
          personal: personal('local older', 10),
          scene: scene('local newer', 40),
        },
      }),
      data({
        merge: {
          problemId: 'merge',
          personal: personal('remote newer', 20),
          scene: scene('remote older', 30),
        },
      }),
    );

    expect(merged.cards.merge).toEqual({
      problemId: 'merge',
      personal: personal('remote newer', 20),
      scene: scene('local newer', 40),
    });
  });

  it('keeps local sections on equal timestamps', () => {
    const merged = mergeProblemMemoryCards(
      data({
        merge: {
          problemId: 'merge',
          personal: personal('local', 50),
          scene: scene('local', 60),
        },
      }),
      data({
        merge: {
          problemId: 'merge',
          personal: personal('remote', 50),
          scene: scene('remote', 60),
        },
      }),
    );

    expect(merged.cards.merge).toEqual({
      problemId: 'merge',
      personal: personal('local', 50),
      scene: scene('local', 60),
    });
  });

  it('unions disjoint problems and disjoint sections of one problem', () => {
    const merged = mergeProblemMemoryCards(
      data({
        local: { problemId: 'local', personal: personal('local only', 10) },
        shared: { problemId: 'shared', personal: personal('shared personal', 20) },
      }),
      data({
        remote: { problemId: 'remote', scene: scene('remote only', 30) },
        shared: { problemId: 'shared', scene: scene('shared scene', 40) },
      }),
    );

    expect(merged).toEqual(
      data({
        local: { problemId: 'local', personal: personal('local only', 10) },
        shared: {
          problemId: 'shared',
          personal: personal('shared personal', 20),
          scene: scene('shared scene', 40),
        },
        remote: { problemId: 'remote', scene: scene('remote only', 30) },
      }),
    );
  });

  it('keeps the stamp when the same cue or scene is saved again', () => {
    const problemId = 'prep-arrays-merge-two-sorted-arrays';
    const scenePayload = {
      version: 1,
      title: 'Rear loader',
      note: '',
      background: 'night',
      templateId: 'rear-loader',
      shapes: [
        { id: 'crane-1', kind: 'crane', x: 200, y: 160, scale: 1, rotation: 0, color: 'mint' },
      ],
    };
    writePersonalProblemMemoryCard(
      problemId,
      { title: 'Tail-first rule', body: 'Compare the two tails.' },
      100,
    );
    writePersonalProblemMemoryCard(
      problemId,
      { title: 'Tail-first rule', body: 'Compare the two tails.' },
      900,
    );
    writeSceneProblemMemoryCard(problemId, scenePayload, 200);
    writeSceneProblemMemoryCard(problemId, scenePayload, 900);

    const card = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROBLEM_MEMORY_CARDS) ?? 'null');
    expect(card.cards[problemId].personal.updatedAt).toBe(100);
    expect(card.cards[problemId].scene.updatedAt).toBe(200);

    writePersonalProblemMemoryCard(
      problemId,
      { title: 'Tail-first rule', body: 'A new line.' },
      900,
    );
    const next = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROBLEM_MEMORY_CARDS) ?? 'null');
    expect(next.cards[problemId].personal).toMatchObject({ body: 'A new line.', updatedAt: 900 });
  });

  it('persists guest writes locally without making an authenticated request', () => {
    const problemId = 'prep-arrays-merge-two-sorted-arrays';
    writePersonalProblemMemoryCard(
      problemId,
      { title: 'Tail-first rule', body: 'Compare the two tails.' },
      100,
    );
    // A scene must satisfy the server's schema to be persistable: >=1 shape, a known
    // background/templateId, and no unknown keys (the API decodes with
    // DisallowUnknownFields). `stray` and `updatedAt` are dropped here on purpose.
    writeSceneProblemMemoryCard(
      problemId,
      {
        version: 1,
        title: 'Rear loader',
        note: '',
        background: 'night',
        templateId: 'rear-loader',
        shapes: [
          { id: 'crane-1', kind: 'crane', x: 200, y: 160, scale: 1, rotation: 0, color: 'mint' },
        ],
        stray: 'dropped',
        updatedAt: 999,
      },
      200,
    );

    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROBLEM_MEMORY_CARDS) ?? 'null');
    expect(persisted.cards[problemId]).toEqual({
      problemId,
      personal: {
        title: 'Tail-first rule',
        body: 'Compare the two tails.',
        updatedAt: 100,
      },
      scene: {
        payload: {
          version: 1,
          title: 'Rear loader',
          note: '',
          background: 'night',
          templateId: 'rear-loader',
          shapes: [
            { id: 'crane-1', kind: 'crane', x: 200, y: 160, scale: 1, rotation: 0, color: 'mint' },
          ],
        },
        updatedAt: 200,
      },
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('keeps personal and scene wrapper updates independent', () => {
    const problemId = 'prep-arrays-merge-two-sorted-arrays-wrapper';
    const sceneDraft: StudioMemorySceneDraft = {
      title: 'Hungry dog',
      note: 'Take the larger tail first.',
      background: 'dots',
      templateId: 'hungry-dog',
      shapes: [
        {
          id: 'dog-1',
          kind: 'dog',
          x: 180,
          y: 180,
          scale: 1,
          rotation: 0,
          color: 'blue',
        },
      ],
    };

    writeStudioPersonalMemoryCard(
      problemId,
      { title: 'Merge from back', body: 'Protect unread values.' },
      100,
    );
    writeStudioMemoryScene(problemId, sceneDraft, 200);
    writeStudioMemoryCue(problemId, 'Compare both tails.');

    expect(readStudioPersonalMemoryCard(problemId)).toMatchObject({
      title: 'Merge from back',
      body: 'Compare both tails.',
    });
    expect(readStudioMemoryCue(problemId)).toBe('Compare both tails.');
    expect(readStudioMemoryScene(problemId)).toEqual({
      ...sceneDraft,
      version: 1,
      updatedAt: 200,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('problemMemoryCards legacy aliases', () => {
  it('keeps the newer personal card when a legacy alias and its curated twin collide', () => {
    const hydrated = hydrateProblemMemoryCards({
      version: 1,
      cards: {
        'imp-26-subsets': { personal: { title: 'Newer', body: 'newer body', updatedAt: 2000 } },
        subsets: { personal: { title: 'Older', body: 'older body', updatedAt: 1000 } },
      },
    });
    expect(Object.keys(hydrated.cards)).toEqual(['subsets']);
    expect(hydrated.cards.subsets?.personal).toMatchObject({ title: 'Newer', updatedAt: 2000 });
  });
});
