import { describe, expect, it, vi } from 'vitest';
import {
  createSubmissionsApi,
  MAX_SUBMISSION_CODE_CHARS,
  type SubmissionsTransport,
} from './submissions';

/** Keeps the mock types on `post`/`get` so a test can read the recorded calls. */
type MockTransport = SubmissionsTransport & {
  post: ReturnType<typeof vi.fn<SubmissionsTransport['post']>>;
};

function transport(overrides: Partial<SubmissionsTransport> = {}): MockTransport {
  return {
    get: vi.fn(async () => null),
    post: vi.fn(async () => true),
    ...overrides,
  } as MockTransport;
}

/** The `submission` object a recorded post carried. */
function postedSubmission(io: MockTransport, call = 0): Record<string, unknown> {
  const body = io.post.mock.calls[call]?.[1] as { submission?: Record<string, unknown> };
  return body?.submission ?? {};
}

const NEW_SUBMISSION = {
  itemId: 'two-sum',
  language: 'go',
  verdict: 'accepted',
  passed: 3,
  total: 3,
  runtimeMs: 412,
  code: 'func twoSum() {}',
  contentVersion: 'v1',
};

describe('submissions contract', () => {
  it('posts a submission in the shape the Go handler decodes', async () => {
    const io = transport();
    const api = createSubmissionsApi(io);

    // learning/submissions_api.go: POST /api/learning/submissions, body wrapped
    // in `submission`, problem named `problemId`, counts named cases*. A flat
    // body on the old path is a 404 the caller never sees.
    await expect(api.record(NEW_SUBMISSION)).resolves.toBe(true);
    expect(io.post).toHaveBeenCalledWith('/api/learning/submissions', {
      submission: {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        problemId: 'two-sum',
        language: 'go',
        verdict: 'accepted',
        casesPassed: 3,
        casesTotal: 3,
        runtimeMs: 412,
        code: 'func twoSum() {}',
        contentVersion: 'v1',
      },
    });
  });

  it('mints one id per write, so a replay dedupes and two runs do not', async () => {
    const io = transport();
    const api = createSubmissionsApi(io);
    await api.record(NEW_SUBMISSION);
    await api.record(NEW_SUBMISSION);
    expect(postedSubmission(io, 0).id).toBeTruthy();
    // Two genuine runs are two attempts. Collapsing them would under-count the
    // acceptance rate the server derives from these rows.
    expect(postedSubmission(io, 0).id).not.toBe(postedSubmission(io, 1).id);
  });

  it('uses the run history id when the caller supplies one', async () => {
    const io = transport();
    await createSubmissionsApi(io).record({
      ...NEW_SUBMISSION,
      id: '62749d63-48cb-4de0-9b6c-e710a326d092',
    });
    expect(postedSubmission(io).id).toBe('62749d63-48cb-4de0-9b6c-e710a326d092');
  });

  it('still posts where crypto.randomUUID is unavailable, letting the server mint', async () => {
    const original = globalThis.crypto;
    Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true });
    try {
      const io = transport();
      await expect(createSubmissionsApi(io).record(NEW_SUBMISSION)).resolves.toBe(true);
      expect(postedSubmission(io).id).toBeUndefined();
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: original, configurable: true });
    }
  });

  it('uses getRandomValues for a shared history id when randomUUID is unavailable', async () => {
    const original = globalThis.crypto;
    Object.defineProperty(globalThis, 'crypto', {
      value: {
        getRandomValues: (bytes: Uint8Array) => {
          bytes.forEach((_, index) => {
            bytes[index] = index;
          });
          return bytes;
        },
      },
      configurable: true,
    });
    try {
      const io = transport();
      await createSubmissionsApi(io).record(NEW_SUBMISSION);
      expect(postedSubmission(io).id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: original, configurable: true });
    }
  });

  it('spells the verdict the way the column does, in both directions', async () => {
    // problem_submissions.verdict is a snake_case check constraint and the
    // server rewrites anything else to 'error', so a hyphenated verdict would
    // store every wrong answer as a generic failure.
    const io = transport();
    await createSubmissionsApi(io).record({ ...NEW_SUBMISSION, verdict: 'time-limit-exceeded' });
    expect(io.post).toHaveBeenCalledWith(
      '/api/learning/submissions',
      expect.objectContaining({ submission: expect.objectContaining({ verdict: 'timeout' }) }),
    );

    const api = createSubmissionsApi(
      transport({
        get: vi.fn(async () => ({
          submissions: [
            {
              id: 'sub-1',
              problemId: 'two-sum',
              verdict: 'wrong_answer',
              casesPassed: 2,
              casesTotal: 3,
            },
          ],
        })),
      }),
    );
    // Read back into the runner's own vocabulary, which is what the history
    // popover looks a label up by.
    await expect(api.list('two-sum')).resolves.toMatchObject([
      { verdict: 'wrong-answer', passed: 2, total: 3 },
    ]);
  });

  it('asks for one problem history by the name the server queries on', async () => {
    const io = transport({ get: vi.fn(async () => ({ submissions: [] })) });
    await createSubmissionsApi(io).list('two-sum', 20);
    expect(io.get).toHaveBeenCalledWith(
      '/api/learning/submissions?problemId=two-sum&limit=20',
      undefined,
    );
  });

  it('never posts an empty attempt', async () => {
    const io = transport();
    const api = createSubmissionsApi(io);

    await expect(api.record({ ...NEW_SUBMISSION, code: '   ' })).resolves.toBe(false);
    expect(io.post).not.toHaveBeenCalled();
  });

  it('refuses to put an unbounded buffer on the wire', async () => {
    const io = transport();
    const api = createSubmissionsApi(io);

    // Truncating instead would store source that no longer compiles, so an
    // oversized attempt stays on the device rather than being half-recorded.
    await expect(
      api.record({ ...NEW_SUBMISSION, code: 'x'.repeat(MAX_SUBMISSION_CODE_CHARS + 1) }),
    ).resolves.toBe(false);
    expect(io.post).not.toHaveBeenCalled();
  });

  it('distinguishes an unreachable server from an empty history', async () => {
    const unreachable = createSubmissionsApi(transport({ get: vi.fn(async () => null) }));
    const empty = createSubmissionsApi(
      transport({ get: vi.fn(async () => ({ submissions: [] })) }),
    );

    // null is the signal the UI falls back to the device-local tier on; [] is a
    // real answer from a real server and must not trigger the fallback.
    await expect(unreachable.list('two-sum')).resolves.toBeNull();
    await expect(empty.list('two-sum')).resolves.toEqual([]);
  });

  it('reads a list whose field names drifted from the agreed contract', async () => {
    const api = createSubmissionsApi(
      transport({
        get: vi.fn(async () => ({
          items: [
            {
              id: 'sub-1',
              problem_id: 'two-sum',
              lang: 'go',
              status: 'wrong-answer',
              case_passed: 2,
              case_total: 3,
              runtime_ms: 900,
              created_at: '2026-08-05T00:00:00Z',
            },
            // Unidentifiable rows are dropped, not rendered as blanks.
            { problem_id: 'two-sum' },
          ],
        })),
      }),
    );

    await expect(api.list('two-sum')).resolves.toEqual([
      {
        id: 'sub-1',
        itemId: 'two-sum',
        language: 'go',
        verdict: 'wrong-answer',
        passed: 2,
        total: 3,
        runtimeMs: 900,
        createdAt: '2026-08-05T00:00:00Z',
      },
    ]);
  });

  it('unwraps a detail body whether or not the server nests it', async () => {
    const nested = createSubmissionsApi(
      transport({
        get: vi.fn(async () => ({
          submission: { id: 'sub-1', code: 'func twoSum() {}', verdict: 'accepted' },
        })),
      }),
    );
    const flat = createSubmissionsApi(
      transport({ get: vi.fn(async () => ({ id: 'sub-1', source: 'func twoSum() {}' })) }),
    );

    await expect(nested.detail('sub-1')).resolves.toMatchObject({ code: 'func twoSum() {}' });
    await expect(flat.detail('sub-1')).resolves.toMatchObject({ code: 'func twoSum() {}' });
  });

  it('encodes the id into the detail path', async () => {
    const io = transport({ get: vi.fn(async () => ({ id: 'a/b' })) });
    await createSubmissionsApi(io).detail('a/b');
    expect(io.get).toHaveBeenCalledWith('/api/learning/submissions/a%2Fb', undefined);
  });
});
