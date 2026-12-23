import { useMemo, useRef, useState } from 'react';
import { CheckIcon, CopyIcon, DownloadIcon, UploadIcon } from 'lucide-react';
import { useKeyedCopyFeedback } from '@/hooks/useCopyFeedback';
import { downloadBlob } from '@/lib/utils/downloadBlob';
import { BUTTON_SMALL, GOOD_CHIP, PANEL, PANEL_HINT, PRIMARY_BUTTON_SMALL } from './composerStyles';
import { exportArticleCatalogJson, exportArticleMarkdown } from './articleDrafts';
import type { Article } from './types';

const MAX_MARKDOWN_BYTES = 1024 * 1024;

function downloadTextFile(filename: string, content: string, mimeType: string) {
  if (typeof window === 'undefined' || typeof Blob === 'undefined') return;
  downloadBlob(filename, new Blob([content], { type: mimeType }));
}

export function ArticleExportImportPanel({
  article,
  onImportMarkdown,
}: {
  article: Article;
  /** Returns false when the writer declined the import; the source then stays for another try. */
  onImportMarkdown: (markdown: string) => boolean | void | Promise<boolean | void>;
}) {
  const { copiedKey: copiedTarget, copy: copyTarget } = useKeyedCopyFeedback<'md' | 'json'>(1800);
  const [importText, setImportText] = useState('');
  const [importFilename, setImportFilename] = useState('');
  const [importError, setImportError] = useState('');
  const [readingFile, setReadingFile] = useState(false);
  const fileRequest = useRef(0);

  const markdownSource = useMemo(() => exportArticleMarkdown(article), [article]);
  const catalogJsonSource = useMemo(() => exportArticleCatalogJson(article), [article]);

  const handleCopy = (target: 'md' | 'json', content: string) => {
    void copyTarget(target, content);
  };

  const loadMarkdownFile = async (files: FileList | null) => {
    if (!files?.length) return;
    const request = ++fileRequest.current;
    setImportError('');
    setImportFilename('');
    setReadingFile(false);
    if (files.length !== 1) {
      setImportError('Choose one Markdown file at a time.');
      return;
    }
    const file = files[0];
    if (!file) {
      setImportError('Choose a Markdown file.');
      return;
    }
    if (!/\.(?:md|markdown)$/i.test(file.name)) {
      setImportError('Choose a .md or .markdown file.');
      return;
    }
    if (file.size > MAX_MARKDOWN_BYTES) {
      setImportError('Markdown files must be 1 MB or smaller.');
      return;
    }
    setReadingFile(true);
    try {
      const source = await file.text();
      if (request !== fileRequest.current) return;
      if (!source.trim()) throw new Error('The Markdown file is empty.');
      setImportText(source);
      setImportFilename(file.name);
    } catch (error) {
      if (request !== fileRequest.current) return;
      setImportError(error instanceof Error ? error.message : 'Could not read the Markdown file.');
    } finally {
      if (request === fileRequest.current) setReadingFile(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className={`${PANEL} flex min-w-0 flex-col gap-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">
              Markdown Source (<code>content/articles/{article.seriesId}/</code>)
            </h2>
            <div className="flex items-center gap-2">
              <button
                tabIndex={0}
                type="button"
                aria-label="Copy Markdown"
                onClick={() => handleCopy('md', markdownSource)}
                className={BUTTON_SMALL}
              >
                {copiedTarget === 'md' ? (
                  <CheckIcon size={13} aria-hidden="true" />
                ) : (
                  <CopyIcon size={13} aria-hidden="true" />
                )}
                {copiedTarget === 'md' ? 'Copied' : 'Copy .md'}
              </button>
              <button
                tabIndex={0}
                type="button"
                aria-label="Download Markdown"
                onClick={() =>
                  downloadTextFile(
                    `${String(article.part).padStart(2, '0')}-${article.slug}.md`,
                    markdownSource,
                    'text/markdown;charset=utf-8',
                  )
                }
                className={GOOD_CHIP}
              >
                <DownloadIcon size={13} aria-hidden="true" />
                Download .md
              </button>
            </div>
          </div>
          <textarea
            aria-label="Exported Markdown"
            readOnly
            rows={20}
            value={markdownSource}
            className="w-full rounded-xl border border-edge bg-bg p-3 font-mono text-xs text-ink"
          />
        </section>

        <section className={`${PANEL} flex min-w-0 flex-col gap-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">
              Catalog JSON Bundle (<code>article-arcs.json</code> +{' '}
              <code>article-visuals.json</code>)
            </h2>
            <div className="flex items-center gap-2">
              <button
                tabIndex={0}
                type="button"
                aria-label="Copy Catalog JSON"
                onClick={() => handleCopy('json', catalogJsonSource)}
                className={BUTTON_SMALL}
              >
                {copiedTarget === 'json' ? (
                  <CheckIcon size={13} aria-hidden="true" />
                ) : (
                  <CopyIcon size={13} aria-hidden="true" />
                )}
                {copiedTarget === 'json' ? 'Copied' : 'Copy .json'}
              </button>
              <button
                tabIndex={0}
                type="button"
                aria-label="Download Catalog JSON"
                onClick={() =>
                  downloadTextFile(
                    `${article.slug}-catalog-bundle.json`,
                    catalogJsonSource,
                    'application/json;charset=utf-8',
                  )
                }
                className={GOOD_CHIP}
              >
                <DownloadIcon size={13} aria-hidden="true" />
                Download .json
              </button>
            </div>
          </div>
          <textarea
            aria-label="Exported Catalog JSON"
            readOnly
            rows={20}
            value={catalogJsonSource}
            className="w-full rounded-xl border border-edge bg-bg p-3 font-mono text-xs text-ink"
          />
        </section>
      </div>

      <section className={`${PANEL} flex min-w-0 flex-col gap-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-ink">Import Markdown into Block Editor</h2>
            <p className={PANEL_HINT}>
              Choose, drop, or paste an existing <code>content/articles/</code> Markdown file (with
              front matter, <code>:::callout</code> blocks, and <code>### Sources</code>) to load it
              into the composer.
            </p>
          </div>
          <button
            tabIndex={0}
            type="button"
            disabled={!importText.trim() || readingFile || Boolean(importError)}
            onClick={() => {
              void Promise.resolve(onImportMarkdown(importText)).then((result) => {
                if (result === false) return;
                setImportText('');
                setImportFilename('');
              });
            }}
            className={PRIMARY_BUTTON_SMALL}
          >
            <UploadIcon size={13} aria-hidden="true" />
            Import Markdown into Editor
          </button>
        </div>
        <label
          className="flex min-h-16 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-edge2 p-3 text-center text-xs text-ink2 hover:border-good focus-within:border-accent"
          onDragOver={(event) => {
            if (Array.from(event.dataTransfer.types).includes('Files')) event.preventDefault();
          }}
          onDrop={(event) => {
            if (!event.dataTransfer.files.length) return;
            event.preventDefault();
            void loadMarkdownFile(event.dataTransfer.files);
          }}
        >
          <UploadIcon size={14} aria-hidden="true" />
          {readingFile ? 'Reading Markdown…' : importFilename || 'Choose or drop a .md file'}
          <input
            type="file"
            accept=".md,.markdown,text/markdown"
            className="sr-only"
            aria-label="Choose Markdown file to import"
            onChange={(event) => {
              const files = event.target.files;
              void loadMarkdownFile(files);
              event.target.value = '';
            }}
          />
        </label>
        {importError ? (
          <p role="alert" className="text-xs text-bad">
            {importError}
          </p>
        ) : null}
        <textarea
          aria-label="Markdown to import"
          rows={6}
          value={importText}
          onChange={(e) => {
            setImportText(e.target.value);
            setImportFilename('');
            setImportError('');
          }}
          placeholder="---\nseries: spatial-mind\npart: 1\ntitle: '...'\n---"
          className="w-full rounded-xl border border-edge bg-bg p-3 font-mono text-xs text-ink"
        />
      </section>
    </div>
  );
}
