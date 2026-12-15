/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { collectEventTypesForExport, EventTypesPanel } from './EventTypesPanel';
import { listAdminEventTypes, updateAdminEventType, type AdminEventType } from './schedulingApi';

const toast = vi.fn();
vi.mock('@admin/shell/ToastProvider', () => ({ useToast: () => ({ toast }) }));
const permission = vi.hoisted(() => ({ canManage: true }));
vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminModulePermission: () => permission.canManage,
  useAdminPermission: () => permission.canManage,
  useAdminRole: () => 'admin',
  useIsPlatformOwner: () => false,
}));
vi.mock('./schedulingApi', async () => {
  const actual = await vi.importActual<typeof import('./schedulingApi')>('./schedulingApi');
  return {
    ...actual,
    listAdminEventTypes: vi.fn(),
    createAdminEventType: vi.fn(),
    updateAdminEventType: vi.fn(),
  };
});
const downloadCsvMock = vi.hoisted(() => vi.fn());
vi.mock('@admin/lib/csv', async () => ({
  ...(await vi.importActual<typeof import('@admin/lib/csv')>('@admin/lib/csv')),
  downloadCsv: downloadCsvMock,
}));
const recordExportMock = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@admin/lib/exportAudit', () => ({ recordConsoleExport: recordExportMock }));

const eventType: AdminEventType = {
  id: 'event-1',
  ownerProfileId: 'owner-1',
  ownerName: 'Grace Hopper',
  ownerEmail: 'grace@example.com',
  linkEnabled: true,
  status: 'active',
  title: 'System design interview',
  description: '',
  durationMinutes: 30,
  bufferBeforeMin: 0,
  bufferAfterMin: 0,
  minNoticeMin: 240,
  maxAdvanceDays: 60,
  timezone: 'UTC',
  location: '',
  color: '',
  kind: 'interview',
  createdAt: '2026-08-01T00:00:00Z',
  updatedAt: '2026-08-02T00:00:00Z',
};

