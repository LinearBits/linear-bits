/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import {
  matchesPastDue,
  PastDueQueuePanel,
  PayingTrend,
  RefundsLedgerPanel,
  SubscriptionEventsPanel,
  UnifiedRevenueLedgerPanel,
} from './RevenueLedgerPanels';
import {
  fetchPastDueQueue,
  fetchPayingSeries,
  fetchRefundLedger,
  fetchSubscriptionEvents,
  fetchUnifiedRevenueLedger,
  type PastDueRow,
  type RefundLedgerRow,
  type SubscriptionEventRow,
} from './revenueLedgersApi';

const toastSpy = vi.hoisted(() => vi.fn());
vi.mock('@admin/shell/ToastProvider', () => ({ useToast: () => ({ toast: toastSpy }) }));
const downloadCsvMock = vi.hoisted(() => vi.fn());
vi.mock('@admin/lib/csv', () => ({ downloadCsv: downloadCsvMock }));
const recordExportMock = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@admin/lib/exportAudit', () => ({ recordConsoleExport: recordExportMock }));
vi.mock('./revenueLedgersApi', async () => ({
  ...(await vi.importActual<typeof import('./revenueLedgersApi')>('./revenueLedgersApi')),
  fetchRefundLedger: vi.fn(),
  fetchSubscriptionEvents: vi.fn(),
  fetchUnifiedRevenueLedger: vi.fn(),
  fetchPastDueQueue: vi.fn(),
  fetchPayingSeries: vi.fn(),
}));

const refund: RefundLedgerRow = {
  id: 'r1',
  profile_id: 'u1',
  email: 'ada@example.com',
  display_name: 'Ada',
  amount_cents: 1200,
  currency: 'usd',
  reason: 'requested_by_customer',
  note: 'double charge',
  status: 'succeeded',
  actor_email: 'ops@linearbits.com',
  stripe_refund_id: 're_1',
  stripe_charge_id: 'ch_1',
  created_at: '2026-10-20T10:00:00Z',
};

function LocationProbe() {
  return <output data-testid="location">{useLocation().search}</output>;
}

