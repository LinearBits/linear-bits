/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LearnTokenSheet } from './LearnTokenSheet';
import { adjustLearnTokens, fetchLearnTokenWallet, type LearnTokenWallet } from './tokenEconomyApi';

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
    confirmLabel,
    onConfirm,
  }: {
    open: boolean;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  }) =>
    open ? (
      <button tabIndex={0} type="button" onClick={() => void onConfirm().catch(() => undefined)}>
        {confirmLabel}
      </button>
    ) : null,
}));

vi.mock('./tokenEconomyApi', () => ({
  fetchLearnTokenWallet: vi.fn(),
  adjustLearnTokens: vi.fn(),
}));

const WALLET: LearnTokenWallet = {
  profile_id: 'user-1',
  plan_id: 'free',
  balance: 40,
  allowance: 1000,
  cap: 3000,
  unlimited: false,
  ledger: [
    { id: 1, delta: -1, reason: 'code_run', created_at: '2026-09-20T10:00:00Z' },
    { id: 2, delta: 5, reason: 'admin_adjust:goodwill', created_at: '2026-09-21T10:00:00Z' },
  ],
  unlocks: [],
};

function renderSheet() {
  return render(
    <LearnTokenSheet open onClose={vi.fn()} userId="user-1" userLabel="ada@example.com" />,
  );
}

