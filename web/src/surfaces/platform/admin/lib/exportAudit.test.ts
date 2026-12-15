import { beforeEach, describe, expect, it, vi } from 'vitest';
import { platformAuthRequest } from '@linearbits/shared/api/client';
import { recordConsoleExport } from './exportAudit';

vi.mock('@linearbits/shared/api/client', () => ({ platformAuthRequest: vi.fn() }));

beforeEach(() => {
  vi.mocked(platformAuthRequest).mockReset();
  vi.mocked(platformAuthRequest).mockResolvedValue({ ok: true, status: 200, data: { ok: true } });
});

const sentBody = () =>
  JSON.parse(String(vi.mocked(platformAuthRequest).mock.calls[0]![1].body)) as {
    filters: Record<string, string>;
  };

describe('recordConsoleExport', () => {
  // console_export_audit.go keeps only keys matching ^[a-z][a-z0-9_]{0,39}$.
  it('sends filter keys in the snake_case the server records', async () => {
    await recordConsoleExport('audit_log', 3, {
      q: 'refund',
      actorEmail: 'ops@',
      recordId: '42',
      capped_at: 5000,
    });
    expect(sentBody().filters).toEqual({
      q: 'refund',
      actor_email: 'ops@',
      record_id: '42',
      capped_at: '5000',
    });
  });

  it('drops unset filters and throws when the row was not written', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValue({ ok: false, status: 400, error: 'nope' });
    await expect(
      recordConsoleExport('audit_log', 1, { q: '', action: null, resource: undefined, all: false }),
    ).rejects.toThrow('nope');
    expect(sentBody().filters).toEqual({});
  });
});
