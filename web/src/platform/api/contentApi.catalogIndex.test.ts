import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { ApiContentCourse } from '@/lib/content/apiTypes';
import { catalogFromApi } from '@/content/catalogFromApiCore';

const platformFetchResult = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({
  getPlatformFetchAudienceKey: () => 'test',
  platformAuthRequest: vi.fn(),
  platformFetch: vi.fn(),
  platformFetchResult,
}));

vi.mock('./catalogFreshness', () => ({ takeFreshCatalogAfterCheckout: () => false }));

import { pullContentCatalog } from './contentApi';

type WireItem = Record<string, unknown>;
type WireTopic = { items: WireItem[] } & Record<string, unknown>;
type WireCourse = { topics: WireTopic[] } & Record<string, unknown>;

/**
 * The index projection, restated from backend/internal/domains/learning/content/catalog_index.go
 * (catalogIndexItemOf): placement ids and publish bookkeeping go, a problemId
 * goes when a pluginId names the problem, and a default contentVersion goes
 * when no lesson body rides along.
 */
function indexView(courses: WireCourse[]): ApiContentCourse[] {
  return courses.map((course) => ({
    ...course,
    topics: course.topics.map((topic) => ({
      ...topic,
      items: topic.items.map((item) => {
        const {
          courseId: _courseId,
          topicId: _topicId,
          published: _published,
          publishedAt: _publishedAt,
          sortOrder: _sortOrder,
          archived: _archived,
          ...kept
        } = item;
        if (kept.pluginId) delete kept.problemId;
        if (
          kept.lessonBody == null &&
          ['', '1', '1.0', '1.0.0'].includes(String(kept.contentVersion ?? ''))
        ) {
          delete kept.contentVersion;
        }
        return kept;
      }),
    })),
  })) as unknown as ApiContentCourse[];
}

const FULL: WireCourse[] = [
  {
    id: 'arrays',
    title: 'Arrays',
    group: 'core',
    family: 'dsa',
    sortOrder: 0,
    problemCount: 2,
    unlock: { locked: false },
    topics: [
      {
        id: 'searching',
        title: 'Searching',
        sortOrder: 0,
        unlock: { locked: false },
        items: [
          {
            unlock: { locked: false },
            id: 'arrays-two-pointer-sorted',
            courseId: 'arrays',
            topicId: 'searching',
            kind: 'reading',
            title: 'Two pointers on sorted data',
            summary: 'One pass from both ends.',
            estimatedMinutes: 6,
            curriculumRole: 'core',
            requiredForCompletion: true,
            skillIds: ['arrays', 'two-pointers'],
            learningObjectives: ['explain two pointers.'],
            contentVersion: '1',
            published: true,
            publishedAt: '2026-07-23T21:16:37.678466Z',
            sortOrder: 0,
          },
          {
            locked: true,
            unlock: {
              access: 'read',
              locked: true,
              min_plan: 'pro',
              preview: true,
              required_entitlement: 'premium_content',
              requires_auth: true,
            },
            accessTier: 'pro',
            id: 'heap-sort',
            courseId: 'arrays',
            topicId: 'searching',
            kind: 'problem',
            problemId: 'heap-sort',
            title: 'Heap sort',
            summary: 'Sort with a heap.',
            difficulty: 'Medium',
            curriculumRole: 'practice',
            requiredForCompletion: true,
            skillIds: ['heaps'],
            learningObjectives: ['solve heap sort.'],
            contentVersion: '1.2.0',
            published: true,
            publishedAt: '2026-07-23T21:16:37.678466Z',
            sortOrder: 1,
            pluginId: 'heap-sort',
          },
          {
            unlock: { locked: false },
            id: 'arrays-checkpoint',
            courseId: 'arrays',
            topicId: 'searching',
            kind: 'quiz',
            title: 'Checkpoint',
            curriculumRole: 'assessment',
            requiredForCompletion: true,
            skillIds: [],
            learningObjectives: [],
            contentVersion: '1.0.0',
            passPct: 80,
            published: true,
            sortOrder: 2,
          },
        ],
      },
    ],
  },
];

describe('learner catalog index view', () => {
  beforeEach(() => {
    platformFetchResult.mockReset().mockResolvedValue({ ok: true, status: 200, data: [] });
  });

  it('asks the API for the index projection', async () => {
    await pullContentCatalog();
    expect(platformFetchResult).toHaveBeenCalledWith('/api/content/catalog?view=index', {});
  });

  it('keeps the revalidating pull on the same view', async () => {
    await pullContentCatalog(undefined, { fresh: true });
    expect(platformFetchResult).toHaveBeenCalledWith('/api/content/catalog?view=index', {
      cache: 'no-cache',
    });
  });

  it('coalesces a concurrent standard pull onto an active fresh flight', async () => {
    const runtime = createTestRuntime();
    let release!: (value: { ok: true; status: number; data: ApiContentCourse[] }) => void;
    platformFetchResult.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );

    const freshCall = pullContentCatalog(undefined, { fresh: true, runtime });
    const concurrentCall = pullContentCatalog(undefined, { runtime });
    expect(platformFetchResult).toHaveBeenCalledTimes(1);

    release({ ok: true, status: 200, data: [] });
    const [r1, r2] = await Promise.all([freshCall, concurrentCall]);
    expect(r1).toEqual(r2);
  });

  it('builds the same catalog items from the index as from the full body', () => {
    const full = catalogFromApi(FULL as unknown as ApiContentCourse[]);
    const index = catalogFromApi(indexView(FULL));
    expect(full?.items).toHaveLength(3);
    expect(index?.items).toEqual(full?.items);
    expect(index?.courses).toEqual(full?.courses);
    // Non-vacuity: the projection really removed fields.
    expect(JSON.stringify(indexView(FULL)).length).toBeLessThan(JSON.stringify(FULL).length);
  });
});