function renderAt(node: React.ReactNode, path = '/billing') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      {node}
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe('RefundsLedgerPanel', () => {
  beforeEach(() => {
    vi.mocked(fetchRefundLedger).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        rows: [refund],
        total: 1,
        totals: [{ currency: 'usd', count: 1, amount_cents: 1200 }],
      },
    });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('lists refunds with the filtered total and opens the customer on click', async () => {
    const onOpen = vi.fn();
    renderAt(<RefundsLedgerPanel onOpenCustomer={onOpen} />);
    const table = await screen.findByRole('table', { name: 'Refund ledger' });
    expect(screen.getByText('1 refund · $12.00')).toBeTruthy();
    const row = within(table).getByRole('row', { name: /ada@example\.com/ });
    expect(row.textContent).toContain('$12.00');
    fireEvent.click(within(row).getByRole('button', { name: 'Open billing for ada@example.com' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith('u1');
    fireEvent.click(row);
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it('opens a refund in the details sidebar with its Stripe references', async () => {
    const onOpen = vi.fn();
    renderAt(
      <AdminDetailHost resetKey="t">
        <RefundsLedgerPanel onOpenCustomer={onOpen} canOpenAccounts />
      </AdminDetailHost>,
    );
    const table = await screen.findByRole('table', { name: 'Refund ledger' });
    fireEvent.click(
      within(table).getByRole('button', { name: 'Open billing for ada@example.com' }),
    );

    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { name: 'ada@example.com' })).toBeTruthy();
    expect(sidebar.textContent).toContain('re_1');
    expect(sidebar.textContent).toContain('ch_1');
    expect(sidebar.textContent).toContain('double charge');
    expect(
      within(sidebar)
        .getByRole('link', { name: /Open in Accounts/ })
        .getAttribute('href'),
    ).toBe('/admin/users?open=u1');
    // One click opened the customer once, and the sidebar beside it.
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('keeps the search and since filters in the URL and refetches with them', async () => {
    renderAt(<RefundsLedgerPanel />, '/billing?open=u9');
    await screen.findByRole('table', { name: 'Refund ledger' });
    fireEvent.change(screen.getByLabelText('Search refunds'), { target: { value: ' ada ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    fireEvent.change(screen.getByLabelText('Since'), { target: { value: '2026-10-01' } });
    await waitFor(() =>
      expect(fetchRefundLedger).toHaveBeenLastCalledWith({
        q: 'ada',
        since: '2026-10-01',
        start: 0,
        end: 50,
      }),
    );
    const search = screen.getByTestId('location').textContent ?? '';
    expect(search).toContain('open=u9');
    expect(search).toContain('refunds_q=ada');
    expect(search).toContain('refunds_since=2026-10-01');
  });

  it('distinguishes pending queries from active filters and can clear just the search', async () => {
    renderAt(<RefundsLedgerPanel />, '/billing?open=u9&refunds_q=ada&refunds_since=2026-10-01');
    await screen.findByRole('table', { name: 'Refund ledger' });
    fireEvent.change(screen.getByLabelText('Search refunds'), { target: { value: 'zoe' } });
    expect(screen.getByText(/Current search.*ada/)).toBeTruthy();
    const clear = screen.getByRole('button', { name: 'Clear search refunds' });
    clear.focus();
    fireEvent.click(clear);
    expect(document.activeElement).toBe(screen.getByLabelText('Search refunds'));
    const query = screen.getByTestId('location').textContent;
    expect(query).toContain('open=u9');
    expect(query).toContain('refunds_since=2026-10-01');
    expect(query).not.toContain('refunds_q');
    expect((screen.getByLabelText('Search refunds') as HTMLInputElement).value).toBe('');
  });

  it('exports every page of the current filter as CSV', async () => {
    renderAt(<RefundsLedgerPanel />, '/billing?refunds_q=ada');
    await screen.findByRole('table', { name: 'Refund ledger' });
    fireEvent.click(screen.getByRole('button', { name: 'Export refunds CSV' }));
    await waitFor(() => expect(downloadCsvMock).toHaveBeenCalledTimes(1));
    expect(fetchRefundLedger).toHaveBeenLastCalledWith({ q: 'ada', start: 0, end: 200 });
    const [name, columns, rows] = downloadCsvMock.mock.calls[0]!;
    expect(name).toBe('refunds');
    expect(columns.map((c: { header: string }) => c.header)).toEqual(
      expect.arrayContaining(['email', 'amount_cents', 'currency', 'actor_email']),
    );
    expect(rows).toEqual([refund]);
    expect(recordExportMock).toHaveBeenCalledWith('revenue_refunds', 1, { q: 'ada', since: '' });
    expect(toastSpy).toHaveBeenCalledWith('Exported 1 refunds', 'good');
  });

  it('disables export when no refunds exist', async () => {
    vi.mocked(fetchRefundLedger).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [], total: 0, totals: [] },
    });
    renderAt(<RefundsLedgerPanel />);
    await screen.findByText('0 refunds');
    expect(
      screen.getByRole('button', { name: 'Export refunds CSV' }).hasAttribute('disabled'),
    ).toBe(true);
    expect(recordExportMock).not.toHaveBeenCalled();
  });

  it('builds no refunds file when the export cannot be audited', async () => {
    recordExportMock.mockRejectedValueOnce(new Error('audit failed'));
    renderAt(<RefundsLedgerPanel />);
    await screen.findByRole('table', { name: 'Refund ledger' });
    fireEvent.click(screen.getByRole('button', { name: 'Export refunds CSV' }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith('audit failed', 'bad'));
    expect(downloadCsvMock).not.toHaveBeenCalled();
  });

  it('shows a retry when the ledger cannot be read', async () => {
    vi.mocked(fetchRefundLedger).mockResolvedValueOnce({
      ok: false,
      status: 500,
      error: 'refund ledger failed',
    });
    renderAt(<RefundsLedgerPanel />);
    const alert = (await screen.findByText('refund ledger failed')).closest('[role="alert"]');
    fireEvent.click(within(alert as HTMLElement).getByRole('button', { name: /Retry/ }));
    expect(await screen.findByRole('table', { name: 'Refund ledger' })).toBeTruthy();
  });
});

describe('SubscriptionEventsPanel', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('filters by event type and renders the transition', async () => {
    vi.mocked(fetchSubscriptionEvents).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        rows: [
          {
            id: 7,
            profile_id: 'u1',
            email: 'ada@example.com',
            display_name: '',
            status: 'past_due',
            previous_status: 'active',
            plan_id: 'pro',
            previous_plan: 'pro',
            stripe_subscription_id: 'sub_1',
            cancel_reason: '',
            cancel_note: '',
            save_offer: '',
            created_at: '2026-10-20T10:00:00Z',
          },
        ],
        total: 1,
        types: ['active', 'paused', 'past_due'],
      },
    });
    renderAt(<SubscriptionEventsPanel />);
    const table = await screen.findByRole('table', { name: 'Subscription events' });
    expect(within(table).getByRole('row', { name: /ada@example\.com/ }).textContent).toContain(
      'active→past_due',
    );
    const select = screen.getByLabelText('Event type');
    // The server's own statuses join the known list.
    expect(within(select).getByRole('option', { name: 'paused' })).toBeTruthy();
    fireEvent.change(select, { target: { value: 'past_due' } });
    await waitFor(() =>
      expect(fetchSubscriptionEvents).toHaveBeenLastCalledWith({
        type: 'past_due',
        q: '',
        start: 0,
        end: 50,
      }),
    );
    expect(screen.getByTestId('location').textContent).toContain('events_type=past_due');
  });
});

describe('PastDueQueuePanel', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('lists past-due accounts with days overdue and opens one on click', async () => {
    vi.mocked(fetchPastDueQueue).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        rows: [
          {
            profile_id: 'u3',
            email: 'late@example.com',
            display_name: '',
            plan_id: 'pro',
            billing_interval: 'month',
            current_period_end: '2026-10-10T00:00:00Z',
            past_due_since: null,
            days_overdue: 11,
            has_stripe_customer: true,
          },
        ],
        total: 1,
      },
    });
    const onOpen = vi.fn();
    renderAt(<PastDueQueuePanel onOpenCustomer={onOpen} />);
    const table = await screen.findByRole('table', { name: 'Past-due subscribers' });
    const row = within(table).getByRole('row', { name: /late@example\.com/ });
    expect(row.textContent).toContain('11d');
    expect(row.textContent).toContain('not logged');
    fireEvent.click(row);
    expect(onOpen).toHaveBeenCalledWith('u3');
  });

  it('says so when nothing is failing', async () => {
    vi.mocked(fetchPastDueQueue).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [], total: 0 },
    });
    renderAt(<PastDueQueuePanel />);
    expect(await screen.findByText('No renewals are failing.')).toBeTruthy();
  });
});

