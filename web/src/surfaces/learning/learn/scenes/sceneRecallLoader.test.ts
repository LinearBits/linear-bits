import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const loadTopic = vi.fn();

vi.mock('./sceneBookIndex', () => ({
  resolveSceneBookProblemId: (id: string | null | undefined) => id ?? null,
  SCENE_BOOK_TOPIC_BY_PROBLEM: { problem: 'trees' },
}));

vi.mock('./sceneBookVolumeLoaders', () => ({
  clearSceneBookCaches: vi.fn(),
  loadSceneBookTopicEntries: (topicId: string) => loadTopic(topicId),
}));

import { clearSceneRecallCache, loadSceneBookEntry } from './sceneRecallLoader';
const runtime = createTestRuntime();

function entry(title: string) {
  return {
    problem: { id: 'problem', family: '', title, invariant: '', steps: [] },
    eyebrow: '',
    method: '',
    accent: 'amber' as const,
    requiredMotifIds: [],
    samples: [
      {
        id: 'scene',
        title: 'Scene',
        trigger: '',
        story: '',
        motifIds: [],
        art: { kind: 'image' as const, src: 'https://assets.example/scene.webp' },
      },
    ] as const,
  };
}

describe('sceneRecallLoader cache convergence', () => {
  beforeEach(() => {
    clearSceneRecallCache(runtime);
    loadTopic.mockReset();
  });

  afterEach(() => vi.restoreAllMocks());

  it('refreshes a memoized problem after the operator convergence window', async () => {
    let now = 1_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    loadTopic
      .mockResolvedValueOnce([entry('Before edit')])
      .mockResolvedValueOnce([entry('After edit')]);

    await expect(loadSceneBookEntry('problem', runtime)).resolves.toMatchObject({
      problem: { title: 'Before edit' },
    });
    await expect(loadSceneBookEntry('problem', runtime)).resolves.toMatchObject({
      problem: { title: 'Before edit' },
    });
    now += 10 * 60 * 1_000 + 1;
    await expect(loadSceneBookEntry('problem', runtime)).resolves.toMatchObject({
      problem: { title: 'After edit' },
    });

    expect(loadTopic).toHaveBeenCalledTimes(2);
  });
});
