import { beforeEach, describe, expect, it, vi } from 'vitest';

const platformFetchResult = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({ platformFetchResult }));

import {
  deleteLearningAiHistory,
  hintLooksLikeSolution,
  learningAiWirePayload,
  listLearningAiHistory,
  requestLearningAi,
  type LearnerAiMode,
  type LearningAiRequest,
  type LearningAiResponse,
} from './learningAi';

const context = {
  title: 'Two Sum',
  learningObjectives: ['Choose a lookup invariant.'],
  skillIds: ['hash-map'],
};

const newLearnerModes: readonly LearnerAiMode[] = [
  'concept_explanation',
  'worked_example',
  'invariant_check',
  'edge_case_probe',
  'complexity_coach',
  'approach_compare',
  'debug_strategy',
  'recall_drill',
  'teach_back',
  'study_plan',
];

function request(overrides: Partial<LearningAiRequest> = {}): LearningAiRequest {
  return {
    requestId: 'request-1',
    optIn: true,
    mode: 'socratic_hint',
    itemId: 'two-sum',
    hintLevel: 1,
    ...overrides,
  };
}

function response(overrides: Partial<LearningAiResponse> = {}): LearningAiResponse {
  return {
    contractVersion: 1,
    requestId: 'request-1',
    mode: 'socratic_hint',
    text: 'What must your lookup contain before you inspect the next value?',
    citations: [{ id: 'lesson-1', title: 'Two Sum lesson', url: 'https://learn.test/two-sum' }],
    fallback: false,
    policyVersion: 'learning-ai-v1',
    canPublish: false,
    canCertifyMastery: false,
    canGradeHighStakes: false,
    quotaRemaining: 9,
    audit: {
      policyVersion: 'learning-ai-v1',
      provider: 'test-provider',
      requestedAt: '2026-07-23T12:00:00.000Z',
    },
    ...overrides,
  };
}

