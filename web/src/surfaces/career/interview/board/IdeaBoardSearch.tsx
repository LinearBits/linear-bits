import { useId, useState, type RefObject } from 'react';
import { SearchIcon } from 'lucide-react';
import type { IdeaNote } from './ideaBoardDocument';
import { nodeKind } from './ideaNodeKinds';
import { isImeComposing } from '@/lib/utils/keyboard';

/**
 * The action bar's find field: a jump palette over every page. ↓/↑ walk the
 * hits, Enter or a click goes to the card, Esc clears.
 */
export function IdeaBoardSearch({
  query,
  onQueryChange,
  hits,
  onPick,
  pageTitleOf,
  hideRoomNames = false,
  inputRef,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  hits: readonly IdeaNote[];
  onPick: (note: IdeaNote) => void;
  /** The page a hit lives on, when it is not the one on screen. */
  pageTitleOf: (note: IdeaNote) => string | null;
  /** A candidate under hidden hints: a memory room's name can give its pattern away. */
  hideRoomNames?: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const [index, setIndex] = useState(0);
  const active = Math.min(index, hits.length - 1);
  const listId = useId();
  const open = !!query.trim();
  const optionId = (position: number) => `${listId}-${position}`;
  return (
    <div className="idea-board__search-wrap" data-keep="">
      <label className="idea-board__search">
        <SearchIcon size={14} />
        <input
          id="idea-board-find-card"
          name="find-card"
          ref={inputRef}
          value={query}
          onChange={(event) => {
            onQueryChange(event.target.value);
            setIndex(0);
          }}
          onKeyDown={(event) => {
            if (isImeComposing(event)) return;
            if (event.key === 'Escape') {
              event.preventDefault();
              onQueryChange('');
              event.currentTarget.blur();
              return;
            }
            if (!hits.length) return;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              const delta = event.key === 'ArrowDown' ? 1 : -1;
              setIndex((current) => (current + delta + hits.length) % hits.length);
            } else if (event.key === 'Enter') {
              event.preventDefault();
              const hit = hits[active];
              if (hit) onPick(hit);
            }
          }}
          placeholder="Find a card"
          aria-label="Find a card"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        />
      </label>
      {open ? (
        <div
          id={listId}
          className="idea-board__search-results"
          role="listbox"
          aria-label="Matching cards"
        >
          {hits.map((note, position) => {
            const page = pageTitleOf(note);
            return (
              <button
                key={note.id}
                id={optionId(position)}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={position === active}
                data-active={position === active || undefined}
                onMouseEnter={() => setIndex(position)}
                onClick={() => onPick(note)}
              >
                <strong>
                  {hideRoomNames && note.kind === 'room'
                    ? 'Memory room'
                    : note.title || 'Untitled card'}
                </strong>
                <small>
                  {nodeKind(note.kind).label} · {note.status}
                  {page ? ` · ${page}` : ''}
                </small>
              </button>
            );
          })}
          {!hits.length ? <span role="status">No matching cards</span> : null}
        </div>
      ) : null}
    </div>
  );
}
