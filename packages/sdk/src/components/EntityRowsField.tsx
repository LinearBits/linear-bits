import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon } from 'lucide-react';
import { announce } from '@linearbits/design/ui/announce';
import { cn } from '@linearbits/design/ui/cn';
import { chromeText } from '@linearbits/design/ui/chromeTypography';
import { Btn, Field, Hint, Label } from '@linearbits/design/ui/formControls';
import { RADIUS_CTRL } from '@linearbits/design/ui/typography';
import type { EntityField, EntityRecord, EntityRowField, EntityRows } from '../module';
import {
  blankRow,
  checkRows,
  parseRowsDraft,
  rowName,
  rowsFromValue,
  rowsNoun,
  rowsSpec,
  visibleRowFields,
  type RowDraft,
} from './entityRows';

export interface SdkRowInputProps {
  readonly field: EntityField;
  readonly value: string | boolean;
  readonly onChange: (value: string | boolean) => void;
  readonly disabled?: boolean | undefined;
  readonly 'aria-describedby'?: string | undefined;
  readonly 'aria-invalid'?: boolean | undefined;
  readonly 'aria-required'?: boolean | undefined;
}

type RowAct = 'up' | 'down' | 'remove';
type FocusWish =
  | { readonly kind: 'row'; readonly key: string | null; readonly act: RowAct | 'first' }
  | { readonly kind: 'element'; readonly element: Element | null };

let rowSeq = 0;
const nextKey = () => `sdk-row-${(rowSeq += 1)}`;
const FIRST_INPUT = 'input:not([type=hidden]), select, textarea';

function SubField({
  sub,
  parentKey,
  index,
  spec,
  value,
  problem,
  single,
  disabled,
  Input,
  onChange,
}: {
  readonly sub: EntityRowField;
  readonly parentKey: string;
  readonly index: number;
  readonly spec: EntityRows;
  readonly value: unknown;
  readonly problem: string | undefined;
  readonly single: boolean;
  readonly disabled: boolean;
  readonly Input: ComponentType<SdkRowInputProps>;
  readonly onChange: (value: string | boolean) => void;
}) {
  const errorId = useId();
  const name = rowName(spec, index);
  const field: EntityField = {
    ...sub,
    key: `${parentKey}.${index}.${sub.key}`,
    label: single ? name : `${sub.label}, ${name.toLowerCase()}`,
  };
  const typed = sub.type === 'boolean' ? value === true : typeof value === 'string' ? value : '';
  if (single) {
    return (
      <div className="flex min-w-0 flex-col gap-0.5">
        <label className="flex min-w-0 flex-col">
          <span className="sr-only">{name}</span>
          <Input
            field={field}
            value={typed}
            disabled={disabled}
            onChange={onChange}
            aria-describedby={problem ? errorId : undefined}
            aria-invalid={problem ? true : undefined}
            aria-required={sub.required === true ? true : undefined}
          />
        </label>
        {problem && (
          <span id={errorId} className={cn(chromeText.xs, 'font-medium text-bad')}>
            {problem}
          </span>
        )}
      </div>
    );
  }
  return (
    <Field label={sub.label} dense required={sub.required === true} error={problem}>
      <Input field={field} value={typed} disabled={disabled} onChange={onChange} />
    </Field>
  );
}

