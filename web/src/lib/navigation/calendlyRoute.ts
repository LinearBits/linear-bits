import {
  JOBS_SCHEDULER_SUBPATH,
  decodeRoutePart,
  getHashBody,
  pagePath,
  pushAppUrl,
  readCurrentPage,
  replaceAppUrl,
  writeAppUrl,
} from './appRoute';

const CALENDLY_TABS = ['events', 'availability', 'calendars', 'bookings', 'insights'] as const;
export const GOOGLE_CALENDAR_STATUS_PARAM = 'googleCalendar';

export type CalendlyTab = (typeof CALENDLY_TABS)[number];

const TAB_SET = new Set<string>(CALENDLY_TABS);

export interface CalendlyHashTarget {
  tab: CalendlyTab;
  bookingId?: string | undefined;
}

/** My Learning tab heads that mean Scheduling (see `parseLearnTabFromHash`). */
const LEARN_SCHEDULING_HEADS = new Set(['scheduling', 'schedule', 'calendly']);
const LEARN_SCHEDULING_TAB = 'scheduling';

/**
 * The Scheduling sub-route body. Scheduling renders embedded in My Learning at
 * `/learn#scheduling/{tab}`; the standalone `/calendly#{tab}` page still parses
 * for old links. A bare `/learn#availability` is the legacy tab-less form.
 */
function calendlyRouteBody(hash: string, pathname?: string): string | null {
  const page = pathname !== undefined ? readCurrentPage(pathname) : readCurrentPage();
  if (page === 'calendly') return getHashBody(hash);
  if (page === 'jobs') return isJobsSchedulerPath(pathname) ? getHashBody(hash) : null;
  if (page !== 'learn') return null;
  const body = getHashBody(hash);
  const [head = '', ...rest] = body.split('/');
  const lower = head.toLowerCase();
  if (LEARN_SCHEDULING_HEADS.has(lower)) return rest.join('/');
  if (TAB_SET.has(lower)) return body;
  return null;
}

/** The scheduler page inside Jobs mode (`/jobs/pipeline/scheduler`). */
function jobsSchedulerPath(): string {
  return `${pagePath('jobs')}${JOBS_SCHEDULER_SUBPATH}`;
}

function isJobsSchedulerPath(pathname?: string): boolean {
  const path = pathname ?? (typeof location === 'undefined' ? '' : location.pathname);
  return path.replace(/\/+$/, '') === jobsSchedulerPath();
}

/** The Jobs scheduler URL for a Scheduling target; event types is the bare page. */
export function jobsSchedulerUrl(target: CalendlyHashTarget | null, search = ''): string {
  const body =
    !target || (target.tab === 'events' && !target.bookingId) ? '' : calendlyHashBody(target);
  return `${jobsSchedulerPath()}${search}${body ? `#${body}` : ''}`;
}

/** True when the current URL is the Scheduling route (standalone or the My Learning tab). */
export function isCalendlyHash(hash: string, pathname?: string): boolean {
  return calendlyRouteBody(hash, pathname) !== null;
}

/**
 * Parse Scheduling hashes on `/learn#scheduling/…` (or legacy `/calendly#…`):
 * - `#scheduling` / `#scheduling/events` — event types
 * - `#scheduling/availability` / `#scheduling/calendars` / `#scheduling/insights`
 * - `#scheduling/bookings` — booking list
 * - `#scheduling/bookings/{bookingId}` — that booking's sheet
 *
 * A hash that starts with `bookings` stays on the Bookings tab.
 */
export function parseCalendlyHash(hash: string, pathname?: string): CalendlyHashTarget | null {
  const rest = calendlyRouteBody(hash, pathname);
  if (rest === null) return null;
  if (!rest) return { tab: 'events' };
  const parts = rest.split('/').map(decodeRoutePart).filter(Boolean);
  const head = parts[0] ?? '';
  if (head === 'bookings') {
    return parts[1] ? { tab: 'bookings', bookingId: parts[1] } : { tab: 'bookings' };
  }
  if (TAB_SET.has(head)) return { tab: head as CalendlyTab };
  return { tab: 'events' };
}

/** An OAuth result can still return to the former Availability location. */
export function calendlyTargetFromLocation({
  hash,
  pathname,
  search,
}: Pick<Location, 'hash' | 'pathname' | 'search'>): CalendlyHashTarget | null {
  const target = parseCalendlyHash(hash, pathname);
  return target && new URLSearchParams(search).has(GOOGLE_CALENDAR_STATUS_PARAM)
    ? { tab: 'calendars' }
    : target;
}

export function calendlyHashBody(target: CalendlyHashTarget): string {
  if (target.tab === 'bookings' && target.bookingId?.trim()) {
    return `bookings/${encodeURIComponent(target.bookingId.trim())}`;
  }
  return target.tab;
}

/** Write a Scheduling tab (and optional booking). Replaces by default. */
export function writeCalendlyHash(
  target: CalendlyHashTarget,
  opts?: { replace?: boolean; search?: string },
): void {
  if (typeof location === 'undefined') return;
  const page = readCurrentPage();
  const replace = opts?.replace !== false;
  if (page === 'calendly') {
    writeAppUrl('calendly', calendlyHashBody(target), {
      replace,
      search: opts?.search ?? location.search,
    });
    return;
  }
  if (page === 'jobs') {
    if (!isJobsSchedulerPath()) return;
    const url = jobsSchedulerUrl(target, opts?.search ?? location.search);
    if (replace) replaceAppUrl(url);
    else pushAppUrl(url);
    return;
  }
  if (page !== 'learn' || !isCalendlyHash(location.hash)) return;
  const body = target.tab === 'events' && !target.bookingId ? '' : calendlyHashBody(target);
  writeAppUrl('learn', body ? `${LEARN_SCHEDULING_TAB}/${body}` : LEARN_SCHEDULING_TAB, {
    replace,
    search: opts?.search ?? location.search,
  });
}
