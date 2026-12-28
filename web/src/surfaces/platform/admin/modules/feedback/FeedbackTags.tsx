/**
 * Operator tags: the editable chip row on a report, and the one-field "add a
 * tag" form the bulk bar reuses. Autocomplete is a native `<datalist>` over the
 * tags already in use, so a typo'd near-duplicate is one keystroke from the
 * real one and screen readers get the suggestion list for free.
 */
import { isImeComposing } from '@/lib/utils/keyboard';
import { forwardRef, useId, useState } from 'react';
import { PlusIcon, XIcon } from 'lucide-react';
import { type FeedbackTagCount } from '@linearbits/shared/feedback/types';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { Chip } from './feedbackChip';
import { MAX_TAGS, TAG_TONE, normalizeTag } from './feedbackPresentation';

/** A datalist id that is also a valid CSS selector (React's `:r1:` ids are not). */
function useListId(): string {
  return `feedback-tags-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

function TagSuggestions({ id, catalog }: { id: string; catalog: readonly FeedbackTagCount[] }) {
  return (
    <datalist id={id}>
      {catalog.map((row) => (
        <option key={row.tag} value={row.tag}>
          {`${row.count} open`}
        </option>
      ))}
    </datalist>
  );
}

/** A single tag field with an Add button. Calls `onAdd` with the normalized tag. */
export const TagInput = forwardRef<
  HTMLInputElement,
  {
    catalog: readonly FeedbackTagCount[];
    disabled?: boolean;
    label: string;
    placeholder?: string;
    className?: string;
    onAdd: (tag: string) => void;
  }
>(function TagInput({ catalog, disabled, label, placeholder = 'Add tag', className, onAdd }, ref) {
  const listId = useListId();
  const [draft, setDraft] = useState('');
  const submit = () => {
    const tag = normalizeTag(draft);
    if (!tag) return;
    onAdd(tag);
    setDraft('');
  };
  return (
    <span className={cn('flex min-w-0 items-center gap-1', className)}>
      <input
        ref={ref}
        type="text"
        list={listId}
        className={cn(inputCls, 'min-w-0 flex-1 px-2 py-1')}
        value={draft}
        disabled={disabled}
        placeholder={placeholder}
        aria-label={label}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (isImeComposing(e)) return;
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            submit();
          }
        }}
      />
      <TagSuggestions id={listId} catalog={catalog} />
      <button
        tabIndex={0}
        type="button"
        className={btnCls}
        disabled={disabled || !normalizeTag(draft)}
        onClick={submit}
      >
        <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" />
        Tag
      </button>
    </span>
  );
});

export function TagEditor({
  tags,
  catalog,
  disabled,
  inputId,
  onChange,
  onFilter,
}: {
  tags: readonly string[];
  catalog: readonly FeedbackTagCount[];
  disabled: boolean;
  /** So the `t` shortcut can focus the field. */
  inputId?: string;
  onChange: (tags: string[]) => void;
  /** Narrows the inbox to one tag. */
  onFilter?: (tag: string) => void;
}) {
  const full = tags.length >= MAX_TAGS;
  return (
    <div className="flex flex-wrap items-center gap-1" aria-label="Tags" role="group">
      {tags.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-0.5">
          {onFilter ? (
            <Chip
              tone={TAG_TONE}
              onClick={() => onFilter(tag)}
              title={`Show reports tagged #${tag}`}
            >
              #{tag}
            </Chip>
          ) : (
            <Chip tone={TAG_TONE}>#{tag}</Chip>
          )}
          {disabled ? null : (
            <button
              tabIndex={0}
              type="button"
              className="rounded-full p-0.5 text-ink3 transition hover:text-bad focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
              aria-label={`Remove tag ${tag}`}
              onClick={() => onChange(tags.filter((t) => t !== tag))}
            >
              <XIcon className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </span>
      ))}
      {disabled ? (
        tags.length === 0 ? (
          <span className="text-[11px] text-ink3">No tags</span>
        ) : null
      ) : (
        <TagEditorField
          catalog={catalog}
          full={full}
          {...(inputId ? { inputId } : {})}
          onAdd={(tag) => {
            if (!tags.includes(tag)) onChange([...tags, tag]);
          }}
        />
      )}
    </div>
  );
}

function TagEditorField({
  catalog,
  full,
  inputId,
  onAdd,
}: {
  catalog: readonly FeedbackTagCount[];
  full: boolean;
  inputId?: string;
  onAdd: (tag: string) => void;
}) {
  const listId = useListId();
  const [draft, setDraft] = useState('');
  const submit = () => {
    const tag = normalizeTag(draft);
    if (!tag) return;
    onAdd(tag);
    setDraft('');
  };
  return (
    <>
      <input
        id={inputId}
        type="text"
        list={listId}
        className={cn(inputCls, 'h-6 w-28 min-h-0 rounded-full px-2 py-0 text-[11px]')}
        value={draft}
        disabled={full}
        placeholder={full ? `${MAX_TAGS} tags max` : '+ tag'}
        aria-label="Add a tag"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={submit}
        onKeyDown={(e) => {
          if (isImeComposing(e)) return;
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            submit();
          } else if (e.key === 'Escape') {
            setDraft('');
            e.currentTarget.blur();
          }
        }}
      />
      <TagSuggestions id={listId} catalog={catalog} />
    </>
  );
}