beforeEach(() => {
  vi.mocked(fetchLearnTokenWallet).mockResolvedValue({ ok: true, status: 200, data: WALLET });
  vi.mocked(adjustLearnTokens).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true, balance: 50, delta: 10 },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('LearnTokenSheet', () => {
  it('shows a billing viewer the wallet and ledger with no correction form', async () => {
    render(
      <LearnTokenSheet
        open
        onClose={vi.fn()}
        userId="user-1"
        userLabel="ada@example.com"
        canAdjust={false}
      />,
    );
    expect(await screen.findByText('40')).toBeTruthy();
    expect(screen.getByText('Adjustment — goodwill')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Grant/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Deduct/ })).toBeNull();
  });

  it('shows the balance and a readable ledger', async () => {
    renderSheet();
    expect(await screen.findByText('40')).toBeTruthy();
    expect(screen.getByText('code run')).toBeTruthy();
    expect(screen.getByText('Adjustment — goodwill')).toBeTruthy();
  });

  it('requires a reason, then grants with one idempotency key per submission', async () => {
    renderSheet();
    await screen.findByText('40');
    fireEvent.click(screen.getByRole('button', { name: /Grant/ }));
    expect((await screen.findByRole('alert')).textContent).toContain('Reason is required');
    expect(adjustLearnTokens).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText(/Refund for a run that failed/), {
      target: { value: 'refund failed run' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Grant/ }));
    await waitFor(() =>
      expect(adjustLearnTokens).toHaveBeenCalledWith(
        'user-1',
        { delta: 10, reason: 'refund failed run' },
        expect.any(String),
      ),
    );
    expect((await screen.findByRole('status')).textContent).toContain('New balance: 50');
  });

  it('confirms a deduction and sends a negative delta', async () => {
    renderSheet();
    await screen.findByText('40');
    fireEvent.change(screen.getByPlaceholderText(/Refund for a run that failed/), {
      target: { value: 'reverse duplicate grant' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Deduct/ }));
    // The trigger reads "Deduct" too; the confirm is the last one mounted.
    const deducts = await screen.findAllByRole('button', { name: 'Deduct' });
    fireEvent.click(deducts[deducts.length - 1]!);
    await waitFor(() =>
      expect(adjustLearnTokens).toHaveBeenCalledWith(
        'user-1',
        { delta: -10, reason: 'reverse duplicate grant' },
        expect.any(String),
      ),
    );
  });

  it('refuses a deduction larger than the balance before confirming it', async () => {
    renderSheet();
    await screen.findByText('40');
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '50' } });
    fireEvent.change(screen.getByPlaceholderText(/Refund for a run that failed/), {
      target: { value: 'reverse duplicate grant' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Deduct/ }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/Only 40 tokens left/);
    expect(screen.getAllByRole('button', { name: /Deduct/ })).toHaveLength(1);
    expect(adjustLearnTokens).not.toHaveBeenCalled();
  });

  it('bounds a correction to the server maximum', async () => {
    renderSheet();
    await screen.findByText('40');
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '100001' } });
    fireEvent.change(screen.getByPlaceholderText(/Refund for a run that failed/), {
      target: { value: 'goodwill' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Grant/ }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/1 to 100,000/);
    expect(adjustLearnTokens).not.toHaveBeenCalled();
  });

  it('never reuses a failed grant key for a deduction', async () => {
    vi.mocked(adjustLearnTokens).mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
    renderSheet();
    await screen.findByText('40');
    fireEvent.change(screen.getByPlaceholderText(/Refund for a run that failed/), {
      target: { value: 'fix' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Grant/ }));
    await waitFor(() => expect(adjustLearnTokens).toHaveBeenCalledTimes(1));
    // A retry of the same grant keeps its key so a landed one is not doubled.
    fireEvent.click(screen.getByRole('button', { name: /Grant/ }));
    await waitFor(() => expect(adjustLearnTokens).toHaveBeenCalledTimes(2));
    const calls = vi.mocked(adjustLearnTokens).mock.calls;
    expect(calls[1]![2]).toBe(calls[0]![2]);

    vi.mocked(adjustLearnTokens).mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
    fireEvent.change(screen.getByPlaceholderText(/Refund for a run that failed/), {
      target: { value: 'fix' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Grant/ }));
    await waitFor(() => expect(adjustLearnTokens).toHaveBeenCalledTimes(3));
    fireEvent.click(screen.getByRole('button', { name: /Deduct/ }));
    const deducts = await screen.findAllByRole('button', { name: 'Deduct' });
    fireEvent.click(deducts[deducts.length - 1]!);
    await waitFor(() => expect(adjustLearnTokens).toHaveBeenCalledTimes(4));
    const [, , grantKey] = vi.mocked(adjustLearnTokens).mock.calls[2]!;
    const [, deduct, deductKey] = vi.mocked(adjustLearnTokens).mock.calls[3]!;
    expect(deduct.delta).toBe(-10);
    expect(deductKey).not.toBe(grantKey);
  });

  it('keeps the key when only the reason is reworded before a retry', async () => {
    vi.mocked(adjustLearnTokens).mockResolvedValueOnce({ ok: false, status: 0, error: 'offline' });
    renderSheet();
    await screen.findByText('40');
    const reason = screen.getByPlaceholderText(/Refund for a run that failed/);
    fireEvent.change(reason, { target: { value: 'fix' } });
    fireEvent.click(screen.getByRole('button', { name: /Grant/ }));
    await waitFor(() => expect(adjustLearnTokens).toHaveBeenCalledTimes(1));
    // The lost grant may have landed; a reworded reason is still the same grant.
    fireEvent.change(reason, { target: { value: 'fix the failed run' } });
    fireEvent.click(screen.getByRole('button', { name: /Grant/ }));
    await waitFor(() => expect(adjustLearnTokens).toHaveBeenCalledTimes(2));
    const calls = vi.mocked(adjustLearnTokens).mock.calls;
    expect(calls[1]![2]).toBe(calls[0]![2]);
  });

  it('shows a rejected wallet read instead of hanging on the spinner', async () => {
    vi.mocked(fetchLearnTokenWallet).mockRejectedValueOnce(new Error('wallet offline'));
    renderSheet();
    expect((await screen.findByRole('alert')).textContent).toContain('wallet offline');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows a thrown adjustment failure beside the form', async () => {
    vi.mocked(adjustLearnTokens).mockRejectedValueOnce(new Error('ledger offline'));
    renderSheet();
    await screen.findByText('40');
    fireEvent.change(screen.getByPlaceholderText(/Refund for a run that failed/), {
      target: { value: 'goodwill' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Grant/ }));
    expect((await screen.findByRole('alert')).textContent).toContain('ledger offline');
    expect((screen.getByRole('button', { name: /Grant/ }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('offers no adjustment on an unlimited plan', async () => {
    vi.mocked(fetchLearnTokenWallet).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...WALLET, unlimited: true, ledger: [] },
    });
    renderSheet();
    expect(await screen.findByText('Unlimited')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Grant/ })).toBeNull();
  });

  it('stays open while a correction is being sent', async () => {
    const onClose = vi.fn();
    let finish!: () => void;
    vi.mocked(adjustLearnTokens).mockReturnValue(
      new Promise((resolve) => {
        finish = () =>
          resolve({ ok: true, status: 200, data: { ok: true, balance: 50, delta: 10 } });
      }),
    );
    render(<LearnTokenSheet open onClose={onClose} userId="user-1" userLabel="Ada" />);
    await screen.findByText('40');
    fireEvent.change(screen.getByRole('textbox', { name: /Reason/ }), {
      target: { value: 'goodwill' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Grant' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    await Promise.resolve();
    expect(onClose).not.toHaveBeenCalled();
    finish();
    await screen.findByText(/New balance: 50/);
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });
});