describe('EventTypesPanel export', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    recordExportMock.mockResolvedValue(undefined);
    vi.mocked(listAdminEventTypes).mockResolvedValue({ rows: [eventType], total: 1 });
  });
  afterEach(() => cleanup());

  it('walks the filtered list in 100-row pages and records the export before the file', async () => {
    render(<EventTypesPanel onDirtyChange={() => undefined} />);
    await screen.findByRole('button', { name: /System design interview/ });
    // Two "Status" fields: the filter select (first) and the form's status select.
    fireEvent.change(screen.getAllByLabelText('Status')[0]!, { target: { value: 'archived' } });
    await waitFor(() =>
      expect(listAdminEventTypes).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'archived' }),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(downloadCsvMock).toHaveBeenCalledTimes(1));
    expect(listAdminEventTypes).toHaveBeenLastCalledWith({
      status: 'archived',
      start: 0,
      end: 100,
    });
    expect(recordExportMock).toHaveBeenCalledWith('interview_event_types', 1, {
      q: '',
      status: 'archived',
    });
    expect(recordExportMock.mock.invocationCallOrder[0]!).toBeLessThan(
      downloadCsvMock.mock.invocationCallOrder[0]!,
    );
    expect(downloadCsvMock.mock.calls[0]![0]).toBe('event-types');
    expect(downloadCsvMock.mock.calls[0]![2]).toEqual([eventType]);
  });

  it('builds no file when the export cannot be audited', async () => {
    recordExportMock.mockRejectedValueOnce(new Error('audit down'));
    render(<EventTypesPanel onDirtyChange={() => undefined} />);
    await screen.findByRole('button', { name: /System design interview/ });
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(recordExportMock).toHaveBeenCalledTimes(1));
    expect(downloadCsvMock).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith('audit down', 'bad');
  });

  it('stops the walk at the cap and says so', async () => {
    const list = vi.fn(async ({ start, end }: { start: number; end: number }) => ({
      rows: Array.from({ length: end - start }, (_, i) => ({ ...eventType, id: `e${start + i}` })),
      total: 10_000,
    }));
    const result = await collectEventTypesForExport({}, 300, list);
    expect(list).toHaveBeenCalledTimes(3);
    expect(list.mock.calls[2]![0]).toEqual({ start: 200, end: 300 });
    expect(result.rows).toHaveLength(300);
    expect(result.capped).toBe(true);
  });

  // The scheduling route caps a page at 100 (calendly adminPageLimit).
  it('walks past the server page cap instead of stopping at the first 100', async () => {
    const list = vi.fn(async ({ start, end }: { start: number; end: number }) => {
      const stop = Math.min(end, start + 100, 150);
      return {
        rows: Array.from({ length: Math.max(0, stop - start) }, (_, i) => ({
          ...eventType,
          id: `e${start + i}`,
        })),
        total: 150,
      };
    });
    const result = await collectEventTypesForExport({}, 5000, list);
    expect(result.rows).toHaveLength(150);
    expect(new Set(result.rows.map((row) => row.id)).size).toBe(150);
    expect(result.capped).toBe(false);
  });

  // The server's time.LoadLocation is case-sensitive on Linux and stores a miss
  // as UTC; Intl accepted the lowercase spelling.
  it('saves a timezone typed in the wrong case under its canonical spelling', async () => {
    vi.mocked(updateAdminEventType).mockResolvedValue({
      ok: true,
      status: 200,
      data: { eventType: { ...eventType, timezone: 'America/Chicago' } },
    } as Awaited<ReturnType<typeof updateAdminEventType>>);
    render(<EventTypesPanel onDirtyChange={() => undefined} />);
    await screen.findByDisplayValue('System design interview');
    fireEvent.change(screen.getByLabelText(/^Timezone/), { target: { value: 'america/chicago' } });
    fireEvent.change(screen.getByLabelText(/^Operator reason/), {
      target: { value: 'Host moved' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save event type' }));
    await waitFor(() =>
      expect(updateAdminEventType).toHaveBeenCalledWith(
        'event-1',
        expect.objectContaining({ timezone: 'America/Chicago' }),
      ),
    );
  });
});

describe('EventTypesPanel number fields', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permission.canManage = true;
    vi.mocked(listAdminEventTypes).mockResolvedValue({ rows: [eventType], total: 1 });
    vi.mocked(updateAdminEventType).mockResolvedValue({
      ok: true,
      status: 200,
      data: { eventType: { ...eventType, durationMinutes: 45 } },
    } as Awaited<ReturnType<typeof updateAdminEventType>>);
  });
  afterEach(() => cleanup());

  async function renderWithReason() {
    render(<EventTypesPanel onDirtyChange={() => undefined} />);
    await screen.findByDisplayValue('System design interview');
    fireEvent.change(screen.getByLabelText(/^Operator reason/), {
      target: { value: 'Longer slots' },
    });
  }

  const save = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Save event type' });

  it.each([
    ['a cleared field', /^Duration/, '', 'Required.'],
    ['a decimal', /^Buffer before/, '2.5', 'Use a whole number.'],
    ['a value under the server minimum', /^Duration/, '3', 'Use 5 to 1,440.'],
    ['a value over the server maximum', /^Advance window/, '400', 'Use 1 to 365.'],
  ])('blocks Save with an inline error for %s', async (_case, label, value, message) => {
    await renderWithReason();
    const input = screen.getByLabelText(label);
    fireEvent.change(input, { target: { value } });
    expect(screen.getByText(message)).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(save().disabled).toBe(true);
    fireEvent.click(save());
    expect(updateAdminEventType).not.toHaveBeenCalled();
  });

  it('saves a whole number within the bounds', async () => {
    await renderWithReason();
    fireEvent.change(screen.getByLabelText(/^Duration/), { target: { value: '45' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(save());
    await waitFor(() =>
      expect(updateAdminEventType).toHaveBeenCalledWith(
        'event-1',
        expect.objectContaining({ durationMinutes: 45 }),
      ),
    );
  });
});
