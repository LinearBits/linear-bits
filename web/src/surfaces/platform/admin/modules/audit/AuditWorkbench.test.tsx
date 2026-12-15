/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { downloadCsv } from '@admin/lib/csv';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { AuditWorkbench } from './AuditWorkbench';
import { AuditDiffView } from './AuditEntrySheet';
import {
  fetchAuditEntry,
  fetchAuditExport,
  fetchAuditFacets,
  fetchAuditPage,
  type AuditListRow,
} from './auditApi';

const authState = vi.hoisted(() => ({
  profile: {
    id: 'owner-1',
    email: 'admin@linearbits.com',
    is_admin: true,
    admin_role: 'owner',
  } as Record<string, unknown>,
}));
vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({ profile: authState.profile }),
}));
vi.mock('@admin/lib/exportAudit', () => ({ recordConsoleExport: vi.fn(async () => undefined) }));

vi.mock('./auditApi', async () => ({
  ...(await vi.importActual<typeof import('./auditApi')>('./auditApi')),
  fetchAuditPage: vi.fn(),
  fetchAuditEntry: vi.fn(),
  fetchAuditFacets: vi.fn(),
  fetchAuditExport: vi.fn(),
}));
vi.mock('@admin/modules/data/resourceApi', () => ({
  fetchResourceCatalog: vi.fn(async () => [{ name: 'courses' }, { name: 'profiles' }]),
}));
vi.mock('@admin/lib/csv', async () => ({
  ...(await vi.importActual<typeof import('@admin/lib/csv')>('@admin/lib/csv')),
  downloadCsv: vi.fn(),
}));

const row = (over: Partial<AuditListRow> = {}): AuditListRow => ({
  id: 11,
  actor_email: 'ops@linearbits.com',
  actor_role: 'admin',
  action: 'delete',
  resource: 'profiles',
  record_id: 'p-1',
  summary: 'Deleted a learner',
  ip: '10.0.0.1',
  request_id: 'req-1',
  created_at: '2026-10-20T09:00:00Z',
  ...over,
});

let location = '';
function LocationProbe() {
  const loc = useLocation();
  location = loc.pathname + loc.search;
  return null;
}

function renderAt(entry = '/audit') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <ToastProvider>
        <AuditWorkbench />
        <LocationProbe />
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(fetchAuditPage).mockResolvedValue({ ok: true, data: { rows: [row()], total: 1 } });
  vi.mocked(fetchAuditFacets).mockResolvedValue({
    ok: true,
    data: {
      actions: [{ value: 'delete', count: 4 }],
      resources: [{ value: 'profiles', count: 9 }],
    },
  });
  vi.mocked(fetchAuditEntry).mockResolvedValue({
    ok: true,
    data: { ...row(), user_agent: 'Mozilla/5.0', before: { role: 'user' }, after: null },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  authState.profile = {
    id: 'owner-1',
    email: 'admin@linearbits.com',
    is_admin: true,
    admin_role: 'owner',
  };
});

