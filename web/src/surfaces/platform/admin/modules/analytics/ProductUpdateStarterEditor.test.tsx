/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const platformFetchStatus = vi.hoisted(() => vi.fn());
vi.mock('@linearbits/shared/api/client', async (original) => ({
  ...(await original<typeof import('@linearbits/shared/api/client')>()),
  platformFetchStatus,
}));

import { ProductUpdateStarterEditor } from './ProductUpdateStarterEditor';

const STARTER = {
  id: 'welcome',
  label: 'Welcome',
  badge: 'Update',
  subject: 'Hello',
  body: 'Hello there, reader.',
};

function openNew(label: string) {
  render(<ProductUpdateStarterEditor starters={[STARTER]} onSaved={vi.fn(async () => {})} />);
  fireEvent.click(screen.getByRole('button', { name: 'New template' }));
  // One change per letter, as typing does.
  for (let end = 1; end <= label.length; end += 1) {
    fireEvent.change(screen.getByRole('textbox', { name: 'Label' }), {
      target: { value: label.slice(0, end) },
    });
  }
  fireEvent.change(screen.getByRole('textbox', { name: 'Template subject' }), {
    target: { value: 'Subject' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save template' }));
}

beforeEach(() => {
  platformFetchStatus.mockReset().mockResolvedValue({ ok: true, data: {} });
});
afterEach(cleanup);

describe('ProductUpdateStarterEditor', () => {
  it('derives the ID from the whole label', async () => {
    openNew('May news');
    await waitFor(() => expect(platformFetchStatus).toHaveBeenCalled());
    expect(platformFetchStatus.mock.calls[0]![0]).toMatch(/\/starters\/may-news$/);
  });

  it('refuses an ID that another template uses', () => {
    openNew('Welcome');
    expect(screen.getByRole('alert').textContent).toContain('already exists');
    expect(platformFetchStatus).not.toHaveBeenCalled();
  });

  it('asks before a delete and shows a refusal', async () => {
    platformFetchStatus.mockResolvedValue({ ok: false, error: 'Template is in use' });
    render(<ProductUpdateStarterEditor starters={[STARTER]} onSaved={vi.fn(async () => {})} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Welcome template' }));
    expect(platformFetchStatus).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete template' }));
    expect(await screen.findByText('Template is in use')).toBeTruthy();
  });
});
