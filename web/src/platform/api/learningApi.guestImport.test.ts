import { beforeEach, describe, expect, it, vi } from 'vitest';

const platformSyncRequest = vi.hoisted(() => vi.fn());
vi.mock('./platformClient', () => ({ platformSyncRequest }));

import { GUEST_IMPORT_TIMEOUT_MS, guestImportLearnerState } from './learningApi';

describe('guest import deadline', () => {
  beforeEach(() => {
    platformSyncRequest.mockReset();
    platformSyncRequest.mockResolvedValue({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
    });
  });

  it('waits past the 60 s the API gives the import, with its idempotency key', async () => {
    // guestImportRouteTimeout in backend/internal/transport/http/server.go.
    expect(GUEST_IMPORT_TIMEOUT_MS).toBeGreaterThan(60_000);
    await guestImportLearnerState({ bookmarks: ['two-sum'] }, 'attempt-1');
    expect(platformSyncRequest).toHaveBeenCalledWith('/api/learning/guest-import', {
      method: 'POST',
      body: JSON.stringify({ bookmarks: ['two-sum'] }),
      timeoutMs: GUEST_IMPORT_TIMEOUT_MS,
      headers: { 'Idempotency-Key': 'attempt-1' },
    });
  });
});
