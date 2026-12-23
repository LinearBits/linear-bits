import { useEffect, useRef } from 'react';
import { requestAlert } from '@/lib/chrome/confirmDialogStore';
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  Edit3Icon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  FilePlus2Icon,
  FilmIcon,
  LayersIcon,
  PanelLeftOpenIcon,
  SparklesIcon,
  Trash2Icon,
  ZapIcon,
} from 'lucide-react';
import type { StudioArticleStatus } from './articleDrafts';
import {
  type StudioAIAction,
  type StudioArticleSummaryRecord,
  patchStudioArticleMetadata,
} from './articleStudioApi';
import { formatCount } from './format';
import { articleHref } from './shared';
import { SIMULATOR_STACK } from './simulatorStack';

/** The selected article's status, reach and actions, above its reader preview. */
export function StudioEditorialBar({
  record,
  articleCount,
  listOpen,
  onToggleList,
  onOpenStack,
  onEdit,
  onNewArticle,
  statusPending,
  onStatusChange,
  onToggleStaged,
  onToggleArchived,
  canDelete,
  onDelete,
  onCopilot,
}: {
  record: StudioArticleSummaryRecord;
  articleCount: number;
  listOpen: boolean;
  onToggleList: () => void;
  onOpenStack: () => void;
  onEdit: () => void;
  onNewArticle: () => void;
  statusPending: boolean;
  onStatusChange: (status: StudioArticleStatus) => void;
  onToggleStaged: () => void;
  onToggleArchived: () => void;
  canDelete: boolean;
  onDelete: () => void;
  onCopilot?: ((action: StudioAIAction) => void) | undefined;
}) {
  const articleOptionsRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeOptions = (event: PointerEvent) => {
      const menu = articleOptionsRef.current;
      if (menu && !menu.contains(event.target as Node)) menu.open = false;
    };
    document.addEventListener('pointerdown', closeOptions);
    return () => document.removeEventListener('pointerdown', closeOptions);
  }, []);

  return (
    <header className="yt-articles-editorial-bar">
      <div className="yt-editorial-bar-info">
        <span className={`yt-article-status-badge status-${record.status}`}>
          {record.status.toUpperCase()}
        </span>
        <strong>{record.title}</strong>
        {record.isArchived ? (
          <span className="yt-article-status-badge" data-testid="article-archived-badge">
            <ArchiveIcon size={11} aria-hidden="true" /> Archived
          </span>
        ) : null}
        <span
          className="yt-editorial-access-note"
          title={
            record.status === 'published'
              ? `Readers see it at ${articleHref(record.slug)}`
              : 'Readers cannot open it until it is published'
          }
        >
          {record.status === 'published' ? (
            <>
              <EyeIcon size={13} aria-hidden="true" /> Public
            </>
          ) : (
            <>
              <EyeOffIcon size={13} aria-hidden="true" /> Hidden from readers
            </>
          )}
        </span>
      </div>

      <div className="yt-editorial-bar-actions">
        <button
          tabIndex={0}
          type="button"
          className="yt-btn yt-btn-secondary yt-btn-sm"
          onClick={onToggleList}
          aria-expanded={listOpen}
          data-testid="toggle-article-list-btn"
        >
          <PanelLeftOpenIcon size={13} aria-hidden="true" /> Articles ({formatCount(articleCount)})
        </button>
        <button
          tabIndex={0}
          type="button"
          className="yt-btn yt-btn-secondary yt-btn-sm"
          onClick={onOpenStack}
          data-testid="open-simulator-stack-btn"
        >
          <LayersIcon size={13} aria-hidden="true" /> Simulator Stack (
          {formatCount(SIMULATOR_STACK.length)})
        </button>
        <button
          tabIndex={0}
          type="button"
          className="yt-btn yt-btn-accent yt-btn-sm"
          onClick={onEdit}
          data-testid="edit-studio-article-btn"
        >
          <Edit3Icon size={13} aria-hidden="true" /> Edit article
        </button>
        <details ref={articleOptionsRef} className="yt-article-options">
          <summary className="yt-btn yt-btn-secondary yt-btn-sm">Article options</summary>
          <div className="yt-article-options-content">
            <button
              tabIndex={0}
              type="button"
              className="yt-btn yt-btn-secondary yt-btn-sm"
              onClick={onNewArticle}
              aria-keyshortcuts="n"
              title="New article (N)"
              data-testid="new-studio-article-btn"
            >
              <FilePlus2Icon size={13} aria-hidden="true" /> New article
            </button>
            <div className="yt-status-segmented" role="group" aria-label="Set article status">
              {(['published', 'review', 'unpublished'] as const).map((st) => (
                <button
                  tabIndex={statusPending ? -1 : 0}
                  key={st}
                  type="button"
                  className={`yt-seg-btn ${record.status === st ? 'is-active' : ''}`}
                  disabled={statusPending}
                  aria-pressed={record.status === st}
                  onClick={() => onStatusChange(st)}
                >
                  {st === 'published' ? 'Published' : st === 'review' ? 'Review' : 'Unpublished'}
                </button>
              ))}
            </div>

            <button
              tabIndex={0}
              type="button"
              className={`yt-btn yt-btn-sm ${
                record.isStaged ? 'yt-btn-accent' : 'yt-btn-secondary'
              }`}
              onClick={onToggleStaged}
              data-testid="header-stage-article-btn"
            >
              <ZapIcon size={13} aria-hidden="true" />
              {record.isStaged ? 'In Current story' : 'Add to Current story'}
            </button>

            <button
              tabIndex={0}
              type="button"
              className="yt-btn yt-btn-secondary yt-btn-sm"
              onClick={onToggleArchived}
              title={
                record.isArchived
                  ? 'Restore to the working list'
                  : 'Hide from the working list; readers keep the published page'
              }
              data-testid="header-archive-article-btn"
            >
              {record.isArchived ? (
                <>
                  <ArchiveRestoreIcon size={13} aria-hidden="true" /> Restore
                </>
              ) : (
                <>
                  <ArchiveIcon size={13} aria-hidden="true" /> Archive
                </>
              )}
            </button>

            {record.versions && record.versions.length > 1 ? (
              <select
                className="yt-select yt-select-sm"
                value={record.activeVersionNumber}
                onChange={(e) => {
                  const nextVer = Number(e.target.value);
                  void patchStudioArticleMetadata(record.slug, {
                    activeVersionNumber: nextVer,
                  }).catch(
                    (error: unknown) =>
                      void requestAlert(
                        error instanceof Error ? error.message : 'Could not switch versions.',
                      ),
                  );
                }}
                aria-label="Active article version"
                data-testid="article-version-select"
              >
                {record.versions.map((ver) => (
                  <option key={ver.id || ver.versionNumber} value={ver.versionNumber}>
                    v{ver.versionNumber} · {ver.versionLabel || ver.title}
                  </option>
                ))}
              </select>
            ) : null}

            {canDelete ? (
              <button
                tabIndex={0}
                type="button"
                className="yt-btn yt-btn-ghost yt-btn-sm"
                onClick={onDelete}
                title="Delete custom article"
                aria-label={`Delete article ${record.title}`}
                data-testid="delete-studio-article-btn"
              >
                <Trash2Icon size={13} aria-hidden="true" />
                Delete
              </button>
            ) : null}

            {onCopilot ? (
              <>
                <button
                  tabIndex={0}
                  type="button"
                  className="yt-btn yt-btn-sm"
                  onClick={() => onCopilot('article_copilot')}
                  data-testid="article-openai-copilot-btn"
                >
                  <SparklesIcon size={13} aria-hidden="true" />
                  AI polish
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  className="yt-btn yt-btn-sm"
                  onClick={() => onCopilot('article_to_script')}
                  data-testid="article-to-script-btn"
                >
                  <FilmIcon size={13} aria-hidden="true" />
                  Make a script
                </button>
              </>
            ) : null}

            {record.status === 'published' ? (
              <a
                href={articleHref(record.slug)}
                target="_blank"
                rel="noopener noreferrer"
                className="yt-btn yt-btn-ghost yt-btn-sm"
              >
                <ExternalLinkIcon size={13} aria-hidden="true" />
                Open public page
              </a>
            ) : null}
          </div>
        </details>
      </div>
    </header>
  );
}