describe('learning AI client', () => {
  beforeEach(() => {
    platformFetchResult.mockReset();
  });

  it('does not call the cloud without explicit opt-in', async () => {
    const result = await requestLearningAi(request({ optIn: false }), context);

    expect(platformFetchResult).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      fallback: true,
      fallbackReason: 'not_opted_in',
      mode: 'socratic_hint',
    });
    expect(result.text).toContain('Hint 1');
  });

  it('does not start a request when the caller has already canceled it', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      requestLearningAi(request(), context, { signal: controller.signal }),
    ).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(platformFetchResult).not.toHaveBeenCalled();
  });

  it('cancels pending transport without returning fallback guidance', async () => {
    let transmittedSignal: AbortSignal | undefined;
    platformFetchResult.mockImplementationOnce(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          transmittedSignal = init.signal as AbortSignal;
          transmittedSignal.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          );
        }),
    );
    const controller = new AbortController();

    const pending = requestLearningAi(request(), context, { signal: controller.signal });
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(transmittedSignal?.aborted).toBe(true);
  });

  it('detaches the caller signal after a completed response', async () => {
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: response() });
    const controller = new AbortController();

    await requestLearningAi(request(), context, { signal: controller.signal });
    const [, init] = platformFetchResult.mock.calls[0] as [string, RequestInit];
    controller.abort();

    expect(init.signal?.aborted).toBe(false);
  });

  it('serializes only allow-listed privacy-safe fields', async () => {
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: response() });
    const input = {
      ...request({
        prompt: '  canonical summary\u0000 only  ',
        hintLevel: 99,
        forceRefresh: true,
      }),
      sourceCode: 'private source',
      reflection: 'private reflection',
      ownerId: 'private owner',
      notes: 'private notes',
    } as LearningAiRequest & Record<string, unknown>;

    await requestLearningAi(input, context);

    const [, init] = platformFetchResult.mock.calls[0] as [string, RequestInit];
    const payload = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(payload).toEqual({
      requestId: 'request-1',
      optIn: true,
      mode: 'socratic_hint',
      itemId: 'two-sum',
      prompt: 'canonical summary  only',
      hintLevel: 3,
      forceRefresh: true,
    });
    expect(JSON.stringify(payload)).not.toContain('private');
  });

  it('returns validated citations, quota, and audit metadata', async () => {
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: response() });

    const result = await requestLearningAi(request(), context);

    expect(result).toMatchObject({
      fallback: false,
      quotaRemaining: 9,
      citations: [{ id: 'lesson-1', title: 'Two Sum lesson' }],
      audit: { provider: 'test-provider', policyVersion: 'learning-ai-v1' },
    });
  });

  it('accepts a saved replay without inventing a new provider call', async () => {
    platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: response({ historyId: 'saved-1', cacheSource: 'account' }),
    });

    await expect(requestLearningAi(request(), context)).resolves.toMatchObject({
      historyId: 'saved-1',
      cacheSource: 'account',
      fallback: false,
    });
  });

  it('loads only valid current-item saved answers and deletes by exact ID', async () => {
    platformFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        entries: [
          {
            id: 'saved-1',
            itemId: 'two-sum',
            mode: 'concept_explanation',
            text: 'Use the stated invariant.',
            citations: [],
            policyVersion: 'learning-ai-v1',
            provider: 'test-provider',
            createdAt: '2026-10-29T00:00:00Z',
          },
          {
            id: 'other-account-item',
            itemId: 'other-item',
            mode: 'concept_explanation',
            text: 'Unrelated text.',
            citations: [],
            policyVersion: 'learning-ai-v1',
            provider: 'test-provider',
            createdAt: '2026-10-29T00:00:00Z',
          },
        ],
      },
    });
    platformFetchResult.mockResolvedValueOnce({ ok: true, status: 204, data: null });

    const saved = await listLearningAiHistory('two-sum');
    expect(saved).toHaveLength(1);
    expect(platformFetchResult.mock.calls[0]?.[0]).toBe(
      '/api/learning/ai/history?itemId=two-sum&limit=20',
    );

    await deleteLearningAiHistory(saved[0]?.id);
    expect(platformFetchResult.mock.calls[1]?.[0]).toBe('/api/learning/ai/history/saved-1');
    expect(platformFetchResult.mock.calls[1]?.[1]).toMatchObject({ method: 'DELETE' });
  });

  it('accepts a cloud response that omits quotaRemaining', async () => {
    const { quotaRemaining: _quota, ...withoutQuota } = response();
    platformFetchResult.mockResolvedValue({ ok: true, status: 200, data: withoutQuota });

    await expect(requestLearningAi(request(), context)).resolves.toMatchObject({
      fallback: false,
      quotaRemaining: null,
    });
  });

  it('falls back deterministically on network, invalid-contract, and solution-leakage responses', async () => {
    platformFetchResult.mockRejectedValueOnce(new Error('offline'));
    await expect(requestLearningAi(request(), context)).resolves.toMatchObject({
      fallback: true,
      fallbackReason: 'unavailable',
    });

    platformFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: response({ canCertifyMastery: true as false }),
    });
    await expect(requestLearningAi(request(), context)).resolves.toMatchObject({
      fallback: true,
      fallbackReason: 'unavailable',
    });

    platformFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: response({ text: 'Complete solution:\n```go\nfunc solve() {}\n```' }),
    });
    await expect(requestLearningAi(request(), context)).resolves.toMatchObject({
      fallback: true,
      fallbackReason: 'not_grounded',
    });
  });

  it('maps HTTP 429 and HTTP 402 usage_limit_reached to quota_exceeded fallback', async () => {
    platformFetchResult.mockResolvedValueOnce({
      ok: false,
      status: 429,
      error: 'quota_exceeded',
    });
    await expect(requestLearningAi(request(), context)).resolves.toMatchObject({
      fallback: true,
      fallbackReason: 'quota_exceeded',
    });

    platformFetchResult.mockResolvedValueOnce({
      ok: false,
      status: 402,
      error: 'usage_limit_reached',
    });
    await expect(requestLearningAi(request(), context)).resolves.toMatchObject({
      fallback: true,
      fallbackReason: 'quota_exceeded',
    });
  });

  it('keeps a server-withheld solution and its audit metadata', async () => {
    platformFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: response({
        mode: 'concept_explanation',
        text: 'The full solution was withheld. Trace a small example instead.',
        fallback: true,
        fallbackReason: 'solution_leakage',
        quotaRemaining: 6,
      }),
    });

    await expect(
      requestLearningAi(request({ mode: 'concept_explanation' }), context),
    ).resolves.toMatchObject({
      fallback: true,
      fallbackReason: 'solution_leakage',
      quotaRemaining: 6,
      audit: { provider: 'test-provider' },
    });
  });

  it.each(newLearnerModes)('offers safe local guidance for %s without opt-in', async (mode) => {
    const result = await requestLearningAi(request({ mode, optIn: false }), context);

    expect(platformFetchResult).not.toHaveBeenCalled();
    expect(result).toMatchObject({ mode, fallback: true, fallbackReason: 'not_opted_in' });
    expect(result.text).toContain('Two Sum');
  });

  it.each(newLearnerModes)('accepts a validated cloud response for %s', async (mode) => {
    platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: response({ mode }),
    });

    const result = await requestLearningAi(request({ mode }), context);

    expect(result).toMatchObject({ mode, fallback: false, quotaRemaining: 9 });
  });
});

describe('learning AI safety helpers', () => {
  it('recognizes code and full-answer language in hint text', () => {
    expect(hintLooksLikeSolution('Try naming the invariant first.')).toBe(false);
    expect(hintLooksLikeSolution('```ts\nfunction solve() {}\n```')).toBe(true);
    expect(hintLooksLikeSolution('Here is the final answer.')).toBe(true);
  });

  it('drops hint level for non-hint modes', () => {
    expect(learningAiWirePayload(request({ mode: 'quiz_me', hintLevel: 2 }))).not.toHaveProperty(
      'hintLevel',
    );
  });

  it('forwards bounded language and persona in wire payload', () => {
    const payload = learningAiWirePayload(
      request({
        language: 'Go',
        persona: 'Senior Backend Engineer',
      }),
    );
    expect(payload.language).toBe('Go');
    expect(payload.persona).toBe('Senior Backend Engineer');
  });

  it('normalizes confirmedTool fields and enables useTools automatically', () => {
    const payload = learningAiWirePayload(
      request({
        confirmedTool: {
          source: '  linearbits  ',
          name: '  create_study_plan  ',
          arguments: { title: 'Graphs' },
        },
      }),
    );
    expect(payload.useTools).toBe(true);
    expect(payload.confirmedTool).toEqual({
      source: 'linearbits',
      name: 'create_study_plan',
      arguments: { title: 'Graphs' },
    });

    const empty = learningAiWirePayload(
      request({
        confirmedTool: { source: '  ', name: 'create_study_plan' },
      }),
    );
    expect(empty.confirmedTool).toBeUndefined();
  });
});
