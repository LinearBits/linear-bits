// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, describe, it, vi } from 'vitest';
import { AppConfirmDialogHost } from '@/shell/chrome/AppConfirmDialogHost';
import { CreditSheet } from './CreditSheet';
import { LearnTokenSheet } from './LearnTokenSheet';

vi.mock('./billingUserApi', () => ({
  getUserCredits: vi.fn(async () => ({ ok: true, status: 200, data: { balance: 40, ledger: [] } })),
  adjustUserCredits: vi.fn(async () => ({
    ok: true,
    status: 200,
    data: { ok: true, balance: 65 },
  })),
}));
vi.mock('./tokenEconomyApi', () => ({
  fetchLearnTokenWallet: vi.fn(async () => ({
    ok: true,
    status: 200,
    data: { balance: 40, unlimited: false, ledger: [] },
  })),
  adjustLearnTokens: vi.fn(async () => ({
    ok: true,
    status: 200,
    data: { ok: true, balance: 65, delta: 25 },
  })),
}));

const pressEscape = () =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
const reason = () => screen.getByRole<HTMLInputElement>('textbox', { name: /Reason/ });
const leaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

describe.each([
  ['credits', CreditSheet],
  ['tokens', LearnTokenSheet],
])('the %s panel under the real question', (_, Panel) => {
  const onClose = vi.fn();
  beforeEach(async () => {
    onClose.mockClear();
    render(
      <>
        <AppConfirmDialogHost />
        <Panel open onClose={onClose} userId="u1" userLabel="Ada" />
      </>,
    );
    await screen.findByText('40');
  });
  afterEach(cleanup);

  it('closes without asking once the adjustment is applied', async () => {
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '25' } });
    fireEvent.change(reason(), { target: { value: 'goodwill' } });
    fireEvent.click(screen.getByRole('button', { name: 'Grant' }));
    await screen.findByText(/New balance: 65/);
    pressEscape();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it('gives Escape to the question, then asks again', async () => {
    fireEvent.change(reason(), { target: { value: 'goodwill' } });
    for (let round = 0; round < 2; round += 1) {
      pressEscape();
      const question = await screen.findByRole('alertdialog', {}, { timeout: 5000 });
      await waitFor(() => expect(question.contains(document.activeElement)).toBe(true));
      pressEscape();
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    }
    expect(onClose).not.toHaveBeenCalled();
    expect(reason().value).toBe('goodwill');
  });

  it('warns before the page is left with a typed adjustment', () => {
    expect(leaving()).toBe(false);
    fireEvent.change(reason(), { target: { value: 'goodwill' } });
    expect(leaving()).toBe(true);
  });
});
