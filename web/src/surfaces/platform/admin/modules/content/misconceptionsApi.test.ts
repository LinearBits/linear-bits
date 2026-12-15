import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ platformFetchStatus: vi.fn() }));

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformFetchStatus: mocks.platformFetchStatus,
}));

import { fetchMisconceptions } from './misconceptionsApi';

afterEach(() => {
  vi.clearAllMocks();
});

describe('fetchMisconceptions', () => {
  it('requests the selected item and passes through the API contract', async () => {
    const data = {
      contractVersion: 1,
      itemId: 'problem a',
      policyVersion: 'misconception-frequency-v2',
      clusters: [],
    };
    mocks.platformFetchStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data,
    });

    await expect(fetchMisconceptions(' problem a ')).resolves.toEqual({
      ok: true,
      status: 200,
      data,
    });
    expect(mocks.platformFetchStatus).toHaveBeenCalledWith(
      '/api/learning/misconceptions?itemId=problem%20a',
    );
  });

  it('refuses a blank item id without a request', async () => {
    await expect(fetchMisconceptions('  ')).resolves.toEqual({
      ok: false,
      status: 400,
      error: 'itemId is required',
    });
    expect(mocks.platformFetchStatus).not.toHaveBeenCalled();
  });

  it('surfaces a failed request as an error result', async () => {
    mocks.platformFetchStatus.mockResolvedValue({ ok: false, status: 403, error: 'forbidden' });

    await expect(fetchMisconceptions('problem-a')).resolves.toEqual({
      ok: false,
      status: 403,
      error: 'forbidden',
    });
  });
});
