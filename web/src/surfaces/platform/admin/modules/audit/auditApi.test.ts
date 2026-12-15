import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformFetchStatus } from '@linearbits/shared/api/client';
import {
  EMPTY_AUDIT_FILTERS,
  auditListQuery,
  fetchAuditEntry,
  fetchAuditExport,
  fetchAuditFacets,
  fetchAuditPage,
  type AuditListRow,
} from './auditApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformFetchStatus: vi.fn(),
}));

const row = (id: number): AuditListRow => ({
  id,
  actor_email: 'ops@linearbits.com',
  actor_role: 'admin',
  action: 'update',
  resource: 'profiles',
  record_id: String(id),
  summary: null,
  ip: null,
  created_at: '2026-10-20T09:00:00Z',
});

beforeEach(() => {
  vi.mocked(platformFetchStatus).mockReset();
});

describe('auditListQuery', () => {
  it('sends only set filters under their server names, plus the window', () => {
    const qs = auditListQuery(
      {
        ...EMPTY_AUDIT_FILTERS,
        q: ' refund ',
        actorEmail: 'ops@',
        recordId: '42',
        since: '2026-10-01',
        until: '2026-10-02',
      },
      50,
      50,
    );
    expect(Object.fromEntries(new URLSearchParams(qs))).toEqual({
      q: 'refund',
      actor_email: 'ops@',
      record_id: '42',
      since: new Date(2026, 9, 1).toISOString(),
      until: new Date(2026, 9, 3).toISOString(),
      _start: '50',
      _end: '100',
    });
  });

  // The server reads a bare date as a UTC day; the picker means the operator's
  // own day, the one every row's local timestamp is shown in.
  it('sends picked days as the local instants they start and end at', () => {
    const qs = new URLSearchParams(
      auditListQuery({ ...EMPTY_AUDIT_FILTERS, since: '2026-10-31', until: '2026-10-31' }, 0, 50),
    );
    const since = new Date(qs.get('since')!);
    const until = new Date(qs.get('until')!);
    expect([since.getFullYear(), since.getMonth(), since.getDate(), since.getHours()]).toEqual([
      2026, 9, 31, 0,
    ]);
    expect([until.getFullYear(), until.getMonth(), until.getDate(), until.getHours()]).toEqual([
      2026, 10, 1, 0,
    ]);
  });

  it('passes a value that is not a plain day through unchanged', () => {
    const qs = new URLSearchParams(
      auditListQuery({ ...EMPTY_AUDIT_FILTERS, since: '2026-10-01T00:00:00Z' }, 0, 50),
    );
    expect(qs.get('since')).toBe('2026-10-01T00:00:00Z');
  });

  it('passes an impossible day through for the server to reject', () => {
    const qs = new URLSearchParams(
      auditListQuery({ ...EMPTY_AUDIT_FILTERS, since: '2026-02-31' }, 0, 50),
    );
    expect(qs.get('since')).toBe('2026-02-31');
  });

  it('is just the window for an empty filter', () => {
    expect(auditListQuery(EMPTY_AUDIT_FILTERS, 0, 50)).toBe('_start=0&_end=50');
  });
});

describe('audit fetchers', () => {
  it('normalises a null rows slice to []', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: null, total: 0 },
    });
    const res = await fetchAuditPage(EMPTY_AUDIT_FILTERS, 0, 50);
    expect(res).toEqual({ ok: true, data: { rows: [], total: 0 } });
  });

  it('rejects a malformed page', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({ ok: true, status: 200, data: { rows: [] } });
    expect((await fetchAuditPage(EMPTY_AUDIT_FILTERS, 0, 50)).ok).toBe(false);
  });

  it('reads one entry by id and names a 404', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({ ok: false, status: 404, error: 'x' });
    expect(await fetchAuditEntry(7)).toEqual({ ok: false, error: 'Audit entry not found.' });
    expect(vi.mocked(platformFetchStatus).mock.calls[0]![0]).toBe('/api/admin/audit/7');
  });

  it('normalises null facet lists', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: { actions: null, resources: [{ value: 'profiles', count: 3 }] },
    });
    expect(await fetchAuditFacets()).toEqual({
      ok: true,
      data: { actions: [], resources: [{ value: 'profiles', count: 3 }], sources: [] },
    });
  });

  it('walks export pages of 200 and reports the cap', async () => {
    vi.mocked(platformFetchStatus).mockImplementation(async (path: string) => {
      const qs = new URLSearchParams(path.split('?')[1]);
      const start = Number(qs.get('_start'));
      const end = Number(qs.get('_end'));
      return {
        ok: true,
        status: 200,
        data: { rows: Array.from({ length: end - start }, (_, i) => row(start + i)), total: 900 },
      };
    });
    const res = await fetchAuditExport({ ...EMPTY_AUDIT_FILTERS, action: 'delete' }, 500);
    expect(res.ok && res.data.rows.length).toBe(500);
    expect(res.ok && res.data.capped).toBe(true);
    const windows = vi
      .mocked(platformFetchStatus)
      .mock.calls.map(([path]) => new URLSearchParams(path.split('?')[1]))
      .map((qs) => `${qs.get('action')}:${qs.get('_start')}-${qs.get('_end')}`);
    expect(windows).toEqual(['delete:0-200', 'delete:200-400', 'delete:400-500']);
  });

  it('stops at the total and is not capped', async () => {
    vi.mocked(platformFetchStatus).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [row(1), row(2)], total: 2 },
    });
    const res = await fetchAuditExport(EMPTY_AUDIT_FILTERS);
    expect(res.ok && res.data).toMatchObject({ total: 2, capped: false });
    expect(vi.mocked(platformFetchStatus)).toHaveBeenCalledTimes(1);
  });
});
