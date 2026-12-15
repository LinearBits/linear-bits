import { describe, expect, it, vi } from 'vitest';
import { platformFetchStatus } from '@linearbits/shared/api/client';
import { auditRowTouchesFlag, fetchFlagHistory, fetchFlagHistoryEntry } from './flagsHistoryApi';
import type { AuditRow } from '@admin/modules/dashboard/metricsApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformFetchStatus: vi.fn(),
}));

const row = (recordId: string): AuditRow => ({
  id: 1,
  actor_email: null,
  actor_role: null,
  action: 'config_change',
  resource: 'feature_flags',
  record_id: recordId,
  summary: null,
  ip: null,
  created_at: '2026-08-21T09:00:00Z',
});

describe('flag history', () => {
  it('asks the audit log for flag rows only, on an offset page', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [], total: 3 },
    });
    await fetchFlagHistory(25, 25);
    expect(vi.mocked(platformFetchStatus).mock.calls[0]![0]).toBe(
      '/api/admin/audit?resource=feature_flags&_start=25&_end=50',
    );
  });

  it('reports a malformed history page instead of hiding its rows', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: null, total: 3 } as never,
    });
    const result = await fetchFlagHistory();
    expect(result).toEqual({ ok: false, error: 'Feature flag history response is invalid.' });
  });

  it('matches a batch member exactly, never as a substring', () => {
    expect(auditRowTouchesFlag(row('dojo,memory_rooms,scenes'), 'memory_rooms')).toBe(true);
    expect(auditRowTouchesFlag(row('memory_rooms_beta'), 'memory_rooms')).toBe(false);
    expect(auditRowTouchesFlag(row(''), 'scenes')).toBe(false);
  });

  it("reads one entry's before snapshot from the audit detail route", async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        id: 9,
        resource: 'feature_flags',
        before: [
          { key: 'scenes', enabled: true, overridden: false, version: 3 },
          { key: 'dojo', enabled: false, overridden: true },
          { key: 7 },
        ],
      },
    });
    expect(await fetchFlagHistoryEntry(9)).toEqual({
      ok: true,
      data: {
        id: 9,
        before: [
          { key: 'scenes', enabled: true, overridden: false },
          { key: 'dojo', enabled: false, overridden: true },
        ],
      },
    });
    expect(platformFetchStatus).toHaveBeenCalledWith('/api/admin/audit/9');
  });

  it('refuses an entry that is not a flag change', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 9, resource: 'site_config', before: [] },
    });
    expect((await fetchFlagHistoryEntry(9)).ok).toBe(false);
  });
});