describe('AuditWorkbench', () => {
  it('links to the ERP Logs tab for operators who can open ERP Platform Ops', async () => {
    renderAt();
    expect(screen.getByRole('link', { name: 'ERP logs' }).getAttribute('href')).toBe(
      '/admin/erp?tab=logs',
    );
    cleanup();

    authState.profile = {
      id: 'admin-2',
      email: 'ops@linearbits.com',
      is_admin: true,
      admin_role: 'admin',
      admin_modules: { database: 'view' },
    };
    renderAt();
    expect(screen.queryByRole('link', { name: 'ERP logs' })).toBeNull();
  });

  it('shows a retry when the action and resource filters fail to load', async () => {
    vi.mocked(fetchAuditFacets).mockResolvedValue({ ok: false, error: 'Facets unavailable' });
    renderAt();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Facets unavailable');
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(fetchAuditFacets).toHaveBeenCalledTimes(2));
  });

  it('renders rows with a tone badge and a link to the owning module', async () => {
    renderAt();
    const table = await screen.findByRole('region', { name: 'Audit log entries' });
    await within(table).findByText('Deleted a learner');
    expect(within(table).getByText('delete').className).toContain('text-bad');
    expect(within(table).getByRole('link', { name: 'p-1' }).getAttribute('href')).toBe(
      '/admin/users?open=p-1',
    );
    expect(screen.getByText('1 entry')).toBeTruthy();
  });

  it('reads filters from the URL and writes new ones back', async () => {
    renderAt('/audit?action=delete&page=2');
    await waitFor(() => expect(fetchAuditPage).toHaveBeenCalled());
    const [filters, start] = vi.mocked(fetchAuditPage).mock.calls[0]!;
    expect(filters.action).toBe('delete');
    expect(start).toBe(50);

    fireEvent.change(await screen.findByLabelText('Resource'), { target: { value: 'profiles' } });
    await waitFor(() => expect(location).toBe('/audit?action=delete&resource=profiles'));

    fireEvent.change(screen.getByLabelText('Search summary, record or actor'), {
      target: { value: 'learner' },
    });
    await waitFor(() => expect(location).toContain('q=learner'));
    await waitFor(() =>
      expect(vi.mocked(fetchAuditPage).mock.calls.at(-1)![0]).toMatchObject({
        q: 'learner',
        resource: 'profiles',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(location).toBe('/audit'));
    expect(
      (screen.getByLabelText('Search summary, record or actor') as HTMLInputElement).value,
    ).toBe('');
  });

  it('opens the entry sheet from a row and keeps it in the URL', async () => {
    renderAt();
    fireEvent.click(await screen.findByText('Deleted a learner'));
    await waitFor(() => expect(location).toBe('/audit?open=11'));
    const sheet = await screen.findByRole('dialog');
    await within(sheet).findByText('Mozilla/5.0');
    expect(fetchAuditEntry).toHaveBeenCalledWith('11');
    expect(within(sheet).getByText('role').closest('tr')!.getAttribute('data-diff-status')).toBe(
      'removed',
    );
  });

  it('exports the current filter and warns when capped', async () => {
    vi.mocked(fetchAuditExport).mockResolvedValue({
      ok: true,
      data: { rows: [row()], total: 9000, capped: true },
    });
    renderAt('/audit?action=delete');
    fireEvent.click(await screen.findByRole('button', { name: /Export CSV/ }));
    await waitFor(() => expect(downloadCsv).toHaveBeenCalled());
    expect(vi.mocked(fetchAuditExport).mock.calls[0]![0].action).toBe('delete');
    expect(vi.mocked(downloadCsv).mock.calls[0]![0]).toBe('audit-log');
    expect(await screen.findByText(/Narrow the filter/)).toBeTruthy();
  });

  it('opens filtered by actor from an actor_email deep link', async () => {
    renderAt('/audit?actor_email=ops%40linearbits.com');
    await waitFor(() =>
      expect(vi.mocked(fetchAuditPage).mock.calls[0]![0].actorEmail).toBe('ops@linearbits.com'),
    );
    expect((screen.getByLabelText('Actor email') as HTMLInputElement).value).toBe(
      'ops@linearbits.com',
    );
    fireEvent.change(screen.getByLabelText('Actor email'), { target: { value: 'ops@' } });
    await waitFor(() => expect(location).toBe('/audit?actor_email=ops%40'));
  });

  // Audit opens through the owner-only Database grant, so its viewer is the
  // owner and a profile record links to its own module, not the raw table.
  it('links a profile record into the Users module', async () => {
    authState.profile = { id: 'owner', admin_role: 'owner', email: 'admin@linearbits.com' };
    renderAt();
    const table = await screen.findByRole('region', { name: 'Audit log entries' });
    await waitFor(() =>
      expect(within(table).getByRole('link', { name: 'p-1' }).getAttribute('href')).toBe(
        '/admin/users?open=p-1',
      ),
    );
  });

  it('makes no file when the export cannot be recorded', async () => {
    vi.mocked(fetchAuditExport).mockResolvedValue({
      ok: true,
      data: { rows: [row()], total: 1, capped: false },
    });
    vi.mocked(recordConsoleExport).mockRejectedValueOnce(new Error('audit down'));
    renderAt('/audit?action=delete');
    fireEvent.click(await screen.findByRole('button', { name: /Export CSV/ }));
    expect(await screen.findByText(/audit down/)).toBeTruthy();
    expect(vi.mocked(recordConsoleExport).mock.calls[0]!.slice(0, 2)).toEqual(['audit_log', 1]);
    expect(downloadCsv).not.toHaveBeenCalled();
  });

  it('never shows the previous entry while the next one loads', async () => {
    renderAt('/audit?open=11');
    const sheet = await screen.findByRole('dialog');
    await within(sheet).findByText('Mozilla/5.0');
    let resolveNext: (value: Awaited<ReturnType<typeof fetchAuditEntry>>) => void = () => {};
    vi.mocked(fetchAuditEntry).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveNext = resolve;
      }),
    );
    vi.mocked(fetchAuditPage).mockResolvedValue({
      ok: true,
      data: { rows: [row(), row({ id: 12, summary: 'Second' })], total: 2 },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    fireEvent.click(await screen.findByText('Second'));
    await waitFor(() => expect(location).toBe('/audit?open=12'));
    expect(screen.queryByText('Mozilla/5.0')).toBeNull();
    resolveNext({
      ok: true,
      data: { ...row({ id: 12 }), user_agent: 'Agent-12', before: null, after: null },
    });
    expect(await screen.findByText('Agent-12')).toBeTruthy();
  });

  it('shows a retryable error', async () => {
    vi.mocked(fetchAuditPage).mockResolvedValue({ ok: false, error: 'boom' });
    renderAt();
    expect(await screen.findByText('boom')).toBeTruthy();
    // Not the "nothing was ever audited" empty state under the error.
    expect(screen.queryByText('No audited admin actions yet.')).toBeNull();
    expect(screen.getByText('Audit entries could not be loaded.')).toBeTruthy();
  });
});

describe('AuditDiffView', () => {
  it('shows changed keys by default and all keys on demand', () => {
    render(<AuditDiffView before={{ a: 1, b: 2 }} after={{ a: 1, b: 3 }} />);
    expect(screen.getByText('1 of 2 keys changed')).toBeTruthy();
    expect(screen.queryByRole('rowheader', { name: 'a' })).toBeNull();
    fireEvent.click(screen.getByLabelText('Changed only'));
    expect(screen.getByRole('rowheader', { name: 'a' })).toBeTruthy();
  });

  it('falls back to raw blocks for non-objects', () => {
    render(<AuditDiffView before={[1]} after={[2]} />);
    expect(screen.getByText('Before')).toBeTruthy();
    expect(screen.getByText('After')).toBeTruthy();
  });
});
