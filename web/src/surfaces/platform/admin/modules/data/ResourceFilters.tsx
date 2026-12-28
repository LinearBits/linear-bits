import { useState } from 'react';
import { FilterIcon, XIcon } from 'lucide-react';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import type { ResourceField, ResourceMeta } from './resourceApi';

// Operators the server's buildWhere understands; '' is exact match.
const FILTER_OPS = [
  { op: '', label: '=' },
  { op: '_ne', label: '≠' },
  { op: '_like', label: 'contains' },
  { op: '_gt', label: '>' },
  { op: '_gte', label: '≥' },
  { op: '_lt', label: '<' },
  { op: '_lte', label: '≤' },
  { op: '_isnull', label: 'is null' },
] as const;

export type ColumnFilter = { col: string; op: string; value: string };

const SUPPORTED_OPS = new Set<string>(FILTER_OPS.map((o) => o.op));

/** A filter this builder could have produced: a known operator, and a boolean for `_isnull`. */
export function isSupportedFilter(f: ColumnFilter): boolean {
  if (!SUPPORTED_OPS.has(f.op)) return false;
  return f.op !== '_isnull' || f.value === 'true' || f.value === 'false';
}

function filterLabel(f: ColumnFilter): string {
  if (f.op === '_isnull') return `${f.col} ${f.value === 'false' ? 'is not null' : 'is null'}`;
  const op = FILTER_OPS.find((o) => o.op === f.op);
  return `${f.col} ${op?.label ?? '='} ${f.value}`;
}

/** The query-string params the list endpoint reads for a set of filters. */
export function filterParamsOf(filters: readonly ColumnFilter[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of filters) out[`${f.col}${f.op}`] = f.value;
  return out;
}

const compactInput = cn(inputCls, 'px-2 py-1 text-[11px]');

/**
 * Column-filter builder: column → operator → value, with the active filters
 * rendered as removable chips on the same wrapping row.
 */
export function FilterBar({
  fields,
  filters,
  onChange,
}: {
  fields: ResourceField[];
  filters: ColumnFilter[];
  onChange: (next: ColumnFilter[]) => void;
}) {
  const [col, setCol] = useState('');
  const [op, setOp] = useState('');
  const [value, setValue] = useState('');

  if (fields.length === 0) {
    return <p className="text-[11px] text-ink3">This table has no filterable columns.</p>;
  }

  const add = () => {
    if (!col) return;
    const v = op === '_isnull' ? (value === 'false' ? 'false' : 'true') : value.trim();
    if (op !== '_isnull' && v === '') return;
    onChange([...filters.filter((f) => !(f.col === col && f.op === op)), { col, op, value: v }]);
    setValue('');
  };

  return (
    <div className="space-y-2">
      <form
        className="grid w-full min-w-0 items-center gap-1.5"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 7.5rem), 1fr))' }}
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <select
          className={compactInput}
          value={col}
          aria-label="Filter column"
          onChange={(e) => setCol(e.target.value)}
        >
          <option value="">Column…</option>
          {fields.map((f) => (
            <option key={f.name} value={f.name}>
              {f.name}
            </option>
          ))}
        </select>
        <select
          className={compactInput}
          value={op}
          aria-label="Filter operator"
          onChange={(e) => setOp(e.target.value)}
        >
          {FILTER_OPS.map((o) => (
            <option key={o.op || 'eq'} value={o.op}>
              {o.label}
            </option>
          ))}
        </select>
        {op === '_isnull' ? (
          <select
            className={compactInput}
            value={value === 'false' ? 'false' : 'true'}
            aria-label="Filter value"
            onChange={(e) => setValue(e.target.value)}
          >
            <option value="true">is null</option>
            <option value="false">is not null</option>
          </select>
        ) : (
          <input
            className={compactInput}
            value={value}
            aria-label="Filter value"
            placeholder="value"
            onChange={(e) => setValue(e.target.value)}
          />
        )}
        <button
          tabIndex={0}
          type="submit"
          className={btnCls}
          disabled={!col || (op !== '_isnull' && value.trim() === '')}
        >
          <FilterIcon className="h-3 w-3" aria-hidden="true" /> Add filter
        </button>
      </form>
      {filters.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {filters.map((f) => (
            <span
              key={`${f.col}${f.op}`}
              className="inline-flex max-w-full items-center gap-1 rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] py-0.5 pl-1.5 text-[11px] text-accent"
            >
              <span className="truncate" title={filterLabel(f)}>
                {filterLabel(f)}
              </span>
              <button
                tabIndex={0}
                type="button"
                className="grid size-6 shrink-0 place-items-center rounded-md hover:bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]"
                onClick={() => onChange(filters.filter((x) => !(x.col === f.col && x.op === f.op)))}
                aria-label={`Remove filter ${filterLabel(f)}`}
              >
                <XIcon className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
          {filters.length > 1 ? (
            <button
              tabIndex={0}
              type="button"
              className="text-[11px] text-ink3 transition hover:text-ink"
              onClick={() => onChange([])}
            >
              Clear all
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Per-table visible-column picker. The primary key is never offered: it always shows. */
export function ColumnChooser({
  meta,
  hiddenCols,
  onToggle,
  onShowAll,
}: {
  meta: ResourceMeta;
  hiddenCols: ReadonlySet<string>;
  onToggle: (name: string) => void;
  onShowAll: () => void;
}) {
  return (
    <>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink">Visible columns</p>
          <p className="text-[11px] text-ink3">Primary keys always stay visible.</p>
        </div>
        <button
          tabIndex={0}
          type="button"
          className="text-[11px] font-semibold text-accent disabled:opacity-50"
          disabled={hiddenCols.size === 0}
          onClick={onShowAll}
        >
          Show all
        </button>
      </div>
      <fieldset className="space-y-0.5">
        <legend className="sr-only">Choose columns</legend>
        {meta.fields
          .filter((field) => !field.heavy && field.name !== meta.pk)
          .map((field) => (
            <label
              key={field.name}
              className="flex min-h-8 items-center gap-2 rounded-lg px-2 text-xs text-ink2 transition hover:bg-panel2"
            >
              <input
                type="checkbox"
                checked={!hiddenCols.has(field.name)}
                onChange={() => onToggle(field.name)}
                className="size-3.5 accent-[var(--accent)]"
              />
              <span className="min-w-0 flex-1 truncate">{field.name}</span>
            </label>
          ))}
      </fieldset>
    </>
  );
}
