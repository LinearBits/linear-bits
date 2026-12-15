/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { ClientErrorsPanel } from './ClientErrorsPanel';
import type { ClientErrorGroup, ClientErrorReport } from './clientErrorsApi';

const mocks = vi.hoisted(() => ({
  fetchClientErrors: vi.fn(),
  fetchClientErrorDetail: vi.fn(),
  triageClientError: vi.fn(),
}));

vi.mock('./clientErrorsApi', async () => ({
  ...(await vi.importActual<typeof import('./clientErrorsApi')>('./clientErrorsApi')),
  fetchClientErrors: mocks.fetchClientErrors,
  fetchClientErrorDetail: mocks.fetchClientErrorDetail,
  triageClientError: mocks.triageClientError,
}));

const downloadCsvMock = vi.hoisted(() => vi.fn());
vi.mock('@admin/lib/csv', async () => ({
  ...(await vi.importActual<typeof import('@admin/lib/csv')>('@admin/lib/csv')),
  downloadCsv: downloadCsvMock,
}));
const recordExportMock = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@admin/lib/exportAudit', () => ({ recordConsoleExport: recordExportMock }));

function renderPanel() {
  return render(
    <ToastProvider>
      <ClientErrorsPanel />
    </ToastProvider>,
  );
}

const group: ClientErrorGroup = {
  fingerprint: 'fp-1',
  count: 4,
  affectedUsers: 2,
  firstSeen: '2026-08-10T10:00:00Z',
  lastSeen: '2026-08-10T12:00:00Z',
  name: 'TypeError',
  message: 'x is not a function',
  where: 'shell-boundary',
  app: 'learn',
  release: 'abc123',
};

const report: ClientErrorReport = {
  id: 'r-1',
  profileId: null,
  name: 'TypeError',
  message: 'x is not a function',
  stack: 'TypeError: x is not a function\n  at boot (app.js:1)',
  where: 'shell-boundary',
  url: 'https://linearpad.linearbits.com/learn',
  release: 'abc123',
  app: 'learn',
  tags: {},
  extra: {},
  userAgent: 'ua',
  occurredAt: null,
  receivedAt: '2026-08-10T12:00:00Z',
};