describe('PayingTrend', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('plots the series with the current count and its change', async () => {
    vi.mocked(fetchPayingSeries).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        points: [
          { day: '2026-10-19', paying: 8 },
          { day: '2026-10-20', paying: 9 },
          { day: '2026-10-21', paying: 10 },
        ],
        current: 10,
        days: 90,
      },
    });
    render(<PayingTrend />);
    expect(await screen.findByRole('img', { name: /Paying accounts per day/ })).toBeTruthy();
    expect(screen.getByText('+2')).toBeTruthy();
    expect(fetchPayingSeries).toHaveBeenCalledWith(90);
  });

  it('names a failed trend instead of drawing an empty chart', async () => {
    vi.mocked(fetchPayingSeries).mockResolvedValue({ ok: false, status: 403, error: 'forbidden' });
    render(<PayingTrend />);
    expect(await screen.findByText(/Paying-account trend unavailable: forbidden/)).toBeTruthy();
  });
});

const event: SubscriptionEventRow = {
  id: 7,
  profile_id: 'u1',
  email: 'ada@example.com',
  display_name: '',
  status: 'past_due',
  previous_status: 'active',
  plan_id: 'pro',
  previous_plan: 'pro',
  stripe_subscription_id: 'sub_1',
  cancel_reason: '',
  cancel_note: '',
  save_offer: '',
  created_at: '2026-10-20T10:00:00Z',
};

