import type { RefObject } from 'react';
import { ArchiveIcon, LibraryIcon, PlusIcon } from 'lucide-react';
import { RESOURCE_LANES, type ResourceLaneId } from './freeResources';
import { formatCount } from './format';
import type { ResourceSync } from './resourceDraft';
import { useSlashFocus } from './viewerHooks';

/** Search and shelf filters above the resource library; stays in reach while the shelves scroll. */
export function StudioResourcesToolbar({
  query,
  onQueryChange,
  lane,
  onLaneChange,
  workingCount,
  githubOnly,
  githubCount,
  onToggleGithub,
  showArchived,
  archivedCount,
  onToggleArchived,
  searchRef,
}: {
  query: string;
  onQueryChange: (next: string) => void;
  lane: ResourceLaneId | 'all';
  onLaneChange: (next: ResourceLaneId | 'all') => void;
  workingCount: number;
  githubOnly: boolean;
  githubCount: number;
  onToggleGithub: () => void;
  showArchived: boolean;
  archivedCount: number;
  onToggleArchived: () => void;
  searchRef: RefObject<HTMLInputElement | null>;
}) {
  useSlashFocus(searchRef);
  return (
    <div className="yt-library-toolbar">
      <label className="yt-library-search">
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search names, notes, or licenses"
          aria-label="Search free resources"
          aria-keyshortcuts="/"
        />
        {query ? null : <kbd aria-hidden="true">/</kbd>}
      </label>
      <div className="yt-library-filters" role="group" aria-label="Resource shelves">
        <button
          tabIndex={0}
          type="button"
          className={`yt-library-filter ${lane === 'all' ? 'is-active' : ''}`}
          aria-pressed={lane === 'all'}
          onClick={() => onLaneChange('all')}
        >
          All
          <small>{formatCount(workingCount)}</small>
        </button>
        {RESOURCE_LANES.map((item) => (
          <button
            tabIndex={0}
            key={item.id}
            type="button"
            className={`yt-library-filter ${lane === item.id ? 'is-active' : ''}`}
            aria-pressed={lane === item.id}
            onClick={() => onLaneChange(item.id)}
            data-testid={`yt-resources-filter-${item.id}`}
          >
            {item.label}
          </button>
        ))}
        <button
          tabIndex={0}
          type="button"
          className={`yt-library-filter yt-library-filter-github ${githubOnly ? 'is-active' : ''}`}
          aria-pressed={githubOnly}
          onClick={onToggleGithub}
          data-testid="yt-resources-filter-github"
        >
          GitHub
          <small>{formatCount(githubCount)}</small>
        </button>
        {archivedCount > 0 || showArchived ? (
          <button
            tabIndex={0}
            type="button"
            className={`yt-library-filter ${showArchived ? 'is-active' : ''}`}
            aria-pressed={showArchived}
            onClick={onToggleArchived}
            data-testid="yt-resources-filter-archived"
          >
            <ArchiveIcon size={12} aria-hidden="true" />
            Archived
            <small>{formatCount(archivedCount)}</small>
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** The library's title, where its links are saved, and the add action. */
export function StudioResourcesMast({
  member,
  sync,
  syncLabel,
  onAdd,
  headingRef,
}: {
  member: boolean;
  sync: ResourceSync;
  syncLabel: string;
  onAdd: () => void;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  return (
    <header className="yt-library-mast">
      <div>
        <p className="yt-library-kicker">
          <LibraryIcon size={14} aria-hidden="true" />
          {member ? 'Private workspace' : 'Production library'}
        </p>
        <h2 ref={headingRef} tabIndex={-1}>
          Free resources
        </h2>
        <p className="yt-library-dek">
          Links for the whole video: ideas, the script, recording, the edit, images, footage, sound,
          and the cleanup after the cut. Each card says what is free and what the license asks for.
          Confirm the current terms on the site before you publish.
        </p>
      </div>
      <div className="yt-library-mast-side">
        <p className="yt-library-sync" data-testid="yt-resources-sync" data-sync={sync}>
          {syncLabel}
        </p>
        <button
          tabIndex={0}
          type="button"
          className="yt-btn yt-btn-accent"
          onClick={onAdd}
          aria-keyshortcuts="n"
          title="Add a link (N)"
          data-testid="yt-resources-add"
        >
          <PlusIcon size={14} aria-hidden="true" />
          Add a link
        </button>
      </div>
    </header>
  );
}
