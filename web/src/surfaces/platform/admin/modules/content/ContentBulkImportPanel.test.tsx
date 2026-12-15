/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { importContentRows } from '@linearbits/shared/api/contentApi';
import { ContentBulkImportPanel } from './ContentBulkImportPanel';
import { refreshAdminCatalog } from './contentSelection';

vi.mock('@linearbits/shared/api/contentApi', () => ({ importContentRows: vi.fn() }));
vi.mock('./contentSelection', () => ({ refreshAdminCatalog: vi.fn() }));

function upload(content: string) {
  const file = new File([content], 'content.csv', { type: 'text/csv' });
  Object.defineProperty(file, 'text', { value: async () => content });
  fireEvent.change(screen.getByLabelText('Content import file'), { target: { files: [file] } });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ContentBulkImportPanel', () => {
  it('previews new course, topic, and problem before one explicit write', async () => {
    vi.mocked(importContentRows).mockResolvedValue({ ok: true, status: 201, data: { created: 3 } });
    render(<ContentBulkImportPanel />);
    upload(
      'type,id,title,courseId,topicId\nproblem,p,Problem,c,t\ntopic,t,Topic,c,\ncourse,c,Course,,',
    );
    await screen.findByRole('table', { name: 'Content import preview' });
    expect(importContentRows).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Import 3 rows' }));
    await waitFor(() => expect(refreshAdminCatalog).toHaveBeenCalledOnce());
    expect(importContentRows).toHaveBeenCalledWith([
      { type: 'problem', id: 'p', title: 'Problem', courseId: 'c', topicId: 't' },
      { type: 'topic', id: 't', title: 'Topic', courseId: 'c' },
      { type: 'course', id: 'c', title: 'Course' },
    ]);
  });

  it('keeps a definite row error and requires a corrected file', async () => {
    vi.mocked(importContentRows).mockResolvedValue({
      ok: false,
      status: 409,
      error: 'row 2: id already exists',
    });
    render(<ContentBulkImportPanel />);
    upload('type,id,title\ncourse,c,Course');
    await screen.findByRole('table', { name: 'Content import preview' });
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 row' }));
    expect((await screen.findByRole('alert')).textContent).toContain('row 2: id already exists');
    expect(screen.getByRole('table', { name: 'Content import preview' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Import 1 row' }).hasAttribute('disabled')).toBe(
      true,
    );
    upload('type,id,title\ncourse,c2,Course');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Import 1 row' }).hasAttribute('disabled')).toBe(
        false,
      ),
    );
  });

  it('clears preview after a network result whose commit status is unknown', async () => {
    vi.mocked(importContentRows).mockResolvedValue({
      ok: false,
      status: 0,
      error: 'Connection lost',
    });
    render(<ContentBulkImportPanel />);
    upload('type,id,title\ncourse,c,Course');
    await screen.findByRole('table', { name: 'Content import preview' });
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 row' }));
    await screen.findByText(/Refresh the catalog to check for saved rows/);
    expect(screen.queryByRole('table', { name: 'Content import preview' })).toBeNull();
  });

  it('refuses multiple dropped files instead of taking the first', async () => {
    render(<ContentBulkImportPanel />);
    const target = screen.getByLabelText('Content import file').closest('label')!;
    fireEvent.drop(target, {
      dataTransfer: { files: [new File([''], 'one.csv'), new File([''], 'two.csv')] },
    });
    expect((await screen.findByRole('alert')).textContent).toBe('Choose one file at a time');
    expect(importContentRows).not.toHaveBeenCalled();
  });
});
