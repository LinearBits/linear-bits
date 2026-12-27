import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { PanelRightCloseIcon } from 'lucide-react';
import { Button, cn, Field, TextArea, TextInput } from '@linearbits/sdk/ui';
import { EntryTemplatePicker, selectBlank } from './EntryTemplatePicker';
import { firstBlank, withoutUntouchedInvariant } from './entryTemplates';
import { INVARIANT_MAX, isValidItemId, TAKEAWAY_MAX, type EntryDraft } from './journalClient';
import { ITEM_GAP, SectionCard } from './ui';

const blankProblem = (blank: string | undefined) =>
  blank ? `Fill in or delete the blank “${blank.slice(2, -2)}”.` : undefined;

/** The record-a-takeaway form beside the entries; Enter saves it. */
export function EntryEditor({
  draft,
  onChange,
  takeawayRef,
  saving,
  editingExisting = false,
  onCancelEdit,
  onSave,
  onHide,
}: {
  readonly draft: EntryDraft;
  readonly onChange: (draft: EntryDraft) => void;
  /** Lets the page move focus to the takeaway when an entry opens for editing. */
  readonly takeawayRef: RefObject<HTMLTextAreaElement | null>;
  readonly saving: boolean;
  readonly editingExisting?: boolean;
  readonly onCancelEdit?: () => void;
  readonly onSave: () => void;
  readonly onHide: () => void;
}) {
  const itemRef = useRef<HTMLInputElement>(null);
  const invariantRef = useRef<HTMLTextAreaElement>(null);
  const [attempted, setAttempted] = useState(false);
  const trimmedId = draft.itemId.trim();
  const itemMissing = !trimmedId;
  const itemInvalid = Boolean(trimmedId) && !isValidItemId(trimmedId);
  const takeawayMissing = !draft.takeaway.trim();
  const takeawayBlank = firstBlank(draft.takeaway);
  const invariantBlank = firstBlank(withoutUntouchedInvariant(draft.invariantNote));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const firstInvalid =
      itemMissing || itemInvalid ? itemRef : takeawayMissing ? takeawayRef : null;
    if (firstInvalid) {
      setAttempted(true);
      firstInvalid.current?.focus();
      return;
    }
    if (takeawayBlank) {
      setAttempted(true);
      selectBlank(takeawayRef.current, 0);
      return;
    }
    if (invariantBlank) {
      setAttempted(true);
      selectBlank(invariantRef.current, draft.invariantNote.indexOf(invariantBlank));
      return;
    }
    setAttempted(false);
    onSave();
  };

  const showTakeawayCount = draft.takeaway.length >= Math.floor(TAKEAWAY_MAX * 0.8);
  const showInvariantCount = draft.invariantNote.length >= Math.floor(INVARIANT_MAX * 0.8);

  return (
    <SectionCard
      title={editingExisting ? `Editing ${trimmedId}` : 'Record a takeaway'}
      subtitle={
        editingExisting
          ? 'Saving updates your existing note for this item.'
          : 'Capture the core invariant that unlocked a problem or lesson.'
      }
      actions={
        <Button
          variant="quiet"
          size="icon"
          className="size-8"
          aria-label="Hide the editor"
          title="Hide the editor"
          onClick={onHide}
        >
          <PanelRightCloseIcon className="size-4 rtl:-scale-x-100" aria-hidden />
        </Button>
      }
    >
      <form noValidate onSubmit={submit} className={cn('flex flex-col', ITEM_GAP)}>
        <Field
          label="Problem or lesson ID"
          required
          hint="Letters, digits, “.”, “_”, “:” or “-”, as in two-sum."
          error={
            attempted && itemMissing
              ? 'Enter the problem or lesson ID.'
              : itemInvalid
                ? 'Use letters, digits, “.”, “_”, “:” or “-”, starting with a letter or digit.'
                : undefined
          }
        >
          <TextInput
            ref={itemRef}
            aria-label="Problem or lesson ID"
            placeholder="two-sum"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={draft.itemId}
            onChange={(event) => onChange({ ...draft, itemId: event.target.value })}
          />
        </Field>
        <EntryTemplatePicker
          draft={draft}
          onChange={onChange}
          takeawayRef={takeawayRef}
          invariantRef={invariantRef}
        />
        <Field
          label="Key takeaway"
          required
          hint={
            showTakeawayCount
              ? `${draft.takeaway.length.toLocaleString()} / ${TAKEAWAY_MAX.toLocaleString()} characters`
              : undefined
          }
          error={
            !attempted
              ? undefined
              : takeawayMissing
                ? 'Write the takeaway in one sentence.'
                : blankProblem(takeawayBlank)
          }
        >
          <TextArea
            ref={takeawayRef}
            rows={draft.takeaway.includes('\n') ? 7 : 3}
            aria-label="Key takeaway"
            placeholder="A hash map remembers what I have seen, so one pass is enough."
            maxLength={TAKEAWAY_MAX}
            value={draft.takeaway}
            onChange={(event) => onChange({ ...draft, takeaway: event.target.value })}
          />
        </Field>
        <Field
          label="Loop or structural invariant"
          hint={
            showInvariantCount
              ? `${draft.invariantNote.length.toLocaleString()} / ${INVARIANT_MAX.toLocaleString()} characters`
              : undefined
          }
          error={attempted ? blankProblem(invariantBlank) : undefined}
        >
          <TextArea
            ref={invariantRef}
            rows={2}
            aria-label="Loop or structural invariant"
            placeholder="Optional, e.g. target stays in [lo, hi]"
            maxLength={INVARIANT_MAX}
            value={draft.invariantNote}
            onChange={(event) => onChange({ ...draft, invariantNote: event.target.value })}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button variant="primary" type="submit" loading={saving}>
            {editingExisting ? 'Update entry' : 'Save entry'}
          </Button>
          {editingExisting && onCancelEdit ? (
            <Button variant="quiet" type="button" onClick={onCancelEdit}>
              New entry
            </Button>
          ) : null}
        </div>
      </form>
    </SectionCard>
  );
}
