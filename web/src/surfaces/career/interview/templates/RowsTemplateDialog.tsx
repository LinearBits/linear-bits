/**
 * Edits a template that is a list: scorecard criteria, timer stages, retro
 * columns, poll options, agenda items. The shared editor covers plain text only.
 */
import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { cn } from '@linearbits/design/ui/cn';
import {
  DialogShortcutHint,
  DialogStepFooter,
  DialogStepTabs,
  dialogTabPanelProps,
  PillChoiceGroup,
  useDialogSubmitShortcut,
  useDialogTabs,
  type DialogStepTabItem,
} from '@linearbits/design/ui/DialogStudio';
import { Btn, Field, INPUT_CLS, TextInput } from '@linearbits/design/ui/formControls';
import { DialogFooter, DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';
import { RADIUS_SHELL } from '@linearbits/design/ui/typography';
import { randomId } from '@linearbits/shared/randomId';
import type { TemplateGalleryCategory } from '@linearbits/shared/templates/ui';
import { useLayeredEscape } from '../console/overlays';

interface TemplateRowField {
  readonly key: string;
  readonly label: string;
  readonly type?: 'text' | 'number' | undefined;
  readonly placeholder?: string | undefined;
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly maxLength?: number | undefined;
  readonly className?: string | undefined;
}

interface TemplateHeadField {
  readonly key: string;
  readonly label: string;
  readonly type?: 'text' | 'toggle' | undefined;
  readonly placeholder?: string | undefined;
  readonly maxLength?: number | undefined;
}

export type TemplateRow = Readonly<Record<string, string>>;

export interface TemplateRowsDraft {
  readonly head: Readonly<Record<string, string>>;
  readonly rows: readonly TemplateRow[];
}

export interface TemplateRowsShape {
  /** "Stage", "Criterion": names each row for the person and the screen reader. */
  readonly rowNoun: string;
  /** The first field names the row; a row without it is left out. */
  readonly rowFields: readonly TemplateRowField[];
  readonly headFields?: readonly TemplateHeadField[] | undefined;
  readonly minRows: number;
  readonly maxRows: number;
  readonly newRow: TemplateRow;
  readonly summary?: ((rows: readonly TemplateRow[]) => string) | undefined;
}

export interface RowsTemplateResult extends TemplateRowsDraft {
  readonly title: string;
  readonly description: string;
  readonly category?: string | undefined;
}

export interface RowsTemplateDialogProps {
  readonly heading: string;
  readonly shape: TemplateRowsShape;
  readonly initial: {
    readonly [K in keyof RowsTemplateResult]?: RowsTemplateResult[K] | undefined;
  };
  readonly categories?: readonly TemplateGalleryCategory[] | undefined;
  readonly namePlaceholder?: string | undefined;
  readonly onClose: () => void;
  /** Throw an `Error` to keep the dialog open and show why. */
  readonly onSave: (result: RowsTemplateResult) => void;
}

const NO_CATEGORIES: readonly TemplateGalleryCategory[] = [];

const keyed = (row: TemplateRow) => ({ key: randomId('row-'), row });

export function RowsTemplateDialog({
  heading,
  shape,
  initial,
  categories = NO_CATEGORIES,
  namePlaceholder,
  onClose,
  onSave,
}: RowsTemplateDialogProps) {
  const { rowFields, headFields = [], rowNoun, minRows, maxRows, newRow, summary } = shape;
  const titleId = useId();
  const nameKey = rowFields[0]!.key;
  const [title, setTitle] = useState(initial.title ?? '');
  const [description, setDescription] = useState(initial.description ?? '');
  const [category, setCategory] = useState(initial.category ?? categories[0]?.id ?? '');
  const [head, setHead] = useState<Readonly<Record<string, string>>>(initial.head ?? {});
  const [rows, setRows] = useState(() => {
    const given = (initial.rows ?? []).map(keyed);
    while (given.length < minRows) given.push(keyed(newRow));
    return given;
  });
  const [titleError, setTitleError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const selectTab = (next: 'details' | 'items') => {
    tabs.setActiveTab(next);
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  };
  const tabIds = useMemo(() => ['details', 'items'] as const, []);
  const tabs = useDialogTabs(tabIds, { resetKey: heading });
  useLayeredEscape(true, onClose);
  const onSubmitShortcut = useDialogSubmitShortcut(() => formRef.current?.requestSubmit());

  const setCell = (key: string, field: string, value: string) => {
    setError(null);
    setRows((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, row: { ...item.row, [field]: value } } : item,
      ),
    );
  };
  const move = (index: number, by: -1 | 1) =>
    setRows((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(index + by, 0, moved!);
      return next;
    });
  const add = () => {
    setRows((prev) => [...prev, keyed(newRow)]);
    requestAnimationFrame(() =>
      listRef.current?.querySelector<HTMLInputElement>('li:last-child input')?.focus(),
    );
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setTitleError(true);
      tabs.setActiveTab('details');
      requestAnimationFrame(() => document.getElementById(`${titleId}-name`)?.focus());
      return;
    }
    const kept = rows.map((item) => item.row).filter((row) => row[nameKey]?.trim());
    if (kept.length < minRows) {
      setError(
        minRows === 1
          ? `Add at least one ${rowNoun.toLowerCase()}.`
          : `Fill in at least ${minRows} rows.`,
      );
      tabs.setActiveTab('items');
      return;
    }
    try {
      onSave({
        title: title.trim(),
        description: description.trim(),
        ...(category ? { category } : {}),
        head,
        rows: kept,
      });
      onClose();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Could not save the template. Try again.',
      );
    }
  };

  const filledRows = rows.filter((item) => item.row[nameKey]?.trim()).length;
  const total = summary?.(rows.map((item) => item.row));
  const itemsTabLabel =
    rowNoun.toLowerCase() === 'criterion'
      ? 'Criteria'
      : rowNoun.endsWith('s')
        ? rowNoun
        : `${rowNoun}s`;
  const stepTabItems: readonly DialogStepTabItem<'details' | 'items'>[] = [
    {
      id: 'details',
      label: 'Details',
      description: titleError ? '1 error' : title.trim() ? 'Ready' : 'Name required',
      status: titleError ? 'error' : title.trim() ? 'complete' : 'pending',
    },
    {
      id: 'items',
      label: itemsTabLabel,
      description: error
        ? '1 error'
        : (total ?? `${filledRows} ${rowNoun.toLowerCase()}${filledRows === 1 ? '' : 's'}`),
      status: error ? 'error' : filledRows >= minRows ? 'complete' : 'pending',
    },
  ];

  return (
    <SectionedDialog
      open
      onClose={onClose}
      size="large"
      labelledBy={titleId}
      closeOnBackdrop={false}
    >
      <DialogHeader id={titleId} title={heading} onClose={onClose} />
      <DialogStepTabs
        idPrefix={titleId}
        aria-label="Template sections"
        items={stepTabItems}
        value={tabs.activeTab}
        onChange={selectTab}
      />
      <form
        ref={formRef}
        id={`${titleId}-form`}
        onSubmit={submit}
        onKeyDown={onSubmitShortcut}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div
          ref={bodyRef}
          className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-4"
        >
          {tabs.activeTab === 'details' ? (
            <div className="flex flex-col gap-3" {...dialogTabPanelProps(titleId, 'details')}>
              <div
                className={cn(
                  'grid gap-3',
                  categories.length > 5 && 'sm:grid-cols-[minmax(0,1fr)_minmax(0,11rem)]',
                )}
              >
                <Field
                  label="Name"
                  required
                  {...(titleError ? { error: 'Name the template' } : {})}
                >
                  <TextInput
                    id={`${titleId}-name`}
                    value={title}
                    maxLength={80}
                    placeholder={namePlaceholder}
                    onChange={(event) => {
                      setTitle(event.target.value);
                      setTitleError(false);
                    }}
                  />
                </Field>
                {categories.length > 5 ? (
                  <Field label="Group">
                    <select
                      value={category}
                      onChange={(event) => setCategory(event.target.value)}
                      className={INPUT_CLS}
                    >
                      {categories.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : null}
              </div>
              {categories.length > 0 && categories.length <= 5 ? (
                <div className="space-y-1.5">
                  <span className="text-[12px] font-medium text-ink2">Group</span>
                  <PillChoiceGroup
                    aria-label="Group"
                    value={category}
                    onChange={setCategory}
                    options={categories.map((item) => ({ value: item.id, label: item.label }))}
                  />
                </div>
              ) : null}
              <Field label="When to use it">
                <TextInput
                  value={description}
                  maxLength={160}
                  placeholder="First round for backend roles"
                  onChange={(event) => setDescription(event.target.value)}
                />
              </Field>
              {headFields.map((field) =>
                field.type === 'toggle' ? (
                  <label
                    key={field.key}
                    className="flex min-h-6 items-center gap-2 text-[13px] text-ink pointer-coarse:min-h-11"
                  >
                    <input
                      type="checkbox"
                      className="accent-accent"
                      checked={head[field.key] === 'true'}
                      onChange={(event) =>
                        setHead((prev) => ({ ...prev, [field.key]: String(event.target.checked) }))
                      }
                    />
                    {field.label}
                  </label>
                ) : (
                  <Field key={field.key} label={field.label}>
                    <TextInput
                      value={head[field.key] ?? ''}
                      maxLength={field.maxLength}
                      placeholder={field.placeholder}
                      onChange={(event) =>
                        setHead((prev) => ({ ...prev, [field.key]: event.target.value }))
                      }
                    />
                  </Field>
                ),
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3" {...dialogTabPanelProps(titleId, 'items')}>
              <ol ref={listRef} className="m-0 flex list-none flex-col gap-2 p-0">
                {rows.map(({ key, row }, index) => {
                  const name = `${rowNoun} ${index + 1}`;
                  return (
                    <li
                      key={key}
                      className={cn(
                        RADIUS_SHELL,
                        'flex flex-wrap items-center gap-2 border border-edge bg-panel2 p-2',
                      )}
                    >
                      {rowFields.map((field) => (
                        <TextInput
                          key={field.key}
                          type={field.type ?? 'text'}
                          value={row[field.key] ?? ''}
                          aria-label={`${name} ${field.label.toLowerCase()}`}
                          placeholder={field.placeholder}
                          min={field.min}
                          max={field.max}
                          maxLength={field.maxLength}
                          onChange={(event) => setCell(key, field.key, event.target.value)}
                          className={cn(
                            field.type === 'number' ? 'w-20 flex-none' : 'w-auto flex-[1_1_12rem]',
                            field.className,
                          )}
                        />
                      ))}
                      <span className="ms-auto flex items-center gap-1">
                        <Btn
                          size="xs"
                          variant="quiet"
                          aria-label={`Move ${name.toLowerCase()} up`}
                          disabled={index === 0}
                          onClick={() => move(index, -1)}
                          icon={<ArrowUpIcon aria-hidden="true" className="size-3.5" />}
                        />
                        <Btn
                          size="xs"
                          variant="quiet"
                          aria-label={`Move ${name.toLowerCase()} down`}
                          disabled={index === rows.length - 1}
                          onClick={() => move(index, 1)}
                          icon={<ArrowDownIcon aria-hidden="true" className="size-3.5" />}
                        />
                        <Btn
                          size="xs"
                          variant="quiet"
                          aria-label={`Remove ${name.toLowerCase()}`}
                          disabled={rows.length <= minRows}
                          onClick={() => setRows((prev) => prev.filter((item) => item.key !== key))}
                          icon={<Trash2Icon aria-hidden="true" className="size-3.5" />}
                        />
                      </span>
                    </li>
                  );
                })}
              </ol>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Btn
                  onClick={add}
                  disabled={rows.length >= maxRows}
                  icon={<PlusIcon aria-hidden="true" className="size-3.5" />}
                >
                  Add {rowNoun.toLowerCase()}
                </Btn>
                {total ? <span className="text-[12px] tabular-nums text-ink2">{total}</span> : null}
              </div>
            </div>
          )}
          {error ? (
            <p role="alert" className="m-0 text-[12px] font-medium text-bad">
              {error}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <DialogStepFooter
            stepIndex={tabs.stepIndex}
            stepCount={tabs.stepCount}
            nextStepLabel={tabs.nextTabId === 'items' ? itemsTabLabel : undefined}
            onBack={() => selectTab('details')}
            onNext={() => selectTab('items')}
            onCancel={onClose}
            leading={<DialogShortcutHint />}
            formId={`${titleId}-form`}
            submitLabel="Save template"
            allowEarlySubmit={Boolean(title.trim()) && filledRows >= minRows}
          />
        </DialogFooter>
      </form>
    </SectionedDialog>
  );
}
