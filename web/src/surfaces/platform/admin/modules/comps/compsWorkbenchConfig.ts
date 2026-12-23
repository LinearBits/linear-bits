import { GiftIcon, HistoryIcon } from 'lucide-react';
import { type AdminChannelDef, type AdminLayoutPreset } from '@admin/shell/console';
import { formatDateTime } from '@admin/lib/format';
import {
  type CompRecord,
  type CompSource,
  type CompStatus,
  type CompStatusFilter,
} from './compsApi';

export type CompSourceFilter = CompSource | 'all';

export const SOURCE_FILTERS: readonly { id: CompSourceFilter; label: string }[] = [
  { id: 'all', label: 'All sources' },
  { id: 'admin', label: 'Admin' },
  { id: 'referral', label: 'Referral' },
];

export const SOURCE_LABEL: Record<CompSource, string> = { admin: 'Admin', referral: 'Referral' };

export const SOURCE_TONE: Record<CompSource, string> = {
  admin: 'border-edge text-ink2',
  referral: 'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] text-accent',
};

/** Only a running or still-claimable gift can be taken back. */
export function compWithdrawable(comp: Pick<CompRecord, 'status'>): boolean {
  return comp.status === 'active' || comp.status === 'pending';
}

export const CHANNELS: AdminChannelDef[] = [
  { kind: 'gift', label: 'Give free access', icon: GiftIcon, accent: '#34d399', weight: 0.9 },
  {
    kind: 'ledger',
    label: 'Gifts given',
    icon: HistoryIcon,
    accent: '#a78bfa',
    weight: 1.3,
    fill: true,
  },
];

export const PRESETS: AdminLayoutPreset[] = [
  {
    id: 'give',
    label: 'Give',
    columns: [
      { kinds: ['gift'], weight: 0.4 },
      { kinds: ['ledger'], weight: 0.6 },
    ],
    info: {
      summary:
        'The gift form beside the ledger: give Pro to one address and see it land at the top of the list.',
      points: [
        'An address with an account gets Pro at once; any other address is emailed a claim link valid for 30 days.',
        'Gifts stack on the account’s current period — a second month adds a month.',
        'Confirming again after a lost response returns the first gift; it is never given twice.',
      ],
      note: 'Owner only. Every gift, resend and revoke is written to the audit log.',
    },
  },
  {
    id: 'ledger',
    label: 'Ledger',
    columns: [{ kinds: ['ledger', 'gift'], weight: 1 }],
    info: {
      summary:
        'The full gift ledger first, newest first, with the form below it — for reviewing and cleaning up rather than giving.',
      points: [
        'Search by recipient email and filter by status; both live in the URL so a view can be shared.',
        'Click a gift for its recipient, source, referrer, dates and Revoke / Resend in the details sidebar.',
        'Check several active or invited gifts and Revoke selected ends them one by one.',
        'CSV exports the current filter (newest 5,000), recorded in the audit log first.',
      ],
      note: 'The Source filter narrows the loaded page in the browser; the server filters only by email and status.',
    },
  },
];

export const STATUS_TONE: Record<CompStatus, string> = {
  active: 'border-[color:color-mix(in_srgb,var(--good)_40%,transparent)] text-good',
  pending: 'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] text-accent',
  expired: 'border-edge text-ink3',
  lapsed: 'border-edge text-ink3',
  revoked: 'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] text-warn',
};

export const STATUS_LABEL: Record<CompStatus, string> = {
  active: 'Active',
  pending: 'Invited',
  expired: 'Ended',
  lapsed: 'Never claimed',
  revoked: 'Revoked',
};

export const STATUS_FILTERS: readonly { id: CompStatusFilter; label: string }[] = [
  { id: 'all', label: 'All gifts' },
  { id: 'pending', label: STATUS_LABEL.pending },
  { id: 'active', label: STATUS_LABEL.active },
  { id: 'expired', label: STATUS_LABEL.expired },
  { id: 'lapsed', label: STATUS_LABEL.lapsed },
  { id: 'revoked', label: STATUS_LABEL.revoked },
];

export function parseStatusFilter(value: string | null): CompStatusFilter {
  return STATUS_FILTERS.some((option) => option.id === value) ? (value as CompStatusFilter) : 'all';
}

/** Gifts per ledger page; the server caps a page at 200. */
export const PAGE_SIZE = 50;

const SHORT_DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };

export function shortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : formatDateTime(iso, SHORT_DATE);
}

/**
 * Says what actually happened to this gift, in one line, without making the
 * reader decode four timestamps. "Invited" and "Active" are the same offer at
 * different stages, and the difference is the only thing an owner is scanning
 * this column for.
 */
export function statusDetail(comp: CompRecord): string {
  switch (comp.status) {
    case 'active':
      return comp.granted_until
        ? `Runs through ${shortDate(comp.granted_until)}`
        : 'Access is live';
    case 'pending':
      return `Claimable until ${shortDate(comp.expires_at)}`;
    case 'expired':
      return comp.granted_until ? `Ended ${shortDate(comp.granted_until)}` : 'Period finished';
    case 'lapsed':
      return `Invitation expired ${shortDate(comp.expires_at)}`;
    case 'revoked':
      return `Withdrawn ${shortDate(comp.revoked_at)}`;
  }
}

const DAY_MS = 86_400_000;

/**
 * How far through its window a gift is: the access period of a running gift,
 * the claim window of an invitation. Null for a finished gift or dates that do
 * not make a range.
 */
export function compWindow(
  comp: CompRecord,
  now = Date.now(),
): { label: string; used: number; total: number; left: number } | null {
  const range =
    comp.status === 'active' && comp.granted_until
      ? {
          label: 'Access period',
          start: comp.redeemed_at ?? comp.created_at,
          end: comp.granted_until,
        }
      : comp.status === 'pending'
        ? { label: 'Claim window', start: comp.created_at, end: comp.expires_at }
        : null;
  if (!range) return null;
  const start = Date.parse(range.start);
  const end = Date.parse(range.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const total = Math.max(1, Math.round((end - start) / DAY_MS));
  const used = Math.min(total, Math.max(0, Math.round((now - start) / DAY_MS)));
  return { label: range.label, used, total, left: total - used };
}