describe('ClientErrorsPanel', () => {
  afterEach(() => {
    cleanup();
    mocks.fetchClientErrors.mockReset();
    mocks.fetchClientErrorDetail.mockReset();
    mocks.triageClientError.mockReset();
    downloadCsvMock.mockReset();
    recordExportMock.mockReset();
    recordExportMock.mockResolvedValue(undefined);
  });

  it('renders fingerprint groups and expands one into its latest stack', async () => {
    mocks.fetchClientErrors.mockResolvedValue({ ok: true, rows: [group], total: 1 });
    mocks.fetchClientErrorDetail.mockResolvedValue({ ok: true, rows: [report] });
    renderPanel();

    await waitFor(() => expect(screen.getByText('TypeError')).toBeTruthy());
    expect(screen.getByText('×4')).toBeTruthy();
    expect(screen.getByText('x is not a function')).toBeTruthy();

    const disclosure = screen.getByText('TypeError').closest('button')!;
    expect(disclosure.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(disclosure);
    await waitFor(() => expect(screen.getByText(/at boot \(app\.js:1\)/)).toBeTruthy());
    expect(disclosure.getAttribute('aria-expanded')).toBe('true');
    expect(mocks.fetchClientErrorDetail).toHaveBeenCalledWith('fp-1', '24h');
  });

  it('shows the quiet state when the window is clean', async () => {
    mocks.fetchClientErrors.mockResolvedValue({ ok: true, rows: [], total: 0 });
    renderPanel();

    await waitFor(() => expect(screen.getByText(/No client errors in the last 24h/)).toBeTruthy());
  });

  it('refetches when the window changes', async () => {
    mocks.fetchClientErrors.mockResolvedValue({ ok: true, rows: [], total: 0 });
    renderPanel();
    await waitFor(() => expect(mocks.fetchClientErrors).toHaveBeenCalledWith('24h', 30, 0, 'open'));

    fireEvent.click(await screen.findByRole('button', { name: '7d' }));
    await waitFor(() => expect(mocks.fetchClientErrors).toHaveBeenCalledWith('7d', 30, 0, 'open'));
  });

  it('refetches an expanded fingerprint detail when the window changes', async () => {
    mocks.fetchClientErrors.mockResolvedValue({ ok: true, rows: [group], total: 1 });
    mocks.fetchClientErrorDetail.mockResolvedValue({ ok: true, rows: [report] });
    renderPanel();

    fireEvent.click(await screen.findByText('TypeError'));
    await waitFor(() => expect(mocks.fetchClientErrorDetail).toHaveBeenCalledWith('fp-1', '24h'));

    fireEvent.click(screen.getByRole('button', { name: '6h' }));
    await waitFor(() => expect(mocks.fetchClientErrorDetail).toHaveBeenCalledWith('fp-1', '6h'));
  });

  // The server and the window type both support 6h; only the button row missed
  // it, leaving a 1h → 24h jump across the most useful triage window.
  it('offers the 6h window', async () => {
    mocks.fetchClientErrors.mockResolvedValue({ ok: true, rows: [], total: 0 });
    renderPanel();
    await waitFor(() => expect(mocks.fetchClientErrors).toHaveBeenCalledWith('24h', 30, 0, 'open'));

    fireEvent.click(screen.getByRole('button', { name: '6h' }));
    await waitFor(() => expect(mocks.fetchClientErrors).toHaveBeenCalledWith('6h', 30, 0, 'open'));
    expect(screen.getByRole('button', { name: '6h' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('says the list is truncated rather than printing the total as the whole list', async () => {
    mocks.fetchClientErrors.mockResolvedValue({ ok: true, rows: [group], total: 42 });
    renderPanel();

    await waitFor(() => expect(screen.getByText('top 1 of 42')).toBeTruthy());
  });

  it('surfaces the API error instead of an empty happy state', async () => {
    mocks.fetchClientErrors
      .mockResolvedValueOnce({ ok: false, error: 'admin required' })
      .mockResolvedValueOnce({ ok: true, rows: [], total: 0 });
    renderPanel();

    await waitFor(() =>
      expect(screen.getByText(/Client errors unavailable: admin required/)).toBeTruthy(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByText(/No client errors in the last 24h/)).toBeTruthy());
  });

  it('recovers when the client error request rejects', async () => {
    mocks.fetchClientErrors
      .mockRejectedValueOnce(new Error('network offline'))
      .mockResolvedValueOnce({ ok: true, rows: [], total: 0 });
    renderPanel();

    await screen.findByText(/Client errors unavailable: network offline/);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByText(/No client errors in the last 24h/)).toBeTruthy());
  });

  it('retries a failed fingerprint detail without collapsing the row', async () => {
    mocks.fetchClientErrors.mockResolvedValue({ ok: true, rows: [group], total: 1 });
    mocks.fetchClientErrorDetail
      .mockResolvedValueOnce({ ok: false, error: 'detail unavailable' })
      .mockResolvedValueOnce({ ok: true, rows: [report] });
    renderPanel();

    fireEvent.click(await screen.findByText('TypeError'));
    await screen.findByText(/Detail unavailable: detail unavailable/);
    fireEvent.click(screen.getByRole('button', { name: 'Retry detail' }));

    await waitFor(() => expect(screen.getByText(/at boot \(app\.js:1\)/)).toBeTruthy());
  });

  // A failed reload keeps the previous rows, so the panel used to show one
  // window's fingerprints under another window's pressed button and say nothing.
  it('says the refresh failed instead of silently keeping the last window', async () => {
    mocks.fetchClientErrors.mockResolvedValueOnce({ ok: true, rows: [group], total: 1 });
    mocks.fetchClientErrors.mockResolvedValueOnce({ ok: false, error: 'network error' });
    renderPanel();
    await waitFor(() => expect(screen.getByText('TypeError')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: '7d' }));
    await waitFor(() => expect(screen.getByText(/refresh failed: network error/)).toBeTruthy());
    expect(screen.getByText('TypeError')).toBeTruthy();

    mocks.fetchClientErrors.mockResolvedValue({ ok: true, rows: [group], total: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh client errors' }));
    await waitFor(() => expect(screen.queryByText(/refresh failed/)).toBeNull());
  });

  it('drops a slow response from a window the operator has already left', async () => {
    let releaseHour = (_value: unknown) => {};
    mocks.fetchClientErrors.mockImplementation(async (w: string) => {
      if (w === '1h') return new Promise((resolve) => (releaseHour = resolve));
      if (w === '7d') {
        return {
          ok: true,
          rows: [{ ...group, fingerprint: 'fp-7d', name: 'RangeError' }],
          total: 1,
        };
      }
      return { ok: true, rows: [], total: 0 };
    });
    renderPanel();
    await waitFor(() => expect(screen.getByRole('button', { name: '1h' })).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: '1h' }));
    fireEvent.click(screen.getByRole('button', { name: '7d' }));
    await waitFor(() => expect(screen.getByText('RangeError')).toBeTruthy());

    releaseHour({ ok: true, rows: [group], total: 1 });
    await waitFor(() => expect(screen.getByText('RangeError')).toBeTruthy());
    expect(screen.queryByText('TypeError')).toBeNull();
  });

  // The server pages, the panel took the first 30 and offered no way to the
  // rest — on a bad day the loudest fingerprints are the ones off the end.
  it('pages past the first 30 fingerprints', async () => {
    mocks.fetchClientErrors.mockResolvedValueOnce({ ok: true, rows: [group], total: 2 });
    mocks.fetchClientErrors.mockResolvedValueOnce({
      ok: true,
      rows: [{ ...group, fingerprint: 'fp-2', name: 'RangeError' }],
      total: 2,
    });
    renderPanel();
    await waitFor(() => expect(screen.getByText('top 1 of 2')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Load more/ }));
    await waitFor(() => expect(screen.getByText('RangeError')).toBeTruthy());
    expect(mocks.fetchClientErrors).toHaveBeenLastCalledWith('24h', 30, 1, 'open');
    expect(screen.getByText('TypeError')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Load more/ })).toBeNull();
  });

  it('pages from the groups still in the filter after one is resolved', async () => {
    mocks.fetchClientErrors.mockResolvedValueOnce({
      ok: true,
      rows: [group, { ...group, fingerprint: 'fp-2', name: 'RangeError' }],
      total: 3,
    });
    mocks.fetchClientErrorDetail.mockResolvedValue({ ok: true, rows: [report] });
    mocks.triageClientError.mockResolvedValue({ ok: true, status: 'resolved', note: '' });
    mocks.fetchClientErrors.mockResolvedValueOnce({
      ok: true,
      rows: [{ ...group, fingerprint: 'fp-3', name: 'SyntaxError' }],
      total: 2,
    });
    renderPanel();

    fireEvent.click(await screen.findByText('TypeError'));
    fireEvent.click(await screen.findByRole('button', { name: 'Resolve' }));
    const dialog = await screen.findByRole('dialog', { name: /Resolve TypeError/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Resolve' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // One open group is left on screen, so the server's next open group is at offset 1.
    fireEvent.click(screen.getByRole('button', { name: /Load more/ }));
    await waitFor(() => expect(screen.getByText('SyntaxError')).toBeTruthy());
    expect(mocks.fetchClientErrors).toHaveBeenLastCalledWith('24h', 30, 1, 'open');
    expect(screen.queryByRole('button', { name: /Load more/ })).toBeNull();
  });

  // The count compared every row on screen with the server's total from before
  // the triage: one resolved of 45 still read "top 2 of 45", and after Load more
  // the resolved row on screen made a partial list read as all of it.
  it('counts only the groups still in the filter after a triage and Load more', async () => {
    mocks.fetchClientErrors.mockResolvedValueOnce({
      ok: true,
      rows: [group, { ...group, fingerprint: 'fp-2', name: 'RangeError' }],
      total: 4,
    });
    mocks.fetchClientErrorDetail.mockResolvedValue({ ok: true, rows: [report] });
    mocks.triageClientError.mockResolvedValue({ ok: true, status: 'resolved', note: '' });
    mocks.fetchClientErrors.mockResolvedValueOnce({
      ok: true,
      rows: [{ ...group, fingerprint: 'fp-3', name: 'SyntaxError' }],
      total: 3,
    });
    renderPanel();
    await waitFor(() => expect(screen.getByText('top 2 of 4')).toBeTruthy());

    fireEvent.click(await screen.findByText('TypeError'));
    fireEvent.click(await screen.findByRole('button', { name: 'Resolve' }));
    const dialog = await screen.findByRole('dialog', { name: /Resolve TypeError/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Resolve' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('top 1 of 3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Load more/ }));
    await waitFor(() => expect(screen.getByText('SyntaxError')).toBeTruthy());
    expect(screen.getByText('top 2 of 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Load more/ })).toBeTruthy();
  });

  it('offers no Load more after triaging the last loaded group out of the filter', async () => {
    mocks.fetchClientErrors.mockResolvedValueOnce({
      ok: true,
      rows: [group, { ...group, fingerprint: 'fp-2', name: 'RangeError' }],
      total: 2,
    });
    mocks.fetchClientErrorDetail.mockResolvedValue({ ok: true, rows: [report] });
    mocks.triageClientError.mockResolvedValue({ ok: true, status: 'resolved', note: '' });
    renderPanel();

    fireEvent.click(await screen.findByText('RangeError'));
    fireEvent.click(await screen.findByRole('button', { name: 'Resolve' }));
    const dialog = await screen.findByRole('dialog', { name: /Resolve RangeError/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Resolve' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(screen.queryByRole('button', { name: /Load more/ })).toBeNull();
    expect(mocks.fetchClientErrors).toHaveBeenCalledTimes(1);
  });

  // Groups are ordered by their newest report: a crash that fired again between
  // two pages came back on the next page as well, and was listed twice.
  it('does not list a fingerprint twice when it moves between pages', async () => {
    mocks.fetchClientErrors.mockResolvedValueOnce({ ok: true, rows: [group], total: 2 });
    mocks.fetchClientErrors.mockResolvedValueOnce({
      ok: true,
      rows: [
        { ...group, count: 5 },
        { ...group, fingerprint: 'fp-2', name: 'RangeError' },
      ],
      total: 2,
    });
    renderPanel();
    await waitFor(() => expect(screen.getByText('top 1 of 2')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Load more/ }));
    await waitFor(() => expect(screen.getByText('RangeError')).toBeTruthy());
    expect(screen.getAllByText('TypeError')).toHaveLength(1);
    expect(screen.getByText('2 groups')).toBeTruthy();
  });

  // The rows and their window used to be tracked separately, so paging after a
  // failed window switch appended the new window's fingerprints onto the old
  // window's list under a total belonging to neither.
  it('withdraws Load more while the rows belong to a window the operator has left', async () => {
    mocks.fetchClientErrors.mockImplementation(async (w: string) =>
      w === '24h' ? { ok: true, rows: [group], total: 42 } : { ok: false, error: 'network error' },
    );
    renderPanel();
    await waitFor(() => expect(screen.getByText('top 1 of 42')).toBeTruthy());
    expect(screen.getByRole('button', { name: /Load more/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '1h' }));

    await waitFor(() => expect(screen.getByText(/refresh failed: network error/)).toBeTruthy());
    expect(screen.getByText(/Showing the last successful load \(24h\)/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Load more/ })).toBeNull();
  });

  it('withdraws Load more while the rows belong to a status the operator has left', async () => {
    mocks.fetchClientErrors.mockImplementation(
      async (_w: string, _limit: number, _offset: number, status: string) =>
        status === 'open'
          ? { ok: true, rows: [group], total: 42 }
          : { ok: false, error: 'network error' },
    );
    renderPanel();
    await waitFor(() => expect(screen.getByText('top 1 of 42')).toBeTruthy());

    fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), {
      target: { value: 'resolved' },
    });

    await waitFor(() => expect(screen.getByText(/refresh failed: network error/)).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Load more/ })).toBeNull();
  });

  it('renders the stack once a failed detail load succeeds on retry', async () => {
    mocks.fetchClientErrors.mockResolvedValue({ ok: true, rows: [group], total: 1 });
    mocks.fetchClientErrorDetail.mockResolvedValueOnce({ ok: false, error: 'network error' });
    mocks.fetchClientErrorDetail.mockResolvedValue({ ok: true, rows: [report] });
    renderPanel();

    const disclosure = (await screen.findByText('TypeError')).closest('button')!;
    fireEvent.click(disclosure);
    await waitFor(() => expect(screen.getByText(/Detail unavailable: network error/)).toBeTruthy());

    fireEvent.click(disclosure);
    fireEvent.click(disclosure);
    await waitFor(() => expect(screen.getByText(/at boot \(app\.js:1\)/)).toBeTruthy());
    expect(screen.queryByText(/Detail unavailable/)).toBeNull();
  });

  it('sends the status filter to the API and defaults to open', async () => {
    mocks.fetchClientErrors.mockResolvedValue({ ok: true, rows: [], total: 0 });
    renderPanel();
    await waitFor(() => expect(mocks.fetchClientErrors).toHaveBeenCalledWith('24h', 30, 0, 'open'));

    fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), {
      target: { value: 'muted' },
    });
    await waitFor(() =>
      expect(mocks.fetchClientErrors).toHaveBeenCalledWith('24h', 30, 0, 'muted'),
    );
    expect(await screen.findByText(/No muted client errors in the last 24h/)).toBeTruthy();

    fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), {
      target: { value: 'all' },
    });
    await waitFor(() => expect(mocks.fetchClientErrors).toHaveBeenCalledWith('24h', 30, 0, 'all'));
  });

  it('resolves a fingerprint with a note and shows the status chip and note in the detail', async () => {
    mocks.fetchClientErrors.mockResolvedValue({ ok: true, rows: [group], total: 1 });
    mocks.fetchClientErrorDetail.mockResolvedValue({ ok: true, rows: [report] });
    mocks.triageClientError.mockResolvedValue({
      ok: true,
      status: 'resolved',
      note: 'Fixed in abc124',
    });
    renderPanel();

    fireEvent.click(await screen.findByText('TypeError'));
    fireEvent.click(await screen.findByRole('button', { name: 'Resolve' }));
    const dialog = await screen.findByRole('dialog', { name: /Resolve TypeError/ });
    fireEvent.change(within(dialog).getByLabelText(/Note/), {
      target: { value: 'Fixed in abc124' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Resolve' }));

    await waitFor(() =>
      expect(mocks.triageClientError).toHaveBeenCalledWith('fp-1', {
        status: 'resolved',
        note: 'Fixed in abc124',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getAllByText('resolved').length).toBeGreaterThan(0);
    expect(screen.getByText('Fixed in abc124')).toBeTruthy();
    // A resolved group offers Mute and Reopen, not Resolve again.
    expect(screen.getByRole('button', { name: 'Reopen' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Resolve' })).toBeNull();
  });

  it('keeps the triage dialog open and shows the failure when the server refuses', async () => {
    mocks.fetchClientErrors.mockResolvedValue({ ok: true, rows: [group], total: 1 });
    mocks.fetchClientErrorDetail.mockResolvedValue({ ok: true, rows: [report] });
    mocks.triageClientError.mockResolvedValue({ ok: false, error: 'config manage required' });
    renderPanel();

    fireEvent.click(await screen.findByText('TypeError'));
    fireEvent.click(await screen.findByRole('button', { name: 'Mute' }));
    const dialog = await screen.findByRole('dialog', { name: /Mute TypeError/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mute' }));

    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(dialog.textContent).toContain('config manage required');
    expect(screen.queryByText('muted')).toBeNull();
  });

  it('records the export before building the file, and makes no file when the audit fails', async () => {
    mocks.fetchClientErrors.mockResolvedValue({ ok: true, rows: [group], total: 1 });
    renderPanel();
    await screen.findByText('TypeError');

    recordExportMock.mockRejectedValueOnce(new Error('audit store down'));
    fireEvent.click(screen.getByRole('button', { name: 'Export client errors CSV' }));
    await waitFor(() => expect(recordExportMock).toHaveBeenCalledTimes(1));
    expect(downloadCsvMock).not.toHaveBeenCalled();
    expect(await screen.findByText(/audit store down/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Export client errors CSV' }));
    await waitFor(() => expect(downloadCsvMock).toHaveBeenCalledTimes(1));
    expect(recordExportMock).toHaveBeenLastCalledWith('client_errors', 1, {
      window: '24h',
      status: 'open',
    });
    expect(recordExportMock.mock.invocationCallOrder[1]!).toBeLessThan(
      downloadCsvMock.mock.invocationCallOrder[0]!,
    );
    expect(downloadCsvMock.mock.calls[0]![0]).toBe('client-errors');
  });

  it('opens a group in the details sidebar and triages it from there', async () => {
    mocks.fetchClientErrors.mockResolvedValue({ ok: true, rows: [group], total: 1 });
    mocks.fetchClientErrorDetail.mockResolvedValue({
      ok: true,
      rows: [
        { ...report, tags: { route: '/learn' } },
        { ...report, id: 'r-2' },
      ],
    });
    mocks.triageClientError.mockResolvedValue({ ok: true, status: 'muted', note: 'noise' });
    render(
      <ToastProvider>
        <AdminDetailHost resetKey="t">
          <ClientErrorsPanel />
        </AdminDetailHost>
      </ToastProvider>,
    );

    const row = (await screen.findByText('TypeError')).closest('button')!;
    // With a sidebar to open, the row no longer expands in place.
    expect(row.getAttribute('aria-expanded')).toBeNull();
    fireEvent.click(row);

    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { name: 'TypeError' })).toBeTruthy();
    expect(within(sidebar).getByText('fp-1')).toBeTruthy();
    await waitFor(() => expect(within(sidebar).getByText(/at boot \(app\.js:1\)/)).toBeTruthy());
    expect(within(sidebar).getByRole('button', { name: '2 recent reports' })).toBeTruthy();
    expect(row.getAttribute('aria-current')).toBe('true');

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Mute' }));
    const dialog = await screen.findByRole('dialog', { name: /Mute TypeError/ });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mute' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // The open sidebar follows the triage: the group is muted, with its note.
    await waitFor(() => expect(within(sidebar).getByText('noise')).toBeTruthy());
    expect(within(sidebar).getByRole('button', { name: 'Reopen' })).toBeTruthy();
    expect(within(sidebar).queryByRole('button', { name: 'Mute' })).toBeNull();
  });
});
