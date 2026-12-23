import { ArchiveIcon, ArchiveRestoreIcon, ExternalLinkIcon } from 'lucide-react';
import { isGithubResource, type FreeResource } from './freeResources';
import { formatCount } from './format';
import { isArchivedDocument } from './memberCreativeDocuments';
import { safeResourceUrl } from './resourceLibrary';

const SOURCE_LABEL = { github: 'GitHub', gitlab: 'Source', other: 'Source' } as const;

/** One link in the resource library, with its license note and owner actions. */
function StudioResourceCard({
  resource,
  laneLabel,
  canArchive,
  canRemove,
  archiving,
  removing,
  confirmingRemove,
  onEdit,
  onToggleArchived,
  onAskRemove,
  onRemove,
}: {
  resource: FreeResource;
  laneLabel: string;
  canArchive: boolean;
  canRemove: boolean;
  archiving: boolean;
  removing: boolean;
  confirmingRemove: boolean;
  onEdit: () => void;
  onToggleArchived: () => void;
  onAskRemove: () => void;
  onRemove: () => void;
}) {
  const source = resource.source;
  const safeUrl = safeResourceUrl(resource.url);
  const safeSourceUrl = safeResourceUrl(source?.url);
  const showSource = Boolean(source && safeSourceUrl && safeSourceUrl !== safeUrl);
  const archived = isArchivedDocument(resource);
  return (
    <article className="yt-library-card" data-testid={`yt-resource-${resource.id}`}>
      <div className="yt-library-card-top">
        <span className="yt-chip">{laneLabel}</span>
        {isGithubResource(resource) ? <span className="yt-chip">GitHub</span> : null}
        {resource.id.startsWith('local-') ? <span className="yt-chip">This browser</span> : null}
      </div>
      <h4>
        {safeUrl ? (
          <a href={safeUrl} target="_blank" rel="noopener noreferrer">
            {resource.name}
            <ExternalLinkIcon size={12} aria-hidden="true" />
          </a>
        ) : (
          <span>{resource.name}</span>
        )}
      </h4>
      {resource.summary ? <p>{resource.summary}</p> : null}
      {resource.license ? <p className="yt-library-license">{resource.license}</p> : null}
      <div className="yt-library-card-actions">
        {showSource && source && safeSourceUrl ? (
          <a
            href={safeSourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${SOURCE_LABEL[source.forge]} for ${resource.name}`}
          >
            {SOURCE_LABEL[source.forge]}
          </a>
        ) : (
          <span />
        )}
        <button
          tabIndex={0}
          type="button"
          className="yt-btn yt-btn-ghost yt-btn-sm"
          onClick={onEdit}
        >
          Edit
        </button>
        {canArchive ? (
          <button
            tabIndex={archiving ? -1 : 0}
            type="button"
            className="yt-btn yt-btn-ghost yt-btn-sm"
            disabled={archiving}
            onClick={onToggleArchived}
            aria-label={`${archived ? 'Restore' : 'Archive'} ${resource.name}`}
            aria-busy={archiving}
            title={archived ? 'Restore from the archive' : 'Archive for reference'}
            data-testid={`archive-resource-${resource.id}`}
          >
            {archived ? (
              <ArchiveRestoreIcon size={13} aria-hidden="true" />
            ) : (
              <ArchiveIcon size={13} aria-hidden="true" />
            )}
          </button>
        ) : null}
        {canRemove ? (
          confirmingRemove ? (
            <button
              tabIndex={removing ? -1 : 0}
              type="button"
              className="yt-btn yt-btn-sm yt-library-remove"
              disabled={removing}
              aria-busy={removing}
              onClick={onRemove}
            >
              {removing ? 'Removing…' : 'Remove this link'}
            </button>
          ) : (
            <button
              tabIndex={0}
              type="button"
              className="yt-btn yt-btn-ghost yt-btn-sm"
              onClick={onAskRemove}
            >
              Remove
            </button>
          )
        ) : null}
      </div>
    </article>
  );
}

type Shelf = Readonly<{ id: string; label: string; rows: readonly FreeResource[] }>;

/** The library's links shelved by lane, or what to do when a filter leaves none. */
export function StudioResourceShelves({
  shelves,
  emptyMessage,
  onShowAll,
  canArchive,
  canRemove,
  archivingIds,
  removingId,
  confirmRemoveId,
  onEdit,
  onToggleArchived,
  onAskRemove,
  onRemove,
}: {
  shelves: readonly Shelf[];
  emptyMessage: string;
  onShowAll: (() => void) | null;
  canArchive: (resource: FreeResource) => boolean;
  canRemove: (resource: FreeResource) => boolean;
  archivingIds: ReadonlySet<string>;
  removingId: string | null;
  confirmRemoveId: string | null;
  onEdit: (resource: FreeResource) => void;
  onToggleArchived: (resource: FreeResource) => void;
  onAskRemove: (resource: FreeResource) => void;
  onRemove: (resource: FreeResource) => void;
}) {
  if (shelves.length === 0) {
    return (
      <div className="yt-library-empty" role="status">
        <p>{emptyMessage}</p>
        {onShowAll ? (
          <button
            tabIndex={0}
            type="button"
            className="yt-btn yt-btn-secondary yt-btn-sm"
            onClick={onShowAll}
          >
            Show every link
          </button>
        ) : null}
      </div>
    );
  }
  return shelves.map((shelf) => (
    <section key={shelf.id} className="yt-library-section" aria-label={shelf.label}>
      <h3>
        {shelf.label}
        <span>{formatCount(shelf.rows.length)}</span>
      </h3>
      <div className="yt-library-grid">
        {shelf.rows.map((resource) => (
          <StudioResourceCard
            key={resource.id}
            resource={resource}
            laneLabel={shelf.label}
            canArchive={canArchive(resource)}
            canRemove={canRemove(resource)}
            archiving={archivingIds.has(resource.id)}
            removing={removingId === resource.id}
            confirmingRemove={confirmRemoveId === resource.id}
            onEdit={() => onEdit(resource)}
            onToggleArchived={() => onToggleArchived(resource)}
            onAskRemove={() => onAskRemove(resource)}
            onRemove={() => onRemove(resource)}
          />
        ))}
      </div>
    </section>
  ));
}
