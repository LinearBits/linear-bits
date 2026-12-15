/** @vitest-environment happy-dom */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ErrorsWorkbench } from './ErrorsWorkbench';

const fetchErrors = vi.hoisted(() => vi.fn());
vi.mock('@admin/modules/dashboard/clientErrorsApi', async () => ({
  ...(await vi.importActual<typeof import('@admin/modules/dashboard/clientErrorsApi')>(
    '@admin/modules/dashboard/clientErrorsApi',
  )),
  fetchClientErrors: fetchErrors,
}));
afterEach(() => {
  cleanup();
  fetchErrors.mockReset();
});
it('searches and filters the dedicated inbox on the server', async () => {
  fetchErrors.mockResolvedValue({ ok: true, rows: [], total: 0 });
  render(<ErrorsWorkbench />);
  await screen.findByLabelText('Search errors');
  fireEvent.change(screen.getByLabelText('Search errors'), { target: { value: 'worker failed' } });
  fireEvent.change(screen.getByLabelText('Error source'), { target: { value: 'backend' } });
  await waitFor(() =>
    expect(fetchErrors).toHaveBeenLastCalledWith('24h', 30, 0, 'open', {
      q: 'worker failed',
      source: 'backend',
    }),
  );
  expect(screen.getByRole('heading', { name: 'Error reporting' })).toBeTruthy();
});

it('sends one search once typing pauses, not one per keystroke', async () => {
  fetchErrors.mockResolvedValue({ ok: true, rows: [], total: 0 });
  render(<ErrorsWorkbench />);
  const input = await screen.findByLabelText('Search errors');
  await waitFor(() => expect(fetchErrors).toHaveBeenCalledTimes(1));
  for (const value of ['w', 'wo', 'wor', 'work']) {
    fireEvent.change(input, { target: { value } });
  }
  await waitFor(() =>
    expect(fetchErrors).toHaveBeenLastCalledWith('24h', 30, 0, 'open', {
      q: 'work',
      source: 'all',
    }),
  );
  expect(fetchErrors).toHaveBeenCalledTimes(2);
});
