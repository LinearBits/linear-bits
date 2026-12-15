import type { ReactNode } from 'react';
import { stampedTime } from '@admin/lib/format';
import { resourceIcon } from '@admin/lib/resourceIcons';
import type { ResourceField } from './resourceApi';

export { resourceIcon };

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + '…' : s;
}

/** Compact, read-only cell renderer used by the data table. */
export function formatCell(field: ResourceField, value: unknown): ReactNode {
  if (value === null || value === undefined) {
    return <span className="text-ink3">—</span>;
  }
  switch (field.type) {
    case 'bool':
      return value ? (
        <span className="inline-flex items-center rounded-md bg-[color:color-mix(in_srgb,var(--good)_15%,transparent)] px-1.5 py-px text-[10px] font-semibold text-good">
          yes
        </span>
      ) : (
        <span className="inline-flex items-center rounded-md bg-panel2 px-1.5 py-px text-[10px] font-semibold text-ink3">
          no
        </span>
      );
    case 'timestamptz':
      return (
        <span className="tabular-nums text-ink2" title={String(value)}>
          {stampedTime(String(value))}
        </span>
      );
    case 'date':
      return <span className="tabular-nums text-ink2">{String(value).slice(0, 10)}</span>;
    case 'uuid':
      return (
        <span className="font-mono text-[11px] text-ink3" title={String(value)}>
          {String(value).slice(0, 8)}…
        </span>
      );
    case 'int':
    case 'bigint':
      return <span className="tabular-nums text-ink">{String(value)}</span>;
    case 'jsonb': {
      const text = typeof value === 'string' ? value : JSON.stringify(value);
      return (
        <span className="font-mono text-[11px] text-ink3" title={text}>
          {truncate(text, 48)}
        </span>
      );
    }
    case 'text[]': {
      const arr = Array.isArray(value) ? (value as unknown[]).map(String) : [String(value)];
      if (arr.length === 0) return <span className="text-ink3">—</span>;
      return (
        <span className="text-ink2" title={arr.join(', ')}>
          {truncate(arr.join(', '), 48)}
        </span>
      );
    }
    default: {
      const text = String(value);
      return (
        <span className="text-ink2" title={text.length > 60 ? text : undefined}>
          {truncate(text, 60)}
        </span>
      );
    }
  }
}

/**
 * One record's label from a resource's plural label: "Matches" → "Match",
 * "Categories" → "Category", "Canvases" → "Canvas". Dropping the trailing `s`
 * produced "Matche" and "Canvase" in every sheet title and toast.
 */
export function singularLabel(label: string): string {
  if (/[^aeiou]ies$/i.test(label)) return label.replace(/ies$/i, (m) => (m === 'IES' ? 'Y' : 'y'));
  if (/courses$/i.test(label)) return label.slice(0, -1);
  if (/(ches|shes|ses|xes|zes)$/i.test(label)) return label.slice(0, -2);
  if (/ss$/i.test(label)) return label;
  return label.replace(/s$/i, '');
}

/** Human label from a snake_case column name. */
export function fieldLabel(name: string): string {
  return name
    .replace(/_/g, ' ')
    .replace(/\bid\b/i, 'ID')
    .replace(/\burl\b/i, 'URL')
    .replace(/^./, (c) => c.toUpperCase());
}
