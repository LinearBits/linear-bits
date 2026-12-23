import { NotebookPenIcon, SearchIcon } from 'lucide-react';
import { difficultyTint } from '@/content/difficultyTint';
import { isImeComposing } from '@/lib/utils/keyboard';
import { ProblemSaveButton } from '@/surfaces/learning/learn/marks/ProblemSaveButton';
import { ProblemTagChips } from '@/surfaces/learning/learn/marks/ProblemTagChips';
import { ProblemTagsButton } from '@/surfaces/learning/learn/marks/ProblemTagsButton';
import { markTitle, type MarkRow, type ScratchMarks } from './useScratchMarks';

export function ScratchMarkRows({
  rows,
  onOpen,
  onJumpToNote,
}: {
  rows: readonly MarkRow[];
  onOpen: (id: string) => void;
  onJumpToNote: (title: string) => void;
}) {
  return (
    <ul className="scratch-page__rows">
      {rows.map((row) => (
        <li key={row.item.id} className="scratch-page__row">
          <button
            tabIndex={0}
            type="button"
            className="scratch-page__row-open"
            onClick={() => onOpen(row.item.id)}
          >
            <span className="scratch-page__row-title">{markTitle(row.item)}</span>
            {row.topic ? <span className="scratch-page__row-topic">{row.topic}</span> : null}
          </button>
          <span className="scratch-page__row-meta">
            {row.item.difficulty ? (
              <span
                className="scratch-page__row-diff"
                style={{ color: difficultyTint(row.item.difficulty, 'var(--scr-ink3)') }}
              >
                {row.item.difficulty}
              </span>
            ) : null}
            {row.hasNote ? (
              <button
                tabIndex={0}
                type="button"
                className="scratch-page__row-note"
                aria-label={`Jump to your note for ${markTitle(row.item)}`}
                onClick={() => onJumpToNote(markTitle(row.item))}
              >
                <NotebookPenIcon aria-hidden="true" /> note
              </button>
            ) : null}
            <ProblemTagChips itemId={row.item.id} max={3} />
            <ProblemTagsButton itemId={row.item.id} />
            <ProblemSaveButton itemId={row.item.id} variant="row" />
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The search and sort both marks views share. Escape clears the search, then
 * the tag filter; Enter opens the one problem the view still lists.
 */
export function ScratchMarksToolbar({
  marks,
  label,
  visible,
  onOpen,
}: {
  marks: ScratchMarks;
  label: string;
  /** The rows the view shows now — Enter opens the only one. */
  visible: readonly MarkRow[];
  onOpen: (id: string) => void;
}) {
  const { query, setQuery, filter, setFilter, sort, setSort } = marks;
  return (
    <div className="scratch-page__toolbar">
      <label className="scratch-page__search-field">
        <SearchIcon aria-hidden="true" />
        <input
          type="search"
          className="scratch-page__search"
          aria-label={label}
          placeholder="Search by title or tag"
          data-scratch-search="view"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              if (query) {
                event.stopPropagation();
                setQuery('');
              } else if (filter !== 'all') {
                event.stopPropagation();
                setFilter('all');
              }
            } else if (event.key === 'Enter' && !isImeComposing(event)) {
              if (visible.length === 1) onOpen(visible[0]!.item.id);
            }
          }}
        />
        <kbd className="scratch-page__kbd" aria-hidden="true">
          /
        </kbd>
      </label>
      <div className="scratch-page__sort" role="group" aria-label="Sort problems">
        <button
          tabIndex={0}
          type="button"
          className="scratch-page__filter"
          aria-pressed={sort === 'recent'}
          onClick={() => setSort('recent')}
        >
          Recent
        </button>
        <button
          tabIndex={0}
          type="button"
          className="scratch-page__filter"
          aria-pressed={sort === 'title'}
          onClick={() => setSort('title')}
        >
          A–Z
        </button>
      </div>
    </div>
  );
}
