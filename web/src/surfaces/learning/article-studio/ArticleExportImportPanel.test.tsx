/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ArticleExportImportPanel } from './ArticleExportImportPanel';
import type { Article } from './types';

vi.mock('./articleDrafts', () => ({
  exportArticleCatalogJson: () => '{}',
  exportArticleMarkdown: () => '# Existing article',
}));

const article = { seriesId: 'spatial-mind', part: 1, slug: 'demo' } as Article;

describe('ArticleExportImportPanel', () => {
  it('loads a chosen Markdown file for review before applying it to the composer', async () => {
    const onImportMarkdown = vi.fn();
    render(<ArticleExportImportPanel article={article} onImportMarkdown={onImportMarkdown} />);
    const source = '---\ntitle: Example\n---\n\n## Main idea\n';
    const file = new File([source], 'example.md', { type: 'text/markdown' });

    fireEvent.change(screen.getByLabelText('Choose Markdown file to import'), {
      target: { files: [file] },
    });

    await waitFor(() =>
      expect((screen.getByLabelText('Markdown to import') as HTMLTextAreaElement).value).toBe(
        source,
      ),
    );
    expect(screen.getByText('example.md')).toBeTruthy();
    expect(onImportMarkdown).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Import Markdown into Editor' }));
    expect(onImportMarkdown).toHaveBeenCalledWith(source);
  });

  it('loads a dropped file and rejects multiple or unsupported files', async () => {
    render(<ArticleExportImportPanel article={article} onImportMarkdown={vi.fn()} />);
    const target = screen.getByText('Choose or drop a .md file').closest('label')!;
    const markdown = new File(['# Imported'], 'one.markdown', { type: 'text/markdown' });

    fireEvent.drop(target, { dataTransfer: { files: [markdown] } });
    await waitFor(() =>
      expect((screen.getByLabelText('Markdown to import') as HTMLTextAreaElement).value).toBe(
        '# Imported',
      ),
    );

    fireEvent.drop(target, { dataTransfer: { files: [markdown, markdown] } });
    expect(screen.getByRole('alert').textContent).toContain('one Markdown file at a time');
    fireEvent.drop(target, { dataTransfer: { files: [new File(['x'], 'wrong.txt')] } });
    expect(screen.getByRole('alert').textContent).toContain('.md or .markdown');
    expect((screen.getByLabelText('Markdown to import') as HTMLTextAreaElement).value).toBe(
      '# Imported',
    );
    expect(
      screen.getByRole('button', { name: 'Import Markdown into Editor' }).hasAttribute('disabled'),
    ).toBe(true);
    fireEvent.change(screen.getByLabelText('Markdown to import'), {
      target: { value: '# Corrected' },
    });
    expect(
      screen.getByRole('button', { name: 'Import Markdown into Editor' }).hasAttribute('disabled'),
    ).toBe(false);
  });

  it('does not apply a stale file read after a newer file is rejected', async () => {
    render(<ArticleExportImportPanel article={article} onImportMarkdown={vi.fn()} />);
    let finishRead!: (value: string) => void;
    const slow = new File(['# Stale'], 'slow.md', { type: 'text/markdown' });
    Object.defineProperty(slow, 'text', {
      value: () =>
        new Promise<string>((resolve) => {
          finishRead = resolve;
        }),
    });
    fireEvent.change(screen.getByLabelText('Choose Markdown file to import'), {
      target: { files: [slow] },
    });
    const target = screen.getByText('Reading Markdown…').closest('label')!;
    fireEvent.drop(target, { dataTransfer: { files: [new File(['x'], 'wrong.txt')] } });
    await act(async () => finishRead('# Stale'));

    expect(screen.getByRole('alert').textContent).toContain('.md or .markdown');
    expect((screen.getByLabelText('Markdown to import') as HTMLTextAreaElement).value).toBe('');
  });

  it('keeps the Markdown for another try when the composer declines the import', () => {
    const onImportMarkdown = vi.fn(() => false);
    render(<ArticleExportImportPanel article={article} onImportMarkdown={onImportMarkdown} />);
    fireEvent.change(screen.getByLabelText('Markdown to import'), {
      target: { value: '# Not yet' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Import Markdown into Editor' }));
    expect(onImportMarkdown).toHaveBeenCalledWith('# Not yet');
    expect((screen.getByLabelText('Markdown to import') as HTMLTextAreaElement).value).toBe(
      '# Not yet',
    );
  });
});
