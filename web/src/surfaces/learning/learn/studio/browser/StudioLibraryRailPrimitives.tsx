import { useId, type ReactNode } from 'react';
import { SearchIcon as SearchIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { LibraryFilterGlyph, type LibraryGlyphId } from './LibraryFilterGlyph';

/** Shown, not spoken in the name: the control points at it with `aria-describedby`. */
export function RailCount({ n, id }: { n: number | undefined; id?: string | undefined }) {
  if (n == null) return null;
  return (
    <span id={id} className={cn('studio-gallery-facet__n', n === 0 && 'is-zero')} aria-hidden>
      {n}
    </span>
  );
}

export function RailOption({
  pressed,
  onClick,
  mark,
  count,
  tone,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  /** A filter glyph id, or any mark (a logo) drawn in its place. */
  mark: LibraryGlyphId | ReactNode;
  count?: number | undefined;
  tone?: 'solved' | 'attempted' | undefined;
  children: ReactNode;
}) {
  const countId = useId();
  return (
    <button
      tabIndex={0}
      type="button"
      className={cn('studio-gallery-rail__option', tone && `is-${tone}`)}
      data-empty={count === 0 ? 'true' : undefined}
      aria-pressed={pressed}
      aria-describedby={count == null ? undefined : countId}
      onClick={onClick}
    >
      {typeof mark === 'string' ? (
        <LibraryFilterGlyph id={mark as LibraryGlyphId} className="studio-gallery-rail__mark" />
      ) : (
        mark
      )}
      <span className="studio-gallery-rail__option-label">{children}</span>
      <RailCount n={count} id={countId} />
    </button>
  );
}

export function RailSection({
  title,
  glyph,
  action,
  children,
}: {
  title: string;
  glyph: LibraryGlyphId;
  action?: ReactNode;
  children: (labelId: string) => ReactNode;
}) {
  const labelId = useId();
  return (
    <section className="studio-gallery-rail__section">
      <div className="studio-gallery-rail__section-head">
        <h2 id={labelId} className="studio-gallery-rail__label">
          <LibraryFilterGlyph id={glyph} className="studio-gallery-rail__label-glyph" />
          {title}
        </h2>
        {action}
      </div>
      {children(labelId)}
    </section>
  );
}

export function RailFindBox({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const inputId = useId();
  return (
    <div className="studio-gallery-rail__find">
      <SearchIcon className="studio-gallery-rail__find-icon" aria-hidden />
      <input
        id={inputId}
        name={label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // Not every browser empties a search field on Escape; do it here, and
          // claim the key so the phone sheet stays open until a second press.
          if (event.key !== 'Escape' || !value) return;
          event.preventDefault();
          onChange('');
        }}
        placeholder={label}
        aria-label={label}
      />
      {value ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => onChange('')}
          aria-label={`Clear ${label.toLowerCase()}`}
          className="studio-gallery-rail__find-clear"
        >
          <XIcon className="h-3 w-3" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
