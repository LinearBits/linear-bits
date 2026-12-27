/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CreditSheet } from './CreditSheet';
import { adjustUserCredits, getUserCredits } from './billingUserApi';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

vi.mock('@admin/shell/overlays', () => ({
  Sheet: ({
    open,
    onClose,
    confirmDismiss,
    children,
  }: {
    open: boolean;
    onClose: () => void;
    confirmDismiss: () => boolean | Promise<boolean>;
    children: React.ReactNode;
  }) =>
    open ? (
      <div>
        {children}
        <button
          tabIndex={0}
          type="button"
          onClick={() => void Promise.resolve(confirmDismiss()).then((ok) => ok && onClose())}
        >
          Close panel
        </button>
      </div>
    ) : null,
  ConfirmDialog: ({
    open,
    title,
    description,
    confirmLabel,
    onConfirm,
  }: {
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        <p>{description}</p>
        <button tabIndex={0} type="button" onClick={() => void onConfirm().catch(() => undefined)}>
          {confirmLabel}
        </button>
      </div>
    ) : null,
}));

vi.mock('./billingUserApi', () => ({
  adjustUserCredits: vi.fn(),
  getUserCredits: vi.fn(),
}));

function renderSheet() {
  return render(<CreditSheet open onClose={vi.fn()} userId="user-1" userLabel="ada@example.com" />);
}

beforeEach(() => {
  vi.mocked(getUserCredits).mockResolvedValue({
    ok: true,
    status: 200,
    data: { balance: 12 },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('CreditSheet', () => {
  it('shows a billing viewer the balance with no way to change it', async () => {
    render(
      <CreditSheet
        open
        onClose={vi.fn()}
        userId="user-1"
        userLabel="ada@example.com"
        canAdjust={false}
      />,
    );
    expect(await screen.findByText('12')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Grant/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Deduct/ })).toBeNull();
    expect(screen.queryByLabelText(/Reason/)).toBeNull();
  });

  it('announces the balance load before showing the ledger value', async () => {
    const pending = deferred<Awaited<ReturnType<typeof getUserCredits>>>();
    vi.mocked(getUserCredits).mockReturnValue(pending.promise);
    renderSheet();

    expect(screen.getByRole('status').textContent).toContain('Loading balance');
    await act(async () => {
      pending.resolve({ ok: true, status: 200, data: { balance: 12 } });
      await pending.promise;
    });
    expect(await screen.findByText('12')).toBeTruthy();
  });

  it('requires an audit reason before changing credits', async () => {
    renderSheet();
    await screen.findByText('12');

    fireEvent.click(screen.getByRole('button', { name: 'Grant' }));

    expect(screen.getByText('Reason is required for the credit ledger')).toBeTruthy();
    expect(screen.getByPlaceholderText(/^Goodwill/).getAttribute('aria-invalid')).toBe('true');
    expect(adjustUserCredits).not.toHaveBeenCalled();
  });

  it('rejects fractional credit amounts instead of silently rounding the ledger entry', async () => {
    renderSheet();
    await screen.findByText('12');
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '1.5' } });
    fireEvent.change(screen.getByPlaceholderText(/^Goodwill/), {
      target: { value: 'Customer recovery' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Grant' }));

    expect(screen.getByText('Enter a positive whole amount')).toBeTruthy();
    expect(adjustUserCredits).not.toHaveBeenCalled();
  });

  it('surfaces a rejected balance load without leaving the sheet pending', async () => {
    vi.mocked(getUserCredits).mockRejectedValue(new Error('credit balance offline'));
    renderSheet();

    expect(await screen.findByText('credit balance offline')).toBeTruthy();
    expect(screen.getByText('—')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Grant' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('recovers controls after a rejected credit mutation', async () => {
    vi.mocked(adjustUserCredits).mockRejectedValue(new Error('credit mutation offline'));
    renderSheet();
    await screen.findByText('12');
    fireEvent.change(screen.getByPlaceholderText(/^Goodwill/), {
      target: { value: 'Customer recovery' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Grant' }));

    expect(await screen.findByText('credit mutation offline')).toBeTruthy();
    await waitFor(() => {
      expect((screen.getByRole('button', { name: 'Grant' }) as HTMLButtonElement).disabled).toBe(
        false,
      );
    });
    expect(adjustUserCredits).toHaveBeenCalledWith(
      'user-1',
      10,
      'Customer recovery',
      expect.any(String),
    );
  });

  it('confirms a deduction against the resulting balance before removing credits', async () => {
    vi.mocked(adjustUserCredits).mockResolvedValue({
      ok: true,
      status: 200,
      data: { balance: 2, ok: true },
    });
    renderSheet();
    await screen.findByText('12');
    fireEvent.change(screen.getByPlaceholderText(/^Goodwill/), {
      target: { value: 'Duplicate grant' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Deduct' }));
    expect(adjustUserCredits).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Deduct these credits?' });
    expect(dialog.textContent).toMatch(/Balance goes from 12 to 2/);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Deduct' }));
    await waitFor(() =>
      expect(adjustUserCredits).toHaveBeenCalledWith(
        'user-1',
        -10,
        'Duplicate grant',
        expect.any(String),
      ),
    );
  });

  it('refuses a deduction larger than the balance instead of promising it clamps to zero', async () => {
    renderSheet();
    await screen.findByText('12');
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '20' } });
    fireEvent.change(screen.getByPlaceholderText(/^Goodwill/), {
      target: { value: 'Duplicate grant' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Deduct' }));

    // The server answers 409 for a deduction past zero; the confirm used to
    // claim "Balance goes from 12 to 0" for exactly that request.
    expect(screen.getByRole('alert').textContent).toMatch(/Only 12 credits left/);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(adjustUserCredits).not.toHaveBeenCalled();
  });

  it('reports a bad amount before opening the deduction confirmation', async () => {
    renderSheet();
    await screen.findByText('12');
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '0' } });

    fireEvent.click(screen.getByRole('button', { name: 'Deduct' }));

    expect(screen.getByText('Enter a positive whole amount')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('retries a lost adjustment under one key, rewording or not, and starts fresh after it lands', async () => {
    vi.mocked(adjustUserCredits)
      .mockResolvedValueOnce({ ok: false, status: 0, error: 'Network error' })
      .mockResolvedValue({ ok: true, status: 200, data: { balance: 22, ok: true } });
    renderSheet();
    await screen.findByText('12');
    const reason = screen.getByPlaceholderText(/^Goodwill/);
    fireEvent.change(reason, { target: { value: 'goodwill' } });
    fireEvent.click(screen.getByRole('button', { name: 'Grant' }));
    expect(await screen.findByText('Network error')).toBeTruthy();

    // The lost grant may have landed: a reworded reason is still the same grant.
    fireEvent.change(reason, { target: { value: 'goodwill for the outage' } });
    fireEvent.click(screen.getByRole('button', { name: 'Grant' }));
    expect(await screen.findByText(/New balance: 22/)).toBeTruthy();

    // A deliberate second grant after a confirmed one is a new operation.
    fireEvent.change(reason, { target: { value: 'goodwill' } });
    fireEvent.click(screen.getByRole('button', { name: 'Grant' }));
    await waitFor(() => expect(adjustUserCredits).toHaveBeenCalledTimes(3));

    const keys = vi.mocked(adjustUserCredits).mock.calls.map((call) => call[3]);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('does not let a slow initial balance load overwrite a completed adjustment', async () => {
    const load = deferred<Awaited<ReturnType<typeof getUserCredits>>>();
    vi.mocked(getUserCredits).mockReturnValue(load.promise);
    vi.mocked(adjustUserCredits).mockResolvedValue({
      ok: true,
      status: 200,
      data: { balance: 60, ok: true },
    });

    renderSheet();
    // Initial GET is still in flight — balance unknown.
    expect(screen.getByText('—')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/^Goodwill/), {
      target: { value: 'Customer recovery' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Grant' }));

    // Adjustment resolves first and shows the fresh balance.
    expect(await screen.findByText('60')).toBeTruthy();

    // The stale initial GET now resolves with the pre-adjustment balance…
    await act(async () => {
      load.resolve({ ok: true, status: 200, data: { balance: 50 } });
      await load.promise;
    });

    // …and must not clobber the adjusted balance back to 50.
    expect(screen.getByText('60')).toBeTruthy();
    expect(screen.queryByText('50')).toBeNull();
  });

  it('names the wallet as Jobs application credits and lists its ledger in words', async () => {
    vi.mocked(getUserCredits).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        balance: 12,
        ledger: [
          {
            id: 3,
            delta: 1,
            reason: 'email_apply_refund',
            refId: 'op-1',
            createdAt: '2026-11-09T10:00:00Z',
          },
          {
            id: 2,
            delta: -1,
            reason: 'email_apply',
            refId: 'app-1',
            createdAt: '2026-11-08T10:00:00Z',
          },
          { id: 1, delta: 5, reason: 'Goodwill after outage', createdAt: '2026-11-01T10:00:00Z' },
        ],
      },
    });
    renderSheet();

    const ledger = await screen.findByRole('list', { name: 'Jobs credit ledger' });
    expect(screen.getByText('Jobs credit balance')).toBeTruthy();
    expect(screen.getByText(/Jobs application credits pay for applications/)).toBeTruthy();
    const rows = within(ledger)
      .getAllByRole('listitem')
      .map((row) => row.textContent);
    expect(rows[0]).toContain('+1');
    expect(rows[0]).toContain('Refund: email not sent');
    expect(rows[1]).toContain('Email application');
    expect(rows[2]).toContain('Goodwill after outage');
  });

  it('re-reads the ledger after an adjustment so the new movement shows', async () => {
    vi.mocked(getUserCredits)
      .mockResolvedValueOnce({ ok: true, status: 200, data: { balance: 12, ledger: [] } })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          balance: 22,
          ledger: [{ id: 9, delta: 10, reason: 'Promo', createdAt: '2026-11-10T10:00:00Z' }],
        },
      });
    vi.mocked(adjustUserCredits).mockResolvedValue({
      ok: true,
      status: 200,
      data: { balance: 22, ok: true },
    });
    renderSheet();
    expect(await screen.findByText('No movements yet.')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText(/^Goodwill/), { target: { value: 'Promo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Grant' }));

    const ledger = await screen.findByRole('list', { name: 'Jobs credit ledger' });
    expect(within(ledger).getByText('Promo')).toBeTruthy();
    expect(getUserCredits).toHaveBeenCalledTimes(2);
  });

  it('keeps the deduction confirmation open and disables Deduct while balance is unknown', async () => {
    vi.mocked(adjustUserCredits).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'Concurrent deduction',
    });
    renderSheet();
    await screen.findByText('12');
    fireEvent.change(screen.getByPlaceholderText(/^Goodwill/), {
      target: { value: 'Duplicate grant' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Deduct' }));
    const dialog = screen.getByRole('dialog', { name: 'Deduct these credits?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Deduct' }));

    expect(await screen.findByText('Concurrent deduction')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Deduct these credits?' })).toBeTruthy();
  });

  it('asks before closing over a typed reason and forgets it for the next member', async () => {
    const onClose = vi.fn();
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    try {
      const sheet = (userId: string) => (
        <CreditSheet open onClose={onClose} userId={userId} userLabel={userId} />
      );
      const { rerender } = render(sheet('user-1'));
      const reason = () => screen.getByRole<HTMLInputElement>('textbox', { name: /Reason/ });
      fireEvent.change(reason(), { target: { value: 'goodwill' } });
      fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
      await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
      expect(onClose).not.toHaveBeenCalled();
      confirm.mockReturnValue(true);
      fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
      await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
      rerender(sheet('user-2'));
      expect(reason().value).toBe('');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
