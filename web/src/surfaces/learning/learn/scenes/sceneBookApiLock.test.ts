import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const pullSceneTopic = vi.hoisted(() => vi.fn());

vi.mock('@/platform', () => ({ pullSceneTopic }));
vi.mock('@/platform/api/contentBodyCache', () => ({
  registerContentAudienceCacheClearer: () => undefined,
}));

const runtime = createTestRuntime();
const { clearSceneTopicCache, fetchSceneTopicEntries } = await import('./sceneBookApi');

/** One withheld plate as the service actually serves it: identity only. */
const LOCKED_PLATE = { id: 'scene-2', title: 'The collapsing rail', locked: true };

const READABLE_PLATE = {
  id: 'scene-1',
  title: 'The open rail',
  trigger: 'two ends closing',
  story: 'The rail narrows from both ends until the pair meets.',
  art: { kind: 'image', src: 'https://cdn.example/rail.png' },
  motifIds: ['pointer'],
};

const NOTES = {
  id: 'two-sum',
  family: 'arrays',
  title: 'Two Sum',
  invariant: 'the window never widens',
  steps: ['sort', 'walk inward'],
  mnemonic: 'two ends, one meeting',
  pitfall: 'forgetting duplicates',
  edgeCases: ['empty input'],
  timeComplexity: 'O(n)',
  spaceComplexity: 'O(1)',
};

function serve(entry: Record<string, unknown>) {
  pullSceneTopic.mockResolvedValue({
    ok: true,
    status: 200,
    data: {
      entries: [
        {
          problem: NOTES,
          eyebrow: 'Arrays',
          method: 'two pointers',
          accent: 'amber',
          requiredMotifIds: ['pointer'],
          ...entry,
        },
      ],
    },
  });
}

beforeEach(() => {
  clearSceneTopicCache(runtime);
  pullSceneTopic.mockReset();
});

afterEach(() => {
  clearSceneTopicCache(runtime);
});

describe('scene book api, locked plates', () => {
  it('carries the lock through so renderers can branch on it', async () => {
    serve({ samples: [READABLE_PLATE, LOCKED_PLATE] });
    const [entry] = await fetchSceneTopicEntries('arrays', runtime);
    expect(entry!.samples.map((sample) => sample.locked)).toEqual([undefined, true]);
  });

  it('keeps the withheld plate in the list, with its title', async () => {
    // Dropping it would leave the reader counting "1 of 1" and deny that the
    // rest of the book exists, which is the one thing the tier prevents.
    serve({ samples: [READABLE_PLATE, LOCKED_PLATE] });
    const [entry] = await fetchSceneTopicEntries('arrays', runtime);
    expect(entry!.samples).toHaveLength(2);
    expect(entry!.samples[1]!.title).toBe('The collapsing rail');
  });

  it('keeps a valid platform default identifier from the server', async () => {
    serve({ samples: [READABLE_PLATE, LOCKED_PLATE], platformDefaultSceneId: 'scene-1' });
    const [entry] = await fetchSceneTopicEntries('arrays', runtime);
    expect(entry!.platformDefaultSceneId).toBe('scene-1');
  });

  it('gives a withheld plate empty prose, never a partial payload', async () => {
    serve({ samples: [READABLE_PLATE, LOCKED_PLATE] });
    const [entry] = await fetchSceneTopicEntries('arrays', runtime);
    const locked = entry!.samples[1]!;
    expect(locked.story).toBe('');
    expect(locked.trigger).toBe('');
    expect(locked.motifIds).toEqual([]);
    // A placeholder, not withheld artwork the browser could still fetch.
    expect(locked.art).toEqual({
      kind: 'drawn',
      spec: { archetype: 'rail', caption: '', values: [] },
    });
  });

  it('ignores prose smuggled alongside the lock flag', async () => {
    // Defence in depth: a service that regressed and sent both must not have
    // the client render the payload it marked withheld.
    serve({ samples: [{ ...READABLE_PLATE, id: 'scene-2', locked: true }] });
    const [entry] = await fetchSceneTopicEntries('arrays', runtime);
    expect(entry!.samples[0]!.story).toBe('');
    expect(entry!.samples[0]!.art.kind).toBe('drawn');
  });

  it('reads a withheld note block as locked', async () => {
    serve({
      problem: { id: 'two-sum', family: 'arrays', title: 'Two Sum', locked: true },
      samples: [LOCKED_PLATE],
    });
    const [entry] = await fetchSceneTopicEntries('arrays', runtime);
    expect(entry!.problem.locked).toBe(true);
    expect(entry!.problem.title).toBe('Two Sum');
    expect(entry!.problem.steps).toEqual([]);
    expect(entry!.problem.mnemonic).toBe('');
  });

  it('leaves an unlocked spread unmarked', async () => {
    serve({ samples: [READABLE_PLATE] });
    const [entry] = await fetchSceneTopicEntries('arrays', runtime);
    expect(entry!.problem.locked).toBeUndefined();
    expect(entry!.samples[0]!.locked).toBeUndefined();
    expect(entry!.samples[0]!.story).toBe(READABLE_PLATE.story);
  });

  it('still drops a plate with no id, locked or not', async () => {
    // An id-less plate is unpickable and collides on its React key.
    serve({ samples: [READABLE_PLATE, { title: 'Nameless', locked: true }] });
    const [entry] = await fetchSceneTopicEntries('arrays', runtime);
    expect(entry!.samples).toHaveLength(1);
  });
});

it('keeps only four recently opened scene topics', async () => {
  serve({ samples: [READABLE_PLATE] });
  const topics = ['arrays', 'dp', 'graphs', 'strings', 'hash-maps'] as const;
  for (const topic of topics.slice(0, 4)) await fetchSceneTopicEntries(topic, runtime);
  expect(pullSceneTopic).toHaveBeenCalledTimes(4);

  await fetchSceneTopicEntries('arrays', runtime);
  expect(pullSceneTopic).toHaveBeenCalledTimes(4);
  await fetchSceneTopicEntries('hash-maps', runtime);
  await fetchSceneTopicEntries('dp', runtime);
  expect(pullSceneTopic).toHaveBeenCalledTimes(6);
  await fetchSceneTopicEntries('arrays', runtime);
  expect(pullSceneTopic).toHaveBeenCalledTimes(6);
});

describe('scene book api, drawn art specs', () => {
  const drawnPlate = (spec: unknown) => ({ ...READABLE_PLATE, art: { kind: 'drawn', spec } });

  it('replaces an archetype this bundle cannot draw with the placeholder', async () => {
    serve({ samples: [drawnPlate({ archetype: 'hologram', caption: 'x', values: [1] })] });
    const [entry] = await fetchSceneTopicEntries('arrays', runtime);
    expect(entry!.samples[0]!.art).toEqual({
      kind: 'drawn',
      spec: { archetype: 'rail', caption: '', values: [] },
    });
  });

  it('keeps a known archetype but drops values and lists the renderers would trip on', async () => {
    serve({
      samples: [
        drawnPlate({
          archetype: 'window',
          caption: 'slide',
          values: [1, 'two', 3, null],
          cursors: 'left',
          labels: ['a', 'b'],
          motion: 'slide',
        }),
      ],
    });
    const [entry] = await fetchSceneTopicEntries('arrays', runtime);
    expect(entry!.samples[0]!.art).toEqual({
      kind: 'drawn',
      spec: {
        archetype: 'window',
        caption: 'slide',
        values: [1, 3],
        labels: ['a', 'b'],
        motion: 'slide',
      },
    });
  });
});
