import { useState } from 'react';

export type StudioAIDraft = {
  title: string;
  subtitle: string;
  markdown: string;
  summary: string;
  invariant: string;
};

/** An AI article draft waiting to be saved into the catalog, copied, or dismissed. */
export function StudioAIDraftBanner({
  draft,
  saving,
  onSave,
  onDismiss,
}: {
  draft: StudioAIDraft;
  saving: boolean;
  onSave: () => void;
  onDismiss?: (() => void) | undefined;
}) {
  // The draft whose Markdown was last copied, and whether the clipboard took it.
  const [copy, setCopy] = useState<{ markdown: string; copied: boolean } | null>(null);
  const copyMarkdown = () => {
    const { markdown } = draft;
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(markdown))
      .then(
        () => setCopy({ markdown, copied: true }),
        () => setCopy({ markdown, copied: false }),
      );
  };
  return (
    <div className="yt-ai-article-draft-banner" data-testid="ai-article-draft-banner">
      <div className="yt-ai-draft-head">
        <div>
          <span className="yt-ai-source-pill">AI article draft</span>
          <strong>{draft.title}</strong>
        </div>
        <div className="yt-ai-draft-actions">
          <button
            type="button"
            className="yt-btn yt-btn-primary yt-btn-sm"
            disabled={saving}
            aria-busy={saving}
            onClick={onSave}
            data-testid="save-ai-draft-to-catalog-btn"
          >
            Save as Review Article &amp; Open Composer
          </button>
          <button
            type="button"
            className="yt-btn yt-btn-secondary yt-btn-sm"
            onClick={copyMarkdown}
            data-testid="copy-ai-draft-markdown-btn"
          >
            {copy?.markdown !== draft.markdown
              ? 'Copy Markdown'
              : copy.copied
                ? 'Markdown copied'
                : 'Copy failed: select the preview text'}
          </button>
          {onDismiss ? (
            <button type="button" className="yt-btn yt-btn-sm" onClick={onDismiss}>
              Dismiss
            </button>
          ) : null}
        </div>
      </div>
      <details className="yt-tool-details">
        <summary>Preview draft text</summary>
        <pre className="yt-ai-draft-pre">{draft.markdown}</pre>
      </details>
    </div>
  );
}
