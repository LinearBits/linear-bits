import { useEffect, useId, useRef, type ReactNode } from 'react';
import { ArrowDownIcon, SearchIcon, XIcon } from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';

export function useCourseSearch() {
  const inputRef = useRef<HTMLInputElement>(null);
  const summaryRef = useRef<HTMLSpanElement>(null);
  const inputId = useId();
  const summaryId = useId();
  return { inputRef, summaryRef, inputId, summaryId };
}

type SearchControls = ReturnType<typeof useCourseSearch>;

export function CourseSearch({
  label,
  controls: { inputRef, summaryRef, inputId, summaryId },
  query,
  onChange,
}: {
  label: string;
  controls: SearchControls;
  query: string;
  onChange: (value: string) => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key !== '/' ||
        event.defaultPrevented ||
        event.isComposing ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if (
        event.target instanceof Element &&
        event.target.closest(
          'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="dialog"], dialog',
        )
      )
        return;
      const input = inputRef.current;
      if (!input || input.closest('[hidden], [inert], [aria-hidden="true"]')) return;
      event.preventDefault();
      input.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inputRef]);

  const showResults = () => {
    summaryRef.current?.focus({ preventScroll: true });
    summaryRef.current?.scrollIntoView?.({ block: 'start' });
  };

  return (
    <div className="courses-search">
      <SearchIcon size={15} aria-hidden />
      <input
        id={inputId}
        name="course-search"
        ref={inputRef}
        type="search"
        enterKeyHint="search"
        aria-label={label}
        aria-controls={summaryId}
        aria-keyshortcuts="/"
        placeholder={label}
        value={query}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.defaultPrevented) return;
          if (
            event.key === 'Enter' &&
            query.trim() &&
            !event.altKey &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.shiftKey
          ) {
            event.preventDefault();
            event.stopPropagation();
            showResults();
            return;
          }
          if (event.key !== 'Escape' || !query) return;
          event.preventDefault();
          event.stopPropagation();
          onChange('');
        }}
      />
      {query ? (
        <button
          tabIndex={0}
          type="button"
          aria-label="Clear search"
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
          }}
        >
          <XIcon size={15} aria-hidden />
        </button>
      ) : (
        <kbd aria-hidden>/</kbd>
      )}
      {query.trim() ? (
        <button
          tabIndex={0}
          type="button"
          aria-label="Show search results"
          title="Show search results"
          aria-controls={summaryId}
          onClick={showResults}
        >
          <ArrowDownIcon size={16} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

export function CourseMatches({
  action,
  filtered,
  count,
  item,
  controls: { inputRef, summaryRef, summaryId },
  onReset,
}: {
  filtered: boolean;
  count: number;
  item: 'course' | 'topic' | 'item';
  controls: SearchControls;
  onReset: () => void;
  action?: ReactNode;
}) {
  return (
    <div className={filtered ? 'courses-matches' : 'sr-only'}>
      <span
        id={summaryId}
        ref={summaryRef}
        role="status"
        aria-atomic="true"
        tabIndex={filtered ? -1 : undefined}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.stopPropagation();
          inputRef.current?.focus();
        }}
      >
        {filtered ? `${countLabel(count, item)} found` : ''}
      </span>
      {filtered ? action : null}
      {filtered ? (
        <button
          tabIndex={0}
          type="button"
          className="courses-link"
          onClick={() => {
            onReset();
            inputRef.current?.focus();
          }}
        >
          <XIcon size={14} aria-hidden />
          Clear filters
        </button>
      ) : null}
    </div>
  );
}
