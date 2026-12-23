/**
 * Controlled repeated-row editors: `KeyValueFieldArray` (text key + text value
 * per row, e.g. HTTP headers or config entries) and `SingleValueFieldArray`
 * (one text value per row, e.g. redirect URLs). Both own add/remove and focus
 * management; the consumer owns the row array and any validation.
 *
 * Adapted from Supabase packages/ui-patterns/src/form/KeyValueFieldArray and
 * packages/ui-patterns/src/form/SingleValueFieldArray (Apache-2.0).
 */
import { PlusIcon, Trash2Icon } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  type ClipboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { cn } from './cn';
import { Btn, TextInput } from './formControls';

export interface FieldRow {
  readonly id: string;
  readonly key: string;
  readonly value: string;
}

export interface SingleFieldRow {
  readonly id: string;
  readonly value: string;
}

let rowCounter = 0;

function makeRowId(): string {
  const c = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  rowCounter += 1;
  return `row-${rowCounter}-${Date.now().toString(36)}`;
}

/** A new key/value row with a stable unique `id`. */
export function createFieldRow(key = '', value = ''): FieldRow {
  return { id: makeRowId(), key, value };
}

/** A new single-value row with a stable unique `id`. */
export function createSingleValueRow(value = ''): SingleFieldRow {
  return { id: makeRowId(), value };
}

/**
 * For each row whose (trimmed, non-empty) key repeats an earlier row's key,
 * maps the row id to the 1-based index of the first row using that key.
 */
export function findDuplicateKeys(
  rows: readonly FieldRow[],
  caseInsensitive = false,
): Map<string, number> {
  const firstSeen = new Map<string, number>();
  const duplicates = new Map<string, number>();
  rows.forEach((row, index) => {
    const raw = row.key.trim();
    if (!raw) return;
    const norm = caseInsensitive ? raw.toLowerCase() : raw;
    const first = firstSeen.get(norm);
    if (first === undefined) firstSeen.set(norm, index + 1);
    else duplicates.set(row.id, first);
  });
  return duplicates;
}

const ADD_TARGET = '__add__';

interface RowArrayOptions<T extends { readonly id: string }> {
  readonly value: readonly T[];
  readonly onChange: (rows: T[]) => void;
  readonly create: () => T;
  readonly maxRows: number | undefined;
  readonly disabled: boolean;
}

/**
 * Add/remove plus focus bookkeeping shared by both editors: after adding, the new
 * row's first input takes focus; after removing, the next row (else the previous
 * row, else the add button) does. Focus lands once the parent commits the new rows.
 */
function useRowArray<T extends { readonly id: string }>({
  value,
  onChange,
  create,
  maxRows,
  disabled,
}: RowArrayOptions<T>) {
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const addRef = useRef<HTMLButtonElement>(null);
  const pending = useRef<string | null>(null);
  const ids = value.map((r) => r.id);
  const idsKey = ids.join('|');
  const atMax = maxRows !== undefined && value.length >= maxRows;

  useEffect(() => {
    const target = pending.current;
    if (target === null) return;
    const el = target === ADD_TARGET ? addRef.current : inputs.current.get(target);
    if (el) {
      pending.current = null;
      el.focus();
    }
  }, [idsKey]);

  const register = useCallback(
    (id: string) => (el: HTMLInputElement | null) => {
      if (el) inputs.current.set(id, el);
      else inputs.current.delete(id);
    },
    [],
  );

  return {
    register,
    addRef,
    atMax,
    /** Ask for focus on a row once it is committed (used by paste fan-out). */
    focusRow: (id: string) => {
      pending.current = id;
    },
    add: () => {
      if (atMax || disabled) return;
      const row = create();
      pending.current = row.id;
      onChange([...value, row]);
    },
    remove: (index: number) => {
      pending.current = ids[index + 1] ?? ids[index - 1] ?? ADD_TARGET;
      onChange(value.filter((_, i) => i !== index));
    },
  };
}

