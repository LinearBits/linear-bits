import type { ReactNode } from 'react';
import { formatDateTime } from '@admin/lib/format';
import type { AdminEventType } from './schedulingApi';

export const PAGE_SIZE = 25;

export type DirtyPanelProps = {
  onDirtyChange: (dirty: boolean) => void;
};

export function statusTone(status: string) {
  if (status === 'confirmed' || status === 'active')
    return 'border-[color:color-mix(in_srgb,var(--good)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good';
  if (status === 'canceled' || status === 'archived')
    return 'border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad';
  return 'border-edge bg-panel2 text-ink2';
}

export function dateTimeLabel(value: string) {
  return Number.isNaN(new Date(value).getTime()) ? value : formatDateTime(value);
}

/** An ISO instant as the `datetime-local` value of the browser's own zone. */
export function toLocalInput(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function minuteToTime(value: number) {
  const hours = Math.floor(value / 60)
    .toString()
    .padStart(2, '0');
  const minutes = (value % 60).toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

/** `HH:MM` to minutes after midnight; NaN for anything a time input cannot hold. */
export function timeToMinute(value: string) {
  const [hours = Number.NaN, minutes = Number.NaN] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

export const OWNER_LIST_ID = 'scheduling-known-owners';

/** Every owner the loaded event types name, for the owner-id inputs' datalist. */
export function ownerOptions(rows: readonly AdminEventType[]) {
  const seen = new Map<string, string>();
  for (const row of rows) {
    if (!row.ownerProfileId || seen.has(row.ownerProfileId)) continue;
    seen.set(row.ownerProfileId, row.ownerName || row.ownerEmail || '');
  }
  return [...seen].map(([id, label]) => (
    <option key={id} value={id}>
      {label}
    </option>
  ));
}

export function ReadOnlyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-2.5 py-1.5 text-[11px] text-warn">
      Read-only access — Interview manage is required to {children}.
    </p>
  );
}

/** The two-column list/editor grid every scheduling section uses. */
export const splitGridStyle = {
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 22rem), 1fr))',
} as const;

export const filterFormStyle = {
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 10rem), 1fr))',
} as const;
