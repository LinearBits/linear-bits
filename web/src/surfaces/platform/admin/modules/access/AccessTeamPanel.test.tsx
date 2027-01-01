/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { csvCell, toCsv } from '@admin/lib/csv';
import { AccessTeamTable, TEAM_CSV_COLUMNS } from './AccessTeamPanel';
import type { AdminAccessRow } from './accessApi';

vi.mock('./accessApi', () => ({
  auditActivityHref: (email: string) => `/admin/audit?actor_email=${encodeURIComponent(email)}`,
}));
const downloadCsvMock = vi.hoisted(() => vi.fn());
vi.mock('@admin/lib/csv', async () => ({
  ...(await vi.importActual<typeof import('@admin/lib/csv')>('@admin/lib/csv')),
  downloadCsv: downloadCsvMock,
}));
const recordExportMock = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@admin/lib/exportAudit', () => ({ recordConsoleExport: recordExportMock }));

const OWNER: AdminAccessRow = {
  id: 'u1',
  email: 'admin@linearbits.com',
  display_name: 'Ahmed',
  admin_role: 'owner',
  admin_modules: {},
  account_ready: true,
};
const STAFF: AdminAccessRow = {
  id: 'u2',
  email: 'sam@linearbits.com',
  display_name: '=Sam',
  admin_role: 'admin',
  admin_modules: { content: 'manage', flags: 'view' },
  account_ready: false,
};

function renderTable(admins: AdminAccessRow[] = [OWNER, STAFF]) {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <AccessTeamTable
          admins={admins}
          selectedId={null}
          onSelect={() => undefined}
          emailEligible={() => true}
          openMenuId={null}
          onMenuChange={() => undefined}
        />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('AccessTeamTable export', () => {
  beforeEach(() => {
    downloadCsvMock.mockReset();
    recordExportMock.mockReset();
    recordExportMock.mockResolvedValue(undefined);
  });
  afterEach(() => cleanup());

  it('records the roster export before writing the file', async () => {
    renderTable();
    fireEvent.click(screen.getByRole('button', { name: 'Export team CSV' }));
    await waitFor(() => expect(downloadCsvMock).toHaveBeenCalledTimes(1));
    expect(recordExportMock).toHaveBeenCalledWith('admin_access_team', 2);
    expect(recordExportMock.mock.invocationCallOrder[0]!).toBeLessThan(
      downloadCsvMock.mock.invocationCallOrder[0]!,
    );
    expect(downloadCsvMock.mock.calls[0]![0]).toBe('console-team');
    expect(downloadCsvMock.mock.calls[0]![2]).toEqual([OWNER, STAFF]);
  });

  it('builds no file when the export cannot be audited', async () => {
    recordExportMock.mockRejectedValueOnce(new Error('audit down'));
    renderTable();
    fireEvent.click(screen.getByRole('button', { name: 'Export team CSV' }));
    await waitFor(() => expect(recordExportMock).toHaveBeenCalledTimes(1));
    expect(downloadCsvMock).not.toHaveBeenCalled();
    expect(await screen.findByText(/audit down/)).toBeTruthy();
  });

  it('flattens module grants and neutralises formula leads through the shared writer', () => {
    const csv = toCsv(TEAM_CSV_COLUMNS, [STAFF]);
    expect(csv.split('\n')[0]).toBe(
      'id,email,display_name,admin_role,module_grants,account_ready,created_at',
    );
    expect(csv.split('\n')[1]).toContain('content:manage;flags:view');
    expect(csv.split('\n')[1]).toContain(csvCell('=Sam'));
    expect(csv.split('\n')[1]).toContain("'=Sam");
  });
});