/** Structured list-of-objects editor for `json` fields declaring `EntityField.rows`. */
export function EntityRowsField({
  field,
  value,
  onChange,
  Input,
  disabled = false,
  hint,
  error,
}: {
  readonly field: EntityField;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly Input: ComponentType<SdkRowInputProps>;
  readonly disabled?: boolean | undefined;
  readonly hint?: string | undefined;
  readonly error?: string | undefined;
}) {
  const spec = rowsSpec(field);
  const hintId = useId();
  const errorId = useId();
  const rows = useMemo(() => parseRowsDraft(value), [value]);
  const [keyed, setKeyed] = useState(() => ({ text: value, keys: rows.map(() => nextKey()) }));
  let keys = keyed.keys;
  if (keyed.text !== value) {
    keys = rows.map((_, i) => keyed.keys[i] ?? nextKey());
    setKeyed({ text: value, keys });
  }
  const [touched, setTouched] = useState<ReadonlySet<string>>(() => new Set());
  const listRef = useRef<HTMLDivElement>(null);
  const focusWish = useRef<FocusWish | null>(null);

  useLayoutEffect(() => {
    const wish = focusWish.current;
    focusWish.current = null;
    if (!wish) return;
    if (wish.kind === 'element') {
      if (wish.element instanceof HTMLElement && document.activeElement !== wish.element) {
        wish.element.focus();
      }
      return;
    }
    const root = listRef.current;
    const row = wish.key ? root?.querySelector(`[data-row-key="${wish.key}"]`) : null;
    const target =
      (wish.act === 'first'
        ? row?.querySelector<HTMLElement>(FIRST_INPUT)
        : row?.querySelector<HTMLElement>(`[data-row-act="${wish.act}"]:not(:disabled)`)) ??
      row?.querySelector<HTMLElement>('[data-row-act]:not(:disabled)') ??
      root?.querySelector<HTMLElement>('[data-row-add]');
    target?.focus();
  });

  useEffect(() => {
    if (error) setTouched(new Set(keyed.keys));
  }, [error, keyed.keys]);

  useEffect(() => {
    const root = listRef.current;
    if (!error || !root || root.querySelector('[aria-invalid="true"]')) return;
    root.querySelector<HTMLElement>('[data-row-problem]')?.focus();
  }, [error]);

  if (!spec) return null;
  const check = checkRows(field, rows);
  const atMax = spec.max !== undefined && rows.length >= spec.max;
  const single = spec.fields.length === 1;

  const commit = (next: readonly RowDraft[], nextKeys: readonly string[]) => {
    const text = JSON.stringify(next);
    setKeyed({ text, keys: [...nextKeys] });
    onChange(text);
  };
  const setCell = (index: number, key: string, cell: string | boolean) =>
    commit(
      rows.map((row, i) => (i === index ? { ...row, [key]: cell } : row)),
      keys,
    );
  const add = () => {
    const key = nextKey();
    focusWish.current = { kind: 'row', key, act: 'first' };
    commit([...rows, blankRow(spec)], [...keys, key]);
    announce(`${rowName(spec, rows.length)} added.`);
  };
  const remove = (index: number) => {
    const neighbour = keys[index + 1] ?? keys[index - 1] ?? null;
    focusWish.current = { kind: 'row', key: neighbour, act: 'remove' };
    commit(
      rows.filter((_, i) => i !== index),
      keys.filter((_, i) => i !== index),
    );
    announce(`${rowName(spec, index)} removed.`);
  };
  const move = (from: number, to: number, focus: FocusWish | null) => {
    if (from === to || to < 0 || to >= rows.length) return;
    const nextRows = [...rows];
    const nextKeys = [...keys];
    nextRows.splice(to, 0, ...nextRows.splice(from, 1));
    nextKeys.splice(to, 0, ...nextKeys.splice(from, 1));
    focusWish.current = focus;
    commit(nextRows, nextKeys);
    announce(`${rowName(spec, from)} is now ${rowsNoun(spec)} ${to + 1} of ${rows.length}.`);
  };

  const onRowKeyDown = (event: KeyboardEvent<HTMLLIElement>, index: number) => {
    if (disabled || event.defaultPrevented || !event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const to = event.key === 'ArrowUp' ? index - 1 : event.key === 'ArrowDown' ? index + 1 : null;
    if (to === null) return;
    event.preventDefault();
    move(index, to, { kind: 'element', element: document.activeElement });
  };

  const onRowBlur = (event: FocusEvent<HTMLLIElement>, key: string) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    if (!touched.has(key)) setTouched(new Set(touched).add(key));
  };

  const describedBy = error ? errorId : hint ? hintId : undefined;
  return (
    <fieldset
      className="flex min-w-0 flex-col gap-1.5"
      aria-describedby={describedBy}
      data-rows-field={field.key}
    >
      <legend className="mb-1 p-0">
        <Label className="shared-field__label">
          {field.label}
          {field.required && (
            <span aria-hidden="true" className="shared-field__required ms-0.5 text-bad">
              *
            </span>
          )}
        </Label>
      </legend>
      <div ref={listRef} className="flex flex-col gap-1.5">
        {rows.length === 0 ? (
          <p
            className={cn(
              chromeText.sm,
              'border border-dashed border-edge px-3 py-3 text-center text-ink3',
              RADIUS_CTRL,
            )}
          >
            {spec.empty ?? `No ${rowsNoun(spec, true)} yet.`}
          </p>
        ) : (
          <ol aria-label={field.label} className="flex flex-col gap-1.5">
            {rows.map((row, index) => {
              const key = keys[index] ?? `row-at-${index}`;
              const name = rowName(spec, index);
              const problems = check.rows[index];
              const reveal = Boolean(error) || touched.has(key);
              const fields = visibleRowFields(spec, row);
              return (
                <li
                  key={key}
                  data-row-key={key}
                  onKeyDown={(e) => onRowKeyDown(e, index)}
                  onBlur={(e) => onRowBlur(e, key)}
                  className={cn(
                    'grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 border bg-panel px-2 py-2',
                    RADIUS_CTRL,
                    reveal && problems ? 'border-bad/50' : 'border-edge',
                  )}
                >
                  <div className="flex items-center gap-1 pt-1.5 text-ink3">
                    <span aria-hidden="true" className={cn(chromeText.xs, 'tabular-nums')}>
                      {index + 1}
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label={name}
                    aria-describedby={reveal && problems?.row ? `${key}-problem` : undefined}
                    className={cn(
                      'grid min-w-0 gap-2',
                      !single && 'grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]',
                    )}
                  >
                    {fields.map((sub) => (
                      <SubField
                        key={sub.key}
                        sub={sub}
                        parentKey={field.key}
                        index={index}
                        spec={spec}
                        value={row[sub.key]}
                        problem={reveal ? problems?.fields[sub.key] : undefined}
                        single={single}
                        disabled={disabled}
                        Input={Input}
                        onChange={(cell) => setCell(index, sub.key, cell)}
                      />
                    ))}
                    {reveal && problems?.row && (
                      <p
                        id={`${key}-problem`}
                        data-row-problem=""
                        tabIndex={-1}
                        className={cn(
                          chromeText.xs,
                          'col-span-full font-medium text-bad outline-none',
                        )}
                      >
                        {problems.row}
                      </p>
                    )}
                  </div>
                  {!disabled && (
                    <div className="flex items-center gap-0.5 pt-0.5">
                      <Btn
                        variant="quiet"
                        size="xs"
                        data-row-act="up"
                        aria-label={`Move ${name.toLowerCase()} up`}
                        aria-keyshortcuts="Alt+ArrowUp"
                        title="Move up (Alt+Up)"
                        disabled={index === 0}
                        icon={<ArrowUpIcon className="size-3.5" aria-hidden="true" />}
                        onClick={() => move(index, index - 1, { kind: 'row', key, act: 'up' })}
                      />
                      <Btn
                        variant="quiet"
                        size="xs"
                        data-row-act="down"
                        aria-label={`Move ${name.toLowerCase()} down`}
                        aria-keyshortcuts="Alt+ArrowDown"
                        title="Move down (Alt+Down)"
                        disabled={index === rows.length - 1}
                        icon={<ArrowDownIcon className="size-3.5" aria-hidden="true" />}
                        onClick={() => move(index, index + 1, { kind: 'row', key, act: 'down' })}
                      />
                      <Btn
                        variant="quiet"
                        size="xs"
                        data-row-act="remove"
                        aria-label={`Remove ${name.toLowerCase()}`}
                        title="Remove"
                        icon={<Trash2Icon className="size-3.5" aria-hidden="true" />}
                        onClick={() => remove(index)}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {!disabled && (
          <div className="flex flex-wrap items-center gap-2">
            <Btn
              size="xs"
              variant="ghost"
              data-row-add=""
              disabled={atMax}
              icon={<PlusIcon className="size-3" aria-hidden="true" />}
              onClick={add}
            >
              Add {spec.noun}
            </Btn>
            {atMax && (
              <span className={cn(chromeText.xs, 'text-ink3')}>
                {`At most ${spec.max} ${rowsNoun(spec, spec.max !== 1)}.`}
              </span>
            )}
          </div>
        )}
      </div>
      {error ? (
        <span
          id={errorId}
          role="alert"
          className="shared-field__error text-[length:var(--node-fs-xs,12px)] font-medium text-bad"
        >
          {error}
        </span>
      ) : hint ? (
        <Hint id={hintId} className="shared-field__hint">
          {hint}
        </Hint>
      ) : null}
    </fieldset>
  );
}

/** Compact read-only table rendering a `rows` field inside detail views. */
export function EntityRowsTable({
  field,
  value,
  renderSub,
  formatSub,
}: {
  readonly field: EntityField;
  readonly value: unknown;
  readonly renderSub: (sub: EntityField, row: EntityRecord) => ReactNode;
  readonly formatSub: (sub: EntityField, row: EntityRecord) => string;
}) {
  const spec = rowsSpec(field);
  const rows = useMemo(() => rowsFromValue(field, value), [field, value]);
  const columns = useMemo(() => spec?.fields.filter((sub) => sub.column !== false) ?? [], [spec]);
  if (!spec || rows.length === 0) return <span className="text-ink3">—</span>;
  const shown = columns.filter((sub) =>
    rows.some((row) => {
      const visible = visibleRowFields(spec, row);
      return visible.some((v) => v.key === sub.key) && Boolean(formatSub(sub, row));
    }),
  );
  const displayCols = shown.length > 0 ? shown : columns;
  const cell = 'border-b border-edge/60 px-1.5 py-1 text-start align-top';
  return (
    <div className="overflow-x-auto">
      <table className={cn(chromeText.xs, 'w-full border-collapse')}>
        <thead className="text-ink3">
          <tr>
            <th scope="col" className={cn(cell, 'w-6 font-normal')}>
              <span className="sr-only">{spec.noun}</span>#
            </th>
            {displayCols.map((sub) => (
              <th key={sub.key} scope="col" className={cn(cell, 'font-normal')}>
                {sub.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const visibleKeys = new Set(visibleRowFields(spec, row).map((sub) => sub.key));
            return (
              <tr key={index}>
                <td className={cn(cell, 'text-ink3 tabular-nums')}>{index + 1}</td>
                {displayCols.map((sub) => (
                  <td key={sub.key} className={cell}>
                    {visibleKeys.has(sub.key) ? (
                      renderSub(sub, row)
                    ) : (
                      <span className="text-ink3">—</span>
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