const pastDue: PastDueRow = {
  profile_id: 'u3',
  email: 'late@example.com',
  display_name: 'Late Payer',
  plan_id: 'pro',
  billing_interval: 'month',
  current_period_end: '2026-10-10T00:00:00Z',
  past_due_since: null,
  days_overdue: 11,
  has_stripe_customer: true,
};

describe('SubscriptionEventsPanel export', () => {
  beforeEach(() => {
    vi.mocked(fetchSubscriptionEvents).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [event], total: 1, types: ['past_due'] },
    });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('walks the current filter, records the export first, then writes the file', async () => {
    renderAt(<SubscriptionEventsPanel />, '/billing?events_type=past_due&events_q=ada');
    await screen.findByRole('table', { name: 'Subscription events' });
    fireEvent.click(screen.getByRole('button', { name: 'Export events CSV' }));
    await waitFor(() => expect(downloadCsvMock).toHaveBeenCalledTimes(1));
    expect(fetchSubscriptionEvents).toHaveBeenCalledWith({
      type: 'past_due',
      q: 'ada',
      start: 0,
      end: 200,
    });
    expect(recordExportMock).toHaveBeenCalledWith('revenue_events', 1, {
      type: 'past_due',
      q: 'ada',
    });
    expect(recordExportMock.mock.invocationCallOrder[0]!).toBeLessThan(
      downloadCsvMock.mock.invocationCallOrder[0]!,
    );
    expect(downloadCsvMock.mock.calls[0]![0]).toBe('subscription-events');
    expect(downloadCsvMock.mock.calls[0]![2]).toEqual([event]);
  });

  it('disables export when no events match', async () => {
    vi.mocked(fetchSubscriptionEvents).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [], total: 0, types: [] },
    });
    renderAt(<SubscriptionEventsPanel />);
    await screen.findByText('0 events');
    expect(screen.getByRole('button', { name: 'Export events CSV' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(recordExportMock).not.toHaveBeenCalled();
  });

  it('builds no events file when the export cannot be audited', async () => {
    recordExportMock.mockRejectedValueOnce(new Error('audit down'));
    renderAt(<SubscriptionEventsPanel />);
    await screen.findByRole('table', { name: 'Subscription events' });
    fireEvent.click(screen.getByRole('button', { name: 'Export events CSV' }));
    await waitFor(() => expect(recordExportMock).toHaveBeenCalledTimes(1));
    expect(downloadCsvMock).not.toHaveBeenCalled();
    expect(toastSpy).toHaveBeenCalledWith('audit down', 'bad');
  });
});

