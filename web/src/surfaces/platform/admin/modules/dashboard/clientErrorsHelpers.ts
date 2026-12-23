import { type CsvColumn } from '@admin/lib/csv';
import {
  type ClientErrorGroup,
  type ClientErrorStatus,
  type ClientErrorStatusFilter,
  type ClientErrorWindow,
} from './clientErrorsApi';

export const WINDOWS: ClientErrorWindow[] = ['1h', '6h', '24h', '7d'];
export const PAGE_SIZE = 30;
export const SEARCH_DEBOUNCE_MS = 300;
export const STATUS_FILTERS: readonly { id: ClientErrorStatusFilter; label: string }[] = [
  { id: 'open', label: 'Open' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'muted', label: 'Muted' },
  { id: 'all', label: 'All' },
];
export const STATUS_TONE: Record<ClientErrorStatus, 'bad' | 'good' | 'muted'> = {
  open: 'bad',
  resolved: 'good',
  muted: 'muted',
};
export const TRIAGE_ACTIONS: readonly { status: ClientErrorStatus; label: string }[] = [
  { status: 'resolved', label: 'Resolve' },
  { status: 'muted', label: 'Mute' },
  { status: 'open', label: 'Reopen' },
];

/**
 * Local rather than the API module's helper: the Overview mounts this panel
 * with `./clientErrorsApi` fully mocked, and a status read through a mocked
 * module is undefined, not open.
 */
export function statusOf(group: Pick<ClientErrorGroup, 'status'>): ClientErrorStatus {
  return group.status === 'resolved' || group.status === 'muted' ? group.status : 'open';
}

/** The panel's own line for what just happened; it lives on the Overview too, outside any toast host. */
export type Notice = { text: string; tone: 'good' | 'bad' };

export const CLIENT_ERROR_CSV_COLUMNS: readonly CsvColumn<ClientErrorGroup>[] = [
  { header: 'fingerprint', value: (g) => g.fingerprint },
  { header: 'name', value: (g) => g.name },
  { header: 'message', value: (g) => g.message },
  { header: 'where', value: (g) => g.where },
  { header: 'app', value: (g) => g.app },
  { header: 'release', value: (g) => g.release },
  { header: 'count', value: (g) => g.count },
  { header: 'affected_users', value: (g) => g.affectedUsers },
  { header: 'first_seen', value: (g) => g.firstSeen },
  { header: 'last_seen', value: (g) => g.lastSeen },
  { header: 'status', value: (g) => statusOf(g) },
  { header: 'note', value: (g) => g.note ?? '' },
];

/** The triage an operator is about to confirm, with its optional note. */
export type PendingTriage = { group: ClientErrorGroup; status: ClientErrorStatus };

/** The rows on screen, and the window and status they were actually read from. */
export type LoadedPage = {
  query: string;
  source: string;
  window: ClientErrorWindow;
  status: ClientErrorStatusFilter;
  groups: ClientErrorGroup[];
  total: number;
  /** Net groups triaged out of `status` since `total` was read: the server no longer counts them. */
  movedOut: number;
};

/**
 * Append a further page of groups. Groups are ordered by their newest report, so
 * a crash that fires again between two pages moves up into rows already shown
 * and comes back on the next page too — appended blindly it was listed twice,
 * under a duplicate React key.
 */
export function appendGroups(
  shown: readonly ClientErrorGroup[],
  next: readonly ClientErrorGroup[],
): ClientErrorGroup[] {
  const seen = new Set(shown.map((group) => group.fingerprint));
  return [...shown, ...next.filter((group) => !seen.has(group.fingerprint))];
}
