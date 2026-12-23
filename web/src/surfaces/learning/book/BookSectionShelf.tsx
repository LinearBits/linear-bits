import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, SearchIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export type BookShelfSection = {
  id: string;
  label: string;
  detail?: string | undefined;
  controlsId?: string | undefined;
  wordCount?: number | undefined;
  completed?: boolean | undefined;
};

/** Calculates estimated reading time in whole minutes at standard wpm (default 200). */
export function estimateReadingTime(words: number, wpm = 200): number {
  if (!Number.isFinite(words) || words <= 0) return 0;
  return Math.max(1, Math.ceil(words / wpm));
}

/** Case-insensitive multi-token section filtering for quick jumping. */
export function filterSections(
  sections: readonly BookShelfSection[],
  query: string,
): readonly BookShelfSection[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return sections;
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  return sections.filter((s) => {
    const haystack = `${s.label} ${s.detail ?? ''}`.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

export type BookSectionShelfProps = {
  sections: readonly BookShelfSection[];
  ariaLabel: string;
  context?: string | undefined;
  resetKey?: string | undefined;
  className?: string | undefined;
  searchable?: boolean | undefined;
  onSectionChange?: ((section: BookShelfSection) => void) | undefined;
};

/** Compact, keyboard-first leaf navigation shared by lesson and problem books. */
export function BookSectionShelf(props: BookSectionShelfProps) {
  return <SectionChoices key={props.resetKey ?? props.sections[0]?.id} {...props} />;
}

function isNavigationKey(event: KeyboardEvent<HTMLElement>) {
  return (
    !event.defaultPrevented &&
    !event.nativeEvent.isComposing &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.shiftKey
  );
}

function SectionChoices({
  sections,
  ariaLabel,
  context,
  className,
  searchable,
  onSectionChange,
}: BookSectionShelfProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const displaySections = useMemo(
    () => (searchable ? filterSections(sections, searchQuery) : sections),
    [sections, searchable, searchQuery],
  );

  const [activeId, setActiveId] = useState(sections[0]?.id);
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());

  const pageNumbers = useMemo(
    () => new Map(sections.map((section, index) => [section.id, index + 1])),
    [sections],
  );
  const page = pageNumbers.get(activeId ?? '') ?? 1;
  const activeIndex = displaySections.findIndex((section) => section.id === sections[page - 1]?.id);
  const focusIndex = Math.max(0, activeIndex);
  const splitAt = Math.ceil(displaySections.length / 2);
  const leftSections = displaySections.slice(0, splitAt);
  const rightSections = displaySections.slice(splitAt);

  if (sections.length === 0) return null;

  const selectIndex = (index: number, focus = false) => {
    const next = displaySections[index];
    if (!next) return;
    setActiveId(next.id);
    onSectionChange?.(next);
    if (focus) {
      const button = buttonRefs.current.get(next.id);
      button?.focus({ preventScroll: true });
      button?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  };

  const clearSearch = () => {
    setSearchQuery('');
    searchRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!isNavigationKey(event)) return;
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    if (event.key === (rtl ? 'ArrowRight' : 'ArrowLeft') || event.key === 'ArrowUp') {
      event.preventDefault();
      if (activeIndex > 0) selectIndex(activeIndex - 1, true);
      return;
    }
    if (event.key === (rtl ? 'ArrowLeft' : 'ArrowRight') || event.key === 'ArrowDown') {
      event.preventDefault();
      if (activeIndex < displaySections.length - 1) selectIndex(activeIndex + 1, true);
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      if (activeIndex !== 0) selectIndex(0, true);
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      if (activeIndex < displaySections.length - 1) selectIndex(displaySections.length - 1, true);
    }
  };

  const renderSectionButton = (section: BookShelfSection, index: number): ReactNode => {
    const active = index === activeIndex;
    const estTime = section.wordCount ? estimateReadingTime(section.wordCount) : null;
    return (
      <button
        key={section.id}
        ref={(node) => {
          if (node) buttonRefs.current.set(section.id, node);
          else buttonRefs.current.delete(section.id);
        }}
        type="button"
        className={cn(
          'book-section-shelf__section transition-colors',
          active && 'book-section-shelf__section--active font-semibold',
        )}
        aria-current={active ? 'page' : undefined}
        aria-controls={section.controlsId}
        tabIndex={index === focusIndex ? 0 : -1}
        onClick={() => selectIndex(index, true)}
      >
        <span className="book-section-shelf__index" aria-hidden="true">
          {pageNumbers.get(section.id)}
        </span>
        <span className="book-section-shelf__copy">
          <strong>{section.label}</strong>
          {section.detail ? <small>{section.detail}</small> : null}
          {!section.detail && estTime ? <small>{estTime}m read</small> : null}
          {section.completed ? (
            <span
              className="book-section-shelf__completed ms-0.5 font-bold text-emerald-600 dark:text-emerald-400"
              aria-label="Completed"
              title="Completed"
            >
              ✓
            </span>
          ) : null}
        </span>
      </button>
    );
  };

  return (
    <nav className={cn('book-section-shelf nodrag nowheel', className)} aria-label={ariaLabel}>
      {searchable ? (
        <div className="book-section-shelf__search">
          <SearchIcon size={15} aria-hidden />
          <input
            ref={searchRef}
            type="text"
            enterKeyHint="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            onKeyDown={(event) => {
              if (!isNavigationKey(event)) return;
              if (event.key === 'Escape' && searchQuery) {
                event.preventDefault();
                event.stopPropagation();
                clearSearch();
              } else if (event.key === 'Enter' && displaySections.length) {
                event.preventDefault();
                selectIndex(focusIndex, true);
              }
            }}
            placeholder="Search sections…"
            aria-label="Search sections"
          />
          {searchQuery ? (
            <button
              tabIndex={0}
              type="button"
              onClick={clearSearch}
              aria-label="Clear section search"
            >
              <XIcon size={16} aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}
      <div
        className="book-section-shelf__choices"
        role="group"
        aria-label="Page choices"
        onKeyDown={onKeyDown}
      >
        <div className="book-section-shelf__leaf book-section-shelf__leaf--left">
          {context ? <span className="book-section-shelf__context">{context}</span> : null}
          <button
            tabIndex={0}
            type="button"
            className="book-section-shelf__step"
            aria-label="Previous page"
            disabled={activeIndex <= 0}
            onClick={() => selectIndex(activeIndex - 1, true)}
          >
            <ChevronLeftIcon size={11} strokeWidth={2.25} aria-hidden="true" />
          </button>
          <div className="book-section-shelf__sections">
            {leftSections.map((section, index) => renderSectionButton(section, index))}
          </div>
        </div>

        <div className="book-section-shelf__leaf book-section-shelf__leaf--right">
          <div className="book-section-shelf__sections">
            {rightSections.map((section, index) => renderSectionButton(section, index + splitAt))}
          </div>
          <button
            tabIndex={0}
            type="button"
            className="book-section-shelf__step"
            aria-label="Next page"
            disabled={activeIndex >= displaySections.length - 1}
            onClick={() => selectIndex(activeIndex + 1, true)}
          >
            <ChevronRightIcon size={11} strokeWidth={2.25} aria-hidden="true" />
          </button>
          <div className="book-section-shelf__location" aria-live="polite" aria-atomic="true">
            {displaySections.length === 0 ? (
              <span>No matches</span>
            ) : activeIndex < 0 ? (
              <span>
                {displaySections.length} {displaySections.length === 1 ? 'match' : 'matches'}
              </span>
            ) : (
              <>
                <span>
                  {page}/{sections.length}
                </span>
                <span
                  className="book-section-shelf__meter"
                  role="progressbar"
                  aria-label="Page position"
                  aria-valuemin={1}
                  aria-valuemax={sections.length}
                  aria-valuenow={page}
                >
                  <span
                    style={{
                      width: `${(page / sections.length) * 100}%`,
                    }}
                  />
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
