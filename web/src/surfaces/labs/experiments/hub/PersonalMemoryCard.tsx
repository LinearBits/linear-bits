import type { ReactNode } from 'react';
import { PenLineIcon, Trash2Icon } from 'lucide-react';

/**
 * The learner-authored note card shared by every memory hub deck
 * (algorithm, memorize-array, data-structure). Presentational only — each hub
 * owns its note storage and passes the already-resolved title/body plus the
 * `data-*` attribute its own DOM queries and tests look for.
 */
export function PersonalMemoryCard({
  noteId,
  title,
  body,
  position,
  total,
  hint,
  cardAttr,
  cardId,
  subline,
  onEdit,
  onRemove,
}: {
  noteId: string;
  title: string;
  body: string;
  /** 1-based position in the deck. */
  position: number;
  total: number;
  /** Footer copy — each hub frames the "why keep this" prompt in its own words. */
  hint: ReactNode;
  /** Attribute name the host hub queries by, e.g. `data-memory-hub-card`. */
  cardAttr: string;
  /** Value for {@link cardAttr} — the deck card id, not the note id. */
  cardId: string;
  /** Optional "Linked to …" line under the body. */
  subline?: ReactNode;
  /** Omit to hide the Edit affordance (hubs without a note editor). */
  onEdit?: (noteId: string) => void;
  onRemove: (noteId: string) => void;
}) {
  const actions = (
    <>
      {onEdit ? (
        <button tabIndex={0} type="button" onClick={() => onEdit(noteId)}>
          <PenLineIcon size={15} /> Edit card
        </button>
      ) : null}
      <button tabIndex={0} type="button" onClick={() => onRemove(noteId)}>
        <Trash2Icon size={15} /> Remove card
      </button>
    </>
  );

  return (
    <article className="dp-hub-card dp-hub-card--note" {...{ [cardAttr]: cardId }}>
      <header className="dp-hub-card__header">
        <div>
          <span>
            {paddedIndex(position)} / {paddedIndex(total)}
          </span>
          <p>Personal memory</p>
        </div>
        <PenLineIcon size={21} aria-hidden="true" />
      </header>
      <div className="dp-hub-card__note-visual" aria-hidden="true">
        <i />
        <i />
        <i />
        <b>you</b>
      </div>
      <div className="dp-hub-card__note-copy">
        <span>Your custom memory card</span>
        <h2>{title}</h2>
        <p>{body}</p>
        {subline ? <small>{subline}</small> : null}
      </div>
      <footer className="dp-hub-card__note-footer">
        <p>{hint}</p>
        {/* Hubs with an editor group the pair; a lone Remove stays a direct child
            so the existing single-button footer layout is unchanged. */}
        {onEdit ? <div>{actions}</div> : actions}
      </footer>
    </article>
  );
}

/** Deck counters render as `01 / 12` — zero-padded to two digits. */
export function paddedIndex(value: number): string {
  return String(value).padStart(2, '0');
}