interface SharedArrayProps {
  /** Accessible name for the whole group of rows. */
  readonly label?: string | undefined;
  readonly addLabel?: string | undefined;
  /** Prefix of each remove button's name; the row number is appended. */
  readonly removeLabel?: string | undefined;
  readonly maxRows?: number | undefined;
  readonly minRows?: number | undefined;
  readonly disabled?: boolean | undefined;
  readonly className?: string | undefined;
}

function FieldArrayShell({
  slot,
  label,
  className,
  rows,
  addRef,
  addLabel,
  atMax,
  maxRows,
  disabled,
  onAdd,
}: {
  readonly slot: string;
  readonly label: string | undefined;
  readonly className: string | undefined;
  readonly rows: ReactNode[];
  readonly addRef: RefObject<HTMLButtonElement | null>;
  readonly addLabel: string;
  readonly atMax: boolean;
  readonly maxRows: number | undefined;
  readonly disabled: boolean;
  readonly onAdd: () => void;
}): ReactNode {
  const hintId = useId();
  return (
    <div
      role="group"
      aria-label={label}
      data-slot={slot}
      className={cn('flex flex-col gap-3', className)}
    >
      {rows.length > 0 ? <ul className="flex flex-col gap-2">{rows}</ul> : null}
      <div className="flex items-center gap-2">
        <Btn
          ref={addRef}
          size="xs"
          variant="ghost"
          icon={<PlusIcon className="size-3.5" aria-hidden="true" />}
          disabled={disabled || atMax}
          aria-describedby={atMax ? hintId : undefined}
          onClick={onAdd}
        >
          {addLabel}
        </Btn>
        {atMax && maxRows !== undefined ? (
          <span id={hintId} className="text-xs text-ink3 tabular-nums">
            Maximum of {maxRows} {maxRows === 1 ? 'row' : 'rows'}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function RemoveButton({
  label,
  disabled,
  onClick,
}: {
  readonly label: string;
  readonly disabled: boolean;
  readonly onClick: () => void;
}): ReactNode {
  return (
    <Btn
      size="sm"
      variant="quiet"
      aria-label={label}
      disabled={disabled}
      icon={<Trash2Icon className="size-3.5" aria-hidden="true" />}
      className="size-8 shrink-0 p-0"
      onClick={onClick}
    />
  );
}

export interface KeyValueFieldArrayProps extends SharedArrayProps {
  readonly value: readonly FieldRow[];
  readonly onChange: (rows: FieldRow[]) => void;
  readonly keyPlaceholder?: string | undefined;
  readonly valuePlaceholder?: string | undefined;
  /** Visible-name prefix for key inputs ("Key 1", "Key 2", ...). */
  readonly keyLabel?: string | undefined;
  readonly valueLabel?: string | undefined;
  /** Treat `Accept` and `accept` as duplicates (HTTP headers). */
  readonly caseInsensitiveKeys?: boolean | undefined;
}

/** Controlled key/value row editor with per-row duplicate-key warnings. */
export function KeyValueFieldArray({
  value,
  onChange,
  keyPlaceholder,
  valuePlaceholder,
  keyLabel = 'Key',
  valueLabel = 'Value',
  caseInsensitiveKeys = false,
  label,
  addLabel = 'Add row',
  removeLabel = 'Remove row',
  maxRows,
  minRows = 0,
  disabled = false,
  className,
}: KeyValueFieldArrayProps): ReactNode {
  const baseId = useId();
  const rows = useRowArray({ value, onChange, create: () => createFieldRow(), maxRows, disabled });
  const duplicates = findDuplicateKeys(value, caseInsensitiveKeys);
  const update = (id: string, patch: Partial<Omit<FieldRow, 'id'>>) =>
    onChange(value.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  return (
    <FieldArrayShell
      slot="key-value-field-array"
      label={label}
      className={className}
      addRef={rows.addRef}
      addLabel={addLabel}
      atMax={rows.atMax}
      maxRows={maxRows}
      disabled={disabled}
      onAdd={rows.add}
      rows={value.map((row, index) => {
        const n = index + 1;
        const dupOf = duplicates.get(row.id);
        const warnId = `${baseId}-dup-${row.id}`;
        return (
          <li key={row.id} className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <TextInput
                ref={rows.register(row.id)}
                id={`${baseId}-key-${row.id}`}
                aria-label={`${keyLabel} ${n}`}
                aria-describedby={dupOf !== undefined ? warnId : undefined}
                placeholder={keyPlaceholder}
                value={row.key}
                disabled={disabled}
                className={cn('flex-1', dupOf !== undefined && 'border-warn')}
                onChange={(e) => update(row.id, { key: e.target.value })}
              />
              <TextInput
                id={`${baseId}-val-${row.id}`}
                aria-label={`${valueLabel} ${n}`}
                placeholder={valuePlaceholder}
                value={row.value}
                disabled={disabled}
                className="flex-1"
                onChange={(e) => update(row.id, { value: e.target.value })}
              />
              <RemoveButton
                label={`${removeLabel} ${n}`}
                disabled={disabled || value.length <= minRows}
                onClick={() => rows.remove(index)}
              />
            </div>
            {dupOf !== undefined ? (
              <p id={warnId} className="text-xs text-warn">
                Duplicate {keyLabel.toLowerCase()}: already used in row {dupOf}.
              </p>
            ) : null}
          </li>
        );
      })}
    />
  );
}

export interface SingleValueFieldArrayProps extends SharedArrayProps {
  readonly value: readonly SingleFieldRow[];
  readonly onChange: (rows: SingleFieldRow[]) => void;
  readonly placeholder?: string | undefined;
  /** Visible-name prefix for each input ("Value 1", "Value 2", ...). */
  readonly valueLabel?: string | undefined;
  /** Splitting a pasted string on this pattern fans it out into new rows. */
  readonly pasteSeparator?: RegExp | undefined;
  readonly inputAutoComplete?: string | undefined;
}

/** Controlled single-value row editor (e.g. allowed URLs). */
export function SingleValueFieldArray({
  value,
  onChange,
  placeholder,
  valueLabel = 'Value',
  pasteSeparator,
  inputAutoComplete,
  label,
  addLabel = 'Add row',
  removeLabel = 'Remove row',
  maxRows,
  minRows = 0,
  disabled = false,
  className,
}: SingleValueFieldArrayProps): ReactNode {
  const baseId = useId();
  const rows = useRowArray({
    value,
    onChange,
    create: () => createSingleValueRow(),
    maxRows,
    disabled,
  });

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>, index: number) => {
    const current = value[index];
    if (!pasteSeparator || !current) return;
    const parts = event.clipboardData
      .getData('text')
      .split(pasteSeparator)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length <= 1) return;
    event.preventDefault();
    const room = maxRows === undefined ? Infinity : maxRows - value.length;
    const extra = parts.slice(1, 1 + Math.max(0, room)).map((p) => createSingleValueRow(p));
    const next = [...value];
    next.splice(index, 1, { ...current, value: parts[0] ?? '' }, ...extra);
    const last = extra[extra.length - 1];
    if (last) rows.focusRow(last.id);
    onChange(next);
  };

  return (
    <FieldArrayShell
      slot="single-value-field-array"
      label={label}
      className={className}
      addRef={rows.addRef}
      addLabel={addLabel}
      atMax={rows.atMax}
      maxRows={maxRows}
      disabled={disabled}
      onAdd={rows.add}
      rows={value.map((row, index) => (
        <li key={row.id} className="flex items-center gap-2">
          <TextInput
            ref={rows.register(row.id)}
            id={`${baseId}-val-${row.id}`}
            aria-label={`${valueLabel} ${index + 1}`}
            placeholder={placeholder}
            autoComplete={inputAutoComplete}
            value={row.value}
            disabled={disabled}
            className="flex-1"
            onPaste={(e) => handlePaste(e, index)}
            onChange={(e) =>
              onChange(value.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r)))
            }
          />
          <RemoveButton
            label={`${removeLabel} ${index + 1}`}
            disabled={disabled || value.length <= minRows}
            onClick={() => rows.remove(index)}
          />
        </li>
      ))}
    />
  );
}
