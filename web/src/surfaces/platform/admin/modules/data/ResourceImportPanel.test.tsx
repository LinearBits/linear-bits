/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResourceImportPanel } from './ResourceImportPanel';
import { bulkCreateResource, type ResourceMeta } from './resourceApi';

vi.mock('./resourceApi', () => ({ bulkCreateResource: vi.fn() }));

const meta = {
  name: 'tags',
  label: 'Tags',
  pk: 'id',
  fields: [
    { name: 'id', type: 'text', editable: true, required: true },
    { name: 'label', type: 'text', editable: true, required: false },
  ],
} as ResourceMeta;

function upload(content: string) {
  const file = new File([content], 'tags.csv', { type: 'text/csv' });
  Object.defineProperty(file, 'text', { value: async () => content });
  fireEvent.change(screen.getByLabelText('Import file'), { target: { files: [file] } });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ResourceImportPanel', () => {
  it('previews and waits for an explicit import before sending one atomic batch', async () => {
    vi.mocked(bulkCreateResource).mockResolvedValue({
      ok: true,
      status: 201,
      data: { created: 2 },
    });
    const onImported = vi.fn();
    render(<ResourceImportPanel meta={meta} onImported={onImported} />);
    upload('id,label\na,Alpha\nb,Beta\n');
    await screen.findByRole('table', { name: 'Import preview' });
    expect(screen.getByText('Alpha')).toBeTruthy();
    expect(bulkCreateResource).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Import 2 rows' }));
    await waitFor(() => expect(onImported).toHaveBeenCalledWith(2));
    expect(bulkCreateResource).toHaveBeenCalledWith('tags', [
      { id: 'a', label: 'Alpha' },
      { id: 'b', label: 'Beta' },
    ]);
  });

  it('keeps invalid files from reaching the server', async () => {
    render(<ResourceImportPanel meta={meta} onImported={vi.fn()} />);
    upload('id,created_at\na,2026-01-01');
    await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: 'Import 0 rows' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(bulkCreateResource).not.toHaveBeenCalled();
  });

  it('flags repeated row IDs in the preview before any write', async () => {
    render(<ResourceImportPanel meta={meta} onImported={vi.fn()} />);
    upload('id,label\na,First\na,Second\n');
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Rows 1 and 2 have the same id',
    );
    expect(screen.getByRole('button', { name: 'Import 0 rows' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(bulkCreateResource).not.toHaveBeenCalled();
  });

  it('refuses a multi-file drop instead of silently importing only the first file', async () => {
    render(<ResourceImportPanel meta={meta} onImported={vi.fn()} />);
    const target = screen.getByLabelText('Import file').closest('label')!;
    const first = new File(['id\na'], 'a.csv');
    const second = new File(['id\nb'], 'b.csv');
    fireEvent.drop(target, { dataTransfer: { files: [first, second] } });
    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Choose one file at a time',
    );
    expect(screen.queryByRole('table', { name: 'Import preview' })).toBeNull();
    expect(bulkCreateResource).not.toHaveBeenCalled();
  });

  it('requires a fresh file selection after an uncertain network result', async () => {
    vi.mocked(bulkCreateResource).mockRejectedValue(new Error('Connection lost'));
    render(<ResourceImportPanel meta={meta} onImported={vi.fn()} />);
    upload('id,label\na,Alpha\n');
    await screen.findByRole('table', { name: 'Import preview' });
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 row' }));
    await screen.findByText(/Refresh the table to check for saved rows before trying again/);
    expect(screen.getByRole('button', { name: 'Import 0 rows' }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('keeps the preview and row error after a definite 400 rollback', async () => {
    vi.mocked(bulkCreateResource).mockResolvedValue({
      ok: false,
      status: 400,
      error: 'row 2: a row with that key already exists',
    });
    render(<ResourceImportPanel meta={meta} onImported={vi.fn()} />);
    upload('id,label\na,Alpha\nb,Beta\n');
    await screen.findByRole('table', { name: 'Import preview' });
    fireEvent.click(screen.getByRole('button', { name: 'Import 2 rows' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'row 2: a row with that key already exists',
    );
    expect(screen.getByRole('table', { name: 'Import preview' })).toBeTruthy();
    expect(screen.queryByText(/Refresh the table to check/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Import 2 rows' }).hasAttribute('disabled')).toBe(
      true,
    );
    upload('id,label\na-corrected,Alpha\nb-corrected,Beta\n');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Import 2 rows' }).hasAttribute('disabled')).toBe(
        false,
      ),
    );
  });

  it('treats a 500 response as an uncertain import outcome', async () => {
    vi.mocked(bulkCreateResource).mockResolvedValue({
      ok: false,
      status: 500,
      error: 'Server unavailable',
    });
    render(<ResourceImportPanel meta={meta} onImported={vi.fn()} />);
    upload('id,label\na,Alpha\n');
    await screen.findByRole('table', { name: 'Import preview' });
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 row' }));
    await screen.findByText(/Refresh the table to check for saved rows before trying again/);
    expect(screen.queryByRole('table', { name: 'Import preview' })).toBeNull();
  });

  it('treats an incomplete success response as uncertain', async () => {
    vi.mocked(bulkCreateResource).mockResolvedValue({
      ok: true,
      status: 201,
      data: { created: 0 },
    });
    render(<ResourceImportPanel meta={meta} onImported={vi.fn()} />);
    upload('id,label\na,Alpha\n');
    await screen.findByRole('table', { name: 'Import preview' });
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 row' }));
    await screen.findByText(/Refresh the table to check for saved rows before trying again/);
    expect(screen.queryByRole('table', { name: 'Import preview' })).toBeNull();
  });
});
