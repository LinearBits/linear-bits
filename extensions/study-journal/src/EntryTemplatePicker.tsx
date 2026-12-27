import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { ChevronDownIcon, LayoutTemplateIcon } from 'lucide-react';
import { announce, Button, cn, focusRing } from '@linearbits/sdk/ui';
import type { EntryDraft } from './journalClient';
import {
  addEntryTemplate,
  countBlanks,
  ENTRY_TEMPLATES,
  nextBlank,
  type EntryTemplate,
  type EntryText,
} from './entryTemplates';

/** Selects the first blank at or after `from`, ready to type over. */
export function selectBlank(field: HTMLTextAreaElement | null, from: number): boolean {
  const blank = field ? nextBlank(field.value, from) : null;
  if (!field || !blank) return false;
  field.focus();
  field.setSelectionRange(blank.start, blank.end);
  return true;
}

/** Starter shapes for an entry. A template goes under what is written and can be undone. */
export function EntryTemplatePicker({
  draft,
  onChange,
  takeawayRef,
  invariantRef,
}: {
  readonly draft: EntryDraft;
  readonly onChange: (draft: EntryDraft) => void;
  readonly takeawayRef: RefObject<HTMLTextAreaElement | null>;
  readonly invariantRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [added, setAdded] = useState<{
    readonly title: string;
    readonly before: EntryText;
    readonly after: EntryText;
  } | null>(null);
  // Bumped after a pick, so the first new blank is selected once its text is in the field.
  const [reveal, setReveal] = useState({ count: 0, from: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  /** The field the last blank was in, so "Next" carries on from there. */
  const inInvariant = useRef(false);

  // Undo restores the text from before the pick, so it goes away once anything else is typed.
  const canUndo =
    added !== null &&
    draft.takeaway === added.after.takeaway &&
    draft.invariantNote === added.after.invariantNote;
  const blanks = countBlanks(draft.takeaway) + countBlanks(draft.invariantNote);

  useEffect(() => {
    if (reveal.count) selectBlank(takeawayRef.current, reveal.from);
  }, [reveal, takeawayRef]);

  const pick = (template: EntryTemplate) => {
    const before = { takeaway: draft.takeaway, invariantNote: draft.invariantNote };
    const after = addEntryTemplate(template, before, draft.itemId);
    if (!after) {
      setError(`There is no room left in this entry for “${template.title}”.`);
      return;
    }
    setError('');
    setOpen(false);
    setAdded({ title: template.title, before, after });
    onChange({ ...draft, ...after });
    inInvariant.current = false;
    setReveal((prev) => ({ count: prev.count + 1, from: before.takeaway.trimEnd().length }));
    announce(`Added the ${template.title} template.`);
  };

  const undo = () => {
    if (!added || !canUndo) return;
    onChange({ ...draft, ...added.before });
    setAdded(null);
    triggerRef.current?.focus();
    announce('Template removed.');
  };

  const goToBlank = () => {
    const [current, other] = inInvariant.current
      ? [invariantRef.current, takeawayRef.current]
      : [takeawayRef.current, invariantRef.current];
    if (selectBlank(current, current?.selectionEnd ?? 0)) return;
    if (selectBlank(other, 0)) inInvariant.current = !inInvariant.current;
    else selectBlank(current, 0);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          ref={triggerRef}
          variant="ghost"
          size="sm"
          type="button"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => {
            setError('');
            setOpen((value) => !value);
          }}
        >
          <LayoutTemplateIcon className="size-3.5" aria-hidden />
          Use a template
          <ChevronDownIcon
            className={cn(
              'size-3.5 transition-transform motion-reduce:transition-none',
              open && 'rotate-180',
            )}
            aria-hidden
          />
        </Button>
        {blanks > 0 ? (
          <Button variant="quiet" size="sm" type="button" onClick={goToBlank}>
            {blanks === 1 ? 'Go to the last blank' : `Next of ${blanks} blanks`}
          </Button>
        ) : null}
        {canUndo ? (
          <Button variant="quiet" size="sm" type="button" onClick={undo}>
            Undo template
          </Button>
        ) : null}
      </div>
      {open ? (
        <ul id={listId} aria-label="Entry templates" className="flex flex-col gap-1">
          {ENTRY_TEMPLATES.map((template) => (
            <li key={template.id}>
              <button tabIndex={0}
                type="button"
                onClick={() => pick(template)}
                className={cn(
                  focusRing,
                  'flex min-h-11 w-full flex-col items-start justify-center rounded-lg border border-edge/70 bg-bg/40 px-3 py-1.5 text-start hover:border-edge hover:bg-panel2',
                )}
              >
                <span className="text-sm font-medium text-ink">{template.title}</span>
                <span className="text-xs text-ink3">{template.when}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : null}
    </div>
  );
}