describe('PastDueQueuePanel search and export', () => {
  beforeEach(() => {
    vi.mocked(fetchPastDueQueue).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        rows: [
          pastDue,
          { ...pastDue, profile_id: 'u4', email: 'ok@example.com', display_name: 'On Time' },
        ],
        total: 2,
      },
    });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('matches email, name, id and plan case-insensitively', () => {
    expect(matchesPastDue(pastDue, '')).toBe(true);
    expect(matchesPastDue(pastDue, 'LATE@')).toBe(true);
    expect(matchesPastDue(pastDue, 'payer')).toBe(true);
    expect(matchesPastDue(pastDue, 'u3')).toBe(true);
    expect(matchesPastDue(pastDue, 'pro')).toBe(true);
    expect(matchesPastDue(pastDue, 'nobody')).toBe(false);
  });

  it('narrows the loaded page in the browser because the route has no search', async () => {
    renderAt(<PastDueQueuePanel />);
    const table = await screen.findByRole('table', { name: 'Past-due subscribers' });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    fireEvent.change(screen.getByLabelText('Search past due'), { target: { value: 'late' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() =>
      expect(within(table).queryByRole('row', { name: /ok@example\.com/ })).toBeNull(),
    );
    expect(within(table).getByRole('row', { name: /late@example\.com/ })).toBeTruthy();
    expect(screen.getByTestId('location').textContent).toContain('pastdue_q=late');
    expect(screen.getByText(/narrows the loaded page in the browser/)).toBeTruthy();
    // No `q` ever reaches the API.
    for (const call of vi.mocked(fetchPastDueQueue).mock.calls) {
      expect(call[0]).not.toHaveProperty('q');
    }
  });

  it('exports the walked queue, filtered by the search, after the audit row', async () => {
    renderAt(<PastDueQueuePanel />, '/billing?pastdue_q=late');
    await screen.findByRole('table', { name: 'Past-due subscribers' });
    fireEvent.click(screen.getByRole('button', { name: 'Export past-due CSV' }));
    await waitFor(() => expect(downloadCsvMock).toHaveBeenCalledTimes(1));
    expect(fetchPastDueQueue).toHaveBeenCalledWith({ start: 0, end: 200 });
    expect(recordExportMock).toHaveBeenCalledWith('revenue_past_due', 1, { q: 'late' });
    expect(recordExportMock.mock.invocationCallOrder[0]!).toBeLessThan(
      downloadCsvMock.mock.invocationCallOrder[0]!,
    );
    expect(downloadCsvMock.mock.calls[0]![2]).toEqual([pastDue]);
  });

  it('disables export when the past-due queue is empty', async () => {
    vi.mocked(fetchPastDueQueue).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [], total: 0 },
    });
    renderAt(<PastDueQueuePanel />);
    await screen.findByText('0 past due');
    expect(
      screen.getByRole('button', { name: 'Export past-due CSV' }).hasAttribute('disabled'),
    ).toBe(true);
    expect(recordExportMock).not.toHaveBeenCalled();
  });

  it('does not audit or download when a client-side search has no matches', async () => {
    renderAt(<PastDueQueuePanel />, '/billing?pastdue_q=nobody');
    await screen.findByRole('table', { name: 'Past-due subscribers' });
    fireEvent.click(screen.getByRole('button', { name: 'Export past-due CSV' }));
    await waitFor(() =>
      expect(toastSpy).toHaveBeenCalledWith(
        'No past-due subscribers match the current filters.',
        'info',
      ),
    );
    expect(recordExportMock).not.toHaveBeenCalled();
    expect(downloadCsvMock).not.toHaveBeenCalled();
  });

  it('builds no past-due file when the export cannot be audited', async () => {
    recordExportMock.mockRejectedValueOnce(new Error('audit down'));
    renderAt(<PastDueQueuePanel />);
    await screen.findByRole('table', { name: 'Past-due subscribers' });
    fireEvent.click(screen.getByRole('button', { name: 'Export past-due CSV' }));
    await waitFor(() => expect(recordExportMock).toHaveBeenCalledTimes(1));
    expect(downloadCsvMock).not.toHaveBeenCalled();
  });
});

describe('UnifiedRevenueLedgerPanel', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });
  it('distinguishes no records from filtered misses and resets both filters', async () => {
    vi.mocked(fetchUnifiedRevenueLedger).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [], total: 0, totals: [] },
    });
    renderAt(<UnifiedRevenueLedgerPanel />);
    await screen.findByText('No unified revenue entries recorded yet.');
    fireEvent.change(screen.getByLabelText('Revenue source'), { target: { value: 'erp_saas' } });
    fireEvent.change(screen.getByLabelText('Filter unified ledger'), {
      target: { value: 'invoice' },
    });
    expect(await screen.findByText('No revenue entries match these filters.')).toBeTruthy();
    expect(fetchUnifiedRevenueLedger).toHaveBeenLastCalledWith({
      source: 'erp_saas',
      q: 'invoice',
      start: 0,
      end: 50,
    });
    const clear = screen.getByRole('button', { name: 'Clear filters' });
    clear.focus();
    fireEvent.click(clear);
    expect(document.activeElement).toBe(screen.getByLabelText('Filter unified ledger'));
    await screen.findByText('No unified revenue entries recorded yet.');
    expect(fetchUnifiedRevenueLedger).toHaveBeenLastCalledWith({
      source: 'all',
      q: '',
      start: 0,
      end: 50,
    });
  });
});
