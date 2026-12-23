/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { pullAdminContentCatalog } from '@linearbits/shared/api/contentApi';
import { type ApiContentCourse, type ApiContentSolution } from '@linearbits/shared/api/types';
import {
  CATALOG_BROADCAST_CHANNEL,
  CATALOG_BROADCAST_SOURCE,
} from '@linearbits/shared/catalogSync';
import {
  invalidateAdminCatalogPull,
  mapSolutions,
  pullAdminCatalogShared,
  refreshAdminCatalog,
  sourceUrlError,
  validateCheckpointBody,
} from './contentSelection';

describe('sourceUrlError', () => {
  it('accepts a fork origin and leaves ownership checks to the API', () => {
    expect(sourceUrlError('  https://learn.fork.example:8443/source  ')).toBeNull();
    expect(sourceUrlError('')).toBeNull();
    expect(sourceUrlError('/sources/problem')).not.toBeNull();
    expect(sourceUrlError('ftp://learn.fork.example/source')).not.toBeNull();
    expect(sourceUrlError('https://user@learn.fork.example/source')).not.toBeNull();
  });
});

vi.mock('@linearbits/shared/api/contentApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/contentApi')>(
    '@linearbits/shared/api/contentApi',
  )),
  pullAdminContentCatalog: vi.fn(),
}));
vi.mock('@linearbits/shared/catalogSync', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/catalogSync')>(
    '@linearbits/shared/catalogSync',
  )),
  notifyCatalogChanged: vi.fn(),
}));

describe('pullAdminCatalogShared', () => {
  let runtime: AppRuntime;

  beforeEach(() => {
    runtime = createTestRuntime();
  });

  afterEach(() => {
    invalidateAdminCatalogPull(runtime);
    runtime.dispose();
    vi.clearAllMocks();
  });

  it('shares one request between overlapping pulls and re-reads once it settles', async () => {
    let release!: (value: ApiContentCourse[] | null) => void;
    vi.mocked(pullAdminContentCatalog).mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );

    const first = pullAdminCatalogShared(runtime);
    const second = pullAdminCatalogShared(runtime);
    expect(pullAdminContentCatalog).toHaveBeenCalledTimes(1);

    const catalog: ApiContentCourse[] = [];
    release(catalog);
    expect(await first).toBe(catalog);
    expect(await second).toBe(catalog);

    void pullAdminCatalogShared(runtime);
    expect(pullAdminContentCatalog).toHaveBeenCalledTimes(2);
  });

  it('never hands a pull that began before a write to a reload after it', () => {
    vi.mocked(pullAdminContentCatalog).mockImplementation(() => new Promise(() => undefined));

    void pullAdminCatalogShared(runtime);
    refreshAdminCatalog(runtime);
    void pullAdminCatalogShared(runtime);
    expect(pullAdminContentCatalog).toHaveBeenCalledTimes(2);

    invalidateAdminCatalogPull(runtime);
    void pullAdminCatalogShared(runtime);
    expect(pullAdminContentCatalog).toHaveBeenCalledTimes(3);
  });

  it('lets read-only panels reuse a settled catalog until a write invalidates it', async () => {
    const catalog: ApiContentCourse[] = [];
    vi.mocked(pullAdminContentCatalog).mockResolvedValue(catalog);

    expect(await pullAdminCatalogShared(runtime)).toBe(catalog);
    expect(await pullAdminCatalogShared(runtime, { reuseSettled: true })).toBe(catalog);
    expect(pullAdminContentCatalog).toHaveBeenCalledTimes(1);

    refreshAdminCatalog(runtime);
    await pullAdminCatalogShared(runtime, { reuseSettled: true });
    expect(pullAdminContentCatalog).toHaveBeenCalledTimes(2);
  });

  it('drops the settled catalog when another tab announces a catalog write', async () => {
    vi.mocked(pullAdminContentCatalog).mockResolvedValue([]);
    await pullAdminCatalogShared(runtime);
    await pullAdminCatalogShared(runtime, { reuseSettled: true });
    expect(pullAdminContentCatalog).toHaveBeenCalledTimes(1);

    const otherTab = new BroadcastChannel(CATALOG_BROADCAST_CHANNEL);
    otherTab.postMessage({ type: 'unrelated' });
    otherTab.postMessage({ type: 'content-changed', source: CATALOG_BROADCAST_SOURCE });
    otherTab.close();

    await vi.waitFor(async () => {
      await pullAdminCatalogShared(runtime, { reuseSettled: true });
      expect(pullAdminContentCatalog).toHaveBeenCalledTimes(2);
    });
  });

  it('expires the settled catalog after the TTL and never keeps a failed read', async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(pullAdminContentCatalog).mockResolvedValue([]).mockResolvedValueOnce(null);
      await pullAdminCatalogShared(runtime);
      await pullAdminCatalogShared(runtime, { reuseSettled: true });
      expect(pullAdminContentCatalog).toHaveBeenCalledTimes(2);

      vi.advanceTimersByTime(60_001);
      await pullAdminCatalogShared(runtime, { reuseSettled: true });
      expect(pullAdminContentCatalog).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not keep a pull that a write invalidated mid-flight', async () => {
    let release!: (value: ApiContentCourse[] | null) => void;
    vi.mocked(pullAdminContentCatalog).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    const stale = pullAdminCatalogShared(runtime);
    invalidateAdminCatalogPull(runtime);
    release([]);
    await stale;

    vi.mocked(pullAdminContentCatalog).mockResolvedValue([]);
    await pullAdminCatalogShared(runtime, { reuseSettled: true });
    expect(pullAdminContentCatalog).toHaveBeenCalledTimes(2);
  });
});

