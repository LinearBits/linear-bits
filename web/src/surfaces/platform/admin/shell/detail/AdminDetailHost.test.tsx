/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { Sheet } from '@admin/shell/overlays';
import { AdminDetailHost } from './AdminDetailHost';

type Row = { id: string; email: string; plan: string };

const rows: Row[] = [
  { id: 'a', email: 'ada@example.com', plan: 'pro' },
  { id: 'b', email: 'bo@example.com', plan: 'free' },
  { id: 'c', email: 'cy@example.com', plan: 'starter' },
];

const columns: AdminColumn<Row>[] = [
  { id: 'email', header: 'Email', cell: (row) => row.email },
  { id: 'plan', header: 'Plan', cell: (row) => row.plan, hideBelow: 'xl' },
  {
    id: 'menu',
    header: '',
    cell: () => (
      <button tabIndex={0} type="button">
        Menu
      </button>
    ),
    detail: false,
  },
];

function sidebar() {
  return screen.queryByTestId('admin-detail-sidebar');
}

afterEach(cleanup);

describe('AdminDetailHost + AdminTable', () => {
  it('opens a row in the right sidebar with every column, hidden ones included', () => {
    render(
      <AdminDetailHost resetKey="t">
        <AdminTable label="Accounts" rows={rows} columns={columns} rowKey={(row) => row.id} />
      </AdminDetailHost>,
    );
    expect(sidebar()).toBeNull();
    fireEvent.click(screen.getByText('bo@example.com'));
    const panel = sidebar()!;
    expect(within(panel).getByRole('heading', { name: 'bo@example.com' })).toBeTruthy();
    expect(within(panel).getByText('Plan')).toBeTruthy();
    expect(within(panel).getByText('free')).toBeTruthy();
    // A column marked detail:false stays out of the sidebar.
    expect(within(panel).queryByRole('button', { name: 'Menu' })).toBeNull();
    expect(within(panel).getByText(/2 of 3/)).toBeTruthy();
    // The open row is the selected one.
    const table = screen.getByRole('region', { name: 'Accounts' });
    const row = within(table).getByText('bo@example.com').closest('tr')!;
    expect(row.getAttribute('aria-selected')).toBe('true');
  });

  // A module's busy state lives in its `detail.actions` closure, not in the
  // rows; the sidebar used to keep the buttons it captured when the row opened.
  it('keeps sidebar actions live when only the module state behind them changes', () => {
    function Restorer() {
      const [busy, setBusy] = useState(false);
      return (
        <AdminTable
          label="Accounts"
          rows={rows}
          columns={columns}
          rowKey={(row) => row.id}
          detail={{
            actions: (row) => (
              <button
                tabIndex={busy ? -1 : 0}
                type="button"
                disabled={busy}
                onClick={() => setBusy(true)}
              >
                Restore {row.email}
              </button>
            ),
          }}
        />
      );
    }
    render(
      <AdminDetailHost resetKey="t">
        <Restorer />
      </AdminDetailHost>,
    );
    fireEvent.click(screen.getByText('ada@example.com'));
    const restore = within(sidebar()!).getByRole('button', { name: 'Restore ada@example.com' });
    expect((restore as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(restore);
    expect(
      (
        within(sidebar()!).getByRole('button', {
          name: 'Restore ada@example.com',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it('resizes with the keyboard and resets to the dock default', () => {
    const stored = localStorage.getItem('admin.detail.width');
    try {
      render(
        <AdminDetailHost resetKey="t">
          <AdminTable label="Accounts" rows={rows} columns={columns} rowKey={(row) => row.id} />
        </AdminDetailHost>,
      );
      fireEvent.click(screen.getByText('bo@example.com'));
      const separator = screen.getByRole('separator', { name: 'Resize details' });
      fireEvent.keyDown(separator, { key: 'Home' });
      expect(separator.getAttribute('aria-valuenow')).toBe('288');
      fireEvent.keyDown(separator, { key: 'ArrowLeft' });
      expect(localStorage.getItem('admin.detail.width')).toBe('304');
      fireEvent.keyDown(separator, { key: 'End' });
      expect(separator.getAttribute('aria-valuenow')).toBe(separator.getAttribute('aria-valuemax'));
      fireEvent.doubleClick(separator);
      expect(separator.getAttribute('aria-valuetext')).toBe('384 pixels');
    } finally {
      if (stored === null) localStorage.removeItem('admin.detail.width');
      else localStorage.setItem('admin.detail.width', stored);
    }
  });

  it('opens a modal drawer on small screens and starts the next record at the top', () => {
    const media = vi
      .spyOn(window, 'matchMedia')
      .mockReturnValue({ matches: true } as MediaQueryList);
    try {
      render(
        <AdminDetailHost resetKey="t">
          <AdminTable
            label="Accounts"
            rows={rows}
            columns={columns}
            rowKey={(row) => row.id}
            detail={{ render: (row) => <p>{row.id} details</p> }}
          />
        </AdminDetailHost>,
      );
      fireEvent.click(screen.getByText('ada@example.com'));
      const drawer = screen.getByRole('dialog');
      expect(drawer.getAttribute('aria-modal')).toBe('true');
      const panel = within(drawer).getByText('a details').parentElement!;
      panel.scrollTop = 130;
      fireEvent.keyDown(window, { key: 'j' });
      expect(within(drawer).getByText('b details').parentElement!.scrollTop).toBe(0);
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(sidebar()).toBeNull();
    } finally {
      media.mockRestore();
    }
  });

  it('walks rows with J/K and closes on Escape', () => {
    render(
      <AdminDetailHost resetKey="t">
        <AdminTable label="Accounts" rows={rows} columns={columns} rowKey={(row) => row.id} />
      </AdminDetailHost>,
    );
    fireEvent.click(screen.getByText('ada@example.com'));
    fireEvent.keyDown(window, { key: 'j' });
    expect(within(sidebar()!).getByRole('heading', { name: 'bo@example.com' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'k' });
    expect(within(sidebar()!).getByRole('heading', { name: 'ada@example.com' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(sidebar()).toBeNull();
  });

  it('leaves a control inside the row to its own click', () => {
    render(
      <AdminDetailHost resetKey="t">
        <AdminTable label="Accounts" rows={rows} columns={columns} rowKey={(row) => row.id} />
      </AdminDetailHost>,
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Menu' })[0]!);
    expect(sidebar()).toBeNull();
  });

  it('uses a detail spec for the title and body, alongside onRowClick', () => {
    const onRowClick = vi.fn();
    render(
      <AdminDetailHost resetKey="t">
        <AdminTable
          label="Accounts"
          rows={rows}
          columns={columns}
          rowKey={(row) => row.id}
          onRowClick={onRowClick}
          detail={{
            title: (row) => `Account ${row.id}`,
            render: (row) => <p>Custom body for {row.email}</p>,
          }}
        />
      </AdminDetailHost>,
    );
    fireEvent.click(screen.getByText('cy@example.com'));
    expect(onRowClick).toHaveBeenCalledWith(rows[2]);
    expect(within(sidebar()!).getByRole('heading', { name: 'Account c' })).toBeTruthy();
    expect(within(sidebar()!).getByText('Custom body for cy@example.com')).toBeTruthy();
  });

  it('keeps the legacy behaviour for onRowClick tables without a spec', () => {
    const onRowClick = vi.fn();
    render(
      <AdminDetailHost resetKey="t">
        <AdminTable
          label="Accounts"
          rows={rows}
          columns={columns}
          rowKey={(row) => row.id}
          onRowClick={onRowClick}
        />
      </AdminDetailHost>,
    );
    fireEvent.click(screen.getByText('ada@example.com'));
    expect(onRowClick).toHaveBeenCalledTimes(1);
    expect(sidebar()).toBeNull();
  });

  it('closes the record when its table unmounts and when the route changes', () => {
    function Harness() {
      const [shown, setShown] = useState(true);
      return (
        <AdminDetailHost resetKey="t">
          <button tabIndex={0} type="button" onClick={() => setShown(false)}>
            Hide table
          </button>
          {shown ? (
            <AdminTable label="Accounts" rows={rows} columns={columns} rowKey={(row) => row.id} />
          ) : null}
        </AdminDetailHost>
      );
    }
    const view = render(<Harness />);
    fireEvent.click(screen.getByText('ada@example.com'));
    expect(sidebar()).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Hide table' }));
    expect(sidebar()).toBeNull();
    view.unmount();

    const { rerender } = render(
      <AdminDetailHost resetKey="one">
        <AdminTable label="Accounts" rows={rows} columns={columns} rowKey={(row) => row.id} />
      </AdminDetailHost>,
    );
    fireEvent.click(screen.getByText('ada@example.com'));
    expect(sidebar()).not.toBeNull();
    rerender(
      <AdminDetailHost resetKey="two">
        <AdminTable label="Accounts" rows={rows} columns={columns} rowKey={(row) => row.id} />
      </AdminDetailHost>,
    );
    expect(sidebar()).toBeNull();
  });

  it('does not open behind a modal sheet', () => {
    render(
      <AdminDetailHost resetKey="t">
        <Sheet open onClose={() => {}} title="Edit">
          <AdminTable label="Inside" rows={rows} columns={columns} rowKey={(row) => row.id} />
        </Sheet>
      </AdminDetailHost>,
    );
    fireEvent.click(screen.getByText('ada@example.com'));
    expect(sidebar()).toBeNull();
    expect(screen.getByText('ada@example.com').closest('tr')!.getAttribute('tabindex')).toBeNull();
  });

  it('stays a plain table without a host', () => {
    render(<AdminTable label="Accounts" rows={rows} columns={columns} rowKey={(row) => row.id} />);
    expect(screen.getByText('ada@example.com').closest('tr')!.getAttribute('tabindex')).toBeNull();
  });

  it('follows the module selection when the table both selects and shows details', () => {
    function Selecting({ refuse = false }: { refuse?: boolean }) {
      const [selected, setSelected] = useState<string | null>('a');
      return (
        <AdminDetailHost resetKey="t">
          <span data-testid="selected">{selected}</span>
          <AdminTable
            label="Accounts"
            rows={rows}
            columns={columns}
            rowKey={(row) => row.id}
            activeKey={selected}
            onRowClick={(row) => {
              if (!refuse) setSelected(row.id);
            }}
            detail={{ title: (row) => row.email }}
          />
        </AdminDetailHost>
      );
    }
    const view = render(<Selecting />);
    // The preselected record opens with the module.
    expect(within(sidebar()!).getByRole('heading', { name: 'ada@example.com' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'j' });
    expect(screen.getByTestId('selected').textContent).toBe('b');
    expect(within(sidebar()!).getByRole('heading', { name: 'bo@example.com' })).toBeTruthy();
    view.unmount();

    // A selection the module refuses (a cancelled discard prompt) leaves the
    // sidebar on the record the module still shows.
    render(<Selecting refuse />);
    const table = screen.getByRole('region', { name: 'Accounts' });
    fireEvent.click(within(table).getByText('cy@example.com'));
    expect(screen.getByTestId('selected').textContent).toBe('a');
    expect(within(sidebar()!).getByRole('heading', { name: 'ada@example.com' })).toBeTruthy();
  });

  it('leaves Escape to a field outside the sidebar', () => {
    render(
      <AdminDetailHost resetKey="t">
        <input aria-label="Search" />
        <AdminTable label="Accounts" rows={rows} columns={columns} rowKey={(row) => row.id} />
      </AdminDetailHost>,
    );
    fireEvent.click(screen.getByText('ada@example.com'));
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Search' }), { key: 'Escape' });
    expect(sidebar()).not.toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(sidebar()).toBeNull();
  });

  it('closes a record its list no longer holds', () => {
    function Filtering() {
      const [shown, setShown] = useState(rows);
      return (
        <AdminDetailHost resetKey="t">
          <button
            tabIndex={0}
            type="button"
            onClick={() => setShown(rows.filter((row) => row.id !== 'b'))}
          >
            Revoke b
          </button>
          <AdminTable label="Accounts" rows={shown} columns={columns} rowKey={(row) => row.id} />
        </AdminDetailHost>
      );
    }
    render(<Filtering />);
    fireEvent.click(screen.getByText('bo@example.com'));
    expect(sidebar()).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke b' }));
    expect(sidebar()).toBeNull();
  });
});
