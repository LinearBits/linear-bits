/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { TokenPricesPanel } from './TokenPricesPanel';
import { fetchTokenPrices, updateTokenPrice, type TokenPrice } from './tokenEconomyApi';

const unsavedWarning = vi.hoisted(() => vi.fn());

vi.mock('@admin/shell/forms/adminFormUi', async () => {
  const actual = await vi.importActual<typeof import('@admin/shell/forms/adminFormUi')>(
    '@admin/shell/forms/adminFormUi',
  );
  return { ...actual, useUnsavedChangesWarning: unsavedWarning };
});

// The real Popover backs the panel's eye buttons; only the dialog is stubbed.
vi.mock('@admin/shell/overlays', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@admin/shell/overlays')>()),
  ConfirmDialog: ({
    open,
    title,
    description,
    confirmLabel,
    onConfirm,
  }: {
    open: boolean;
    title: string;
    description?: string;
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

const permission = vi.hoisted(() => ({ canManage: true }));

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminModulePermission: () => permission.canManage,
}));

vi.mock('./tokenEconomyApi', () => ({
  fetchTokenPrices: vi.fn(),
  updateTokenPrice: vi.fn(),
}));

const ROWS: TokenPrice[] = [
  {
    action_key: 'code_run',
    target_kind: 'consumable',
    cost: 1,
    display_name: 'Code run',
    active: true,
  },
  {
    action_key: 'debug_trace',
    target_kind: 'consumable',
    cost: 3,
    display_name: 'Debug trace',
    active: false,
  },
];

function renderPanel() {
  return render(
    <ToastProvider>
      <TokenPricesPanel />
    </ToastProvider>,
  );
}

beforeEach(() => {
  vi.mocked(fetchTokenPrices).mockResolvedValue({ ok: true, status: 200, data: ROWS });
  vi.mocked(updateTokenPrice).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true, action_key: 'code_run' },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  permission.canManage = true;
});

describe('TokenPricesPanel', () => {
  it('keeps a deactivated action listed so it can be switched back on', async () => {
    renderPanel();
    const sw = await screen.findByRole('switch', { name: 'Debug trace metered' });
    expect((sw as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText('Off meter')).toBeTruthy();

    fireEvent.click(sw);
    fireEvent.click(
      screen
        .getByRole('dialog', { name: 'Put Debug trace back on the meter?' })
        .querySelector('button')!,
    );

    await waitFor(() =>
      expect(updateTokenPrice).toHaveBeenCalledWith('debug_trace', { active: true }),
    );
    await waitFor(() =>
      expect(
        (screen.getByRole('switch', { name: 'Debug trace metered' }) as HTMLInputElement).checked,
      ).toBe(true),
    );
  });

  it('sends only the active field when an action is switched off', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('switch', { name: 'Code run metered' }));
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    // An omitted cost is "leave it alone" server-side; sending one would reprice.
    await waitFor(() =>
      expect(updateTokenPrice).toHaveBeenCalledWith('code_run', { active: false }),
    );
  });

  it('refuses a non-positive cost before it reaches the API', async () => {
    renderPanel();
    const cost = await screen.findByRole('spinbutton', { name: 'Code run cost' });
    fireEvent.change(cost, { target: { value: '0' } });
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(cost, { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(updateTokenPrice).not.toHaveBeenCalled();

    const dialog = screen.getByRole('dialog', { name: 'Reprice Code run?' });
    expect(dialog.textContent).toMatch(/from 1 to 2 tokens/);
    fireEvent.click(screen.getByRole('button', { name: 'Save price' }));
    await waitFor(() => expect(updateTokenPrice).toHaveBeenCalledWith('code_run', { cost: 2 }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).toBeNull());
  });

  it('flags an edited cost as unsaved until it is saved', async () => {
    renderPanel();
    const cost = await screen.findByRole('spinbutton', { name: 'Code run cost' });
    expect(unsavedWarning).toHaveBeenLastCalledWith(false);
    fireEvent.change(cost, { target: { value: '4' } });
    expect(unsavedWarning).toHaveBeenLastCalledWith(true);
    fireEvent.change(cost, { target: { value: '1' } });
    expect(unsavedWarning).toHaveBeenLastCalledWith(false);
  });

  it('re-reads the prices from the section header', async () => {
    renderPanel();
    await screen.findByRole('switch', { name: 'Code run metered' });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh token prices' }));
    await waitFor(() => expect(fetchTokenPrices).toHaveBeenCalledTimes(2));
  });

  it('shows the load failure with a retry instead of an empty list', async () => {
    vi.mocked(fetchTokenPrices).mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: 'forbidden',
    });
    renderPanel();
    expect((await screen.findByRole('alert')).textContent).toContain('forbidden');
    fireEvent.click(screen.getByRole('button', { name: /Retry/ }));
    expect(
      ((await screen.findByRole('switch', { name: 'Code run metered' })) as HTMLInputElement)
        .checked,
    ).toBe(true);
  });

  it('shows a view-only operator the prices without editor controls', async () => {
    permission.canManage = false;
    renderPanel();
    expect(await screen.findByText('1 token · On')).toBeTruthy();
    expect(screen.getByText('3 tokens · Off')).toBeTruthy();
    // Billing Catalog view reads the sheet; it used to render disabled cost
    // inputs and switches that only a manage grant could ever use.
    expect(screen.queryByRole('spinbutton')).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
  });
});