function question(overrides: Record<string, unknown> = {}) {
  return {
    id: 'q1',
    prompt: 'Which one?',
    choices: [{ label: 'a', isCorrect: true }, { label: 'b' }],
    ...overrides,
  };
}

describe('mapSolutions', () => {
  it('defaults the file name and backfills sort order by position', () => {
    const input = [
      { language: 'go', file: '', code: 'a', isPrimary: true },
      { language: 'py', file: 'main.py', code: 'b', isPrimary: false },
    ] as ApiContentSolution[];

    expect(mapSolutions(input)).toEqual([
      { language: 'go', file: 'solution', code: 'a', isPrimary: true, sortOrder: 0 },
      { language: 'py', file: 'main.py', code: 'b', isPrimary: false, sortOrder: 1 },
    ]);
  });

  it('keeps an existing id and an explicit sort order', () => {
    const input = [
      { id: 'sol-1', language: 'go', file: 'x', code: 'a', isPrimary: true, sortOrder: 5 },
    ] as ApiContentSolution[];
    expect(mapSolutions(input)[0]).toMatchObject({ id: 'sol-1', sortOrder: 5 });
  });

  it('keeps authored method notes through the admin save mapping', () => {
    const [solution] = mapSolutions([
      {
        language: 'go',
        file: 'variants/binary-search.go',
        code: 'source',
        isPrimary: false,
        methodSummary: '  Search the sorted suffix.  ',
        methodTimeComplexity: ' O(n log n) ',
        methodSpaceComplexity: ' O(1) ',
        approachId: ' hash-set-lookup ',
        approachLabel: ' Hash set lookup ',
      },
    ]);
    expect(solution).toMatchObject({
      methodSummary: 'Search the sorted suffix.',
      methodTimeComplexity: 'O(n log n)',
      methodSpaceComplexity: 'O(1)',
      approachId: 'hash-set-lookup',
      approachLabel: 'Hash set lookup',
    });
  });

  it('treats a missing list as empty', () => {
    expect(mapSolutions(undefined)).toEqual([]);
  });
});

describe('validateCheckpointBody', () => {
  it('accepts a well-formed checkpoint', () => {
    expect(validateCheckpointBody({ questions: [question()] })).toBeNull();
  });

  it('rejects bodies that are not question-bearing objects', () => {
    expect(validateCheckpointBody(null)).toMatch(/JSON object/);
    expect(validateCheckpointBody([])).toMatch(/JSON object/);
    expect(validateCheckpointBody({ questions: [] })).toMatch(/at least one question/);
  });

  it('requires a stable id, a prompt, and two labelled choices', () => {
    expect(validateCheckpointBody({ questions: [question({ id: ' ' })] })).toMatch(/stable id/);
    expect(validateCheckpointBody({ questions: [question({ prompt: '' })] })).toMatch(/prompt/);
    expect(
      validateCheckpointBody({
        questions: [question({ choices: [{ label: 'a', isCorrect: true }] })],
      }),
    ).toMatch(/two choices/);
    expect(
      validateCheckpointBody({
        questions: [question({ choices: [{ label: '', isCorrect: true }, { label: 'b' }] })],
      }),
    ).toMatch(/needs a label/);
  });

  it('requires exactly one correct choice', () => {
    expect(
      validateCheckpointBody({
        questions: [question({ choices: [{ label: 'a' }, { label: 'b' }] })],
      }),
    ).toMatch(/exactly one correct/);
    expect(
      validateCheckpointBody({
        questions: [
          question({
            choices: [
              { label: 'a', isCorrect: true },
              { label: 'b', correct: true },
            ],
          }),
        ],
      }),
    ).toMatch(/exactly one correct/);
  });
});
