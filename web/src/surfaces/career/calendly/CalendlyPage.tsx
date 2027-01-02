import { useCallback, useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  BarChart3Icon,
  CalendarCheckIcon,
  CalendarDaysIcon,
  ClockIcon,
  Link2Icon,
  LogInIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { subscribeAppUrl } from '@/lib/navigation/appRoute';
import {
  calendlyTargetFromLocation,
  writeCalendlyHash,
  type CalendlyHashTarget,
  type CalendlyTab,
} from '@/lib/navigation/calendlyRoute';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useAuth } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { pageTitle } from '@/lib/seo';
import { AvailabilityEditor } from './AvailabilityEditor';
import { BookingsList } from './BookingsList';
import { CalendarConnections } from './CalendarConnections';
import { EventTypesPanel } from './EventTypesPanel';
import { InsightsPanel } from './InsightsPanel';

const TABS: { id: CalendlyTab; label: string; icon: ReactNode }[] = [
  { id: 'events', label: 'Event types', icon: <Link2Icon className="h-3.5 w-3.5" /> },
  { id: 'availability', label: 'Availability', icon: <ClockIcon className="h-3.5 w-3.5" /> },
  { id: 'calendars', label: 'Calendars', icon: <CalendarDaysIcon className="h-3.5 w-3.5" /> },
  { id: 'bookings', label: 'Bookings', icon: <CalendarCheckIcon className="h-3.5 w-3.5" /> },
  { id: 'insights', label: 'Insights', icon: <BarChart3Icon className="h-3.5 w-3.5" /> },
];

function tabButtonId(tab: CalendlyTab): string {
  return `scheduling-tab-${tab}`;
}

function tabPanelId(tab: CalendlyTab): string {
  return `scheduling-panel-${tab}`;
}

function SchedulingHeroSvg() {
  return (
    <svg
      viewBox="0 0 280 148"
      className="h-full w-full"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect
        x="6"
        y="6"
        width="268"
        height="136"
        rx="12"
        strokeWidth="1.2"
        style={{ fill: 'var(--panel2)', stroke: 'var(--border)' }}
      />
      {/* Left calendar card */}
      <rect
        x="16"
        y="16"
        width="132"
        height="116"
        rx="8"
        strokeWidth="1"
        style={{ fill: 'var(--bg)', stroke: 'var(--border)' }}
      />
      <rect x="24" y="24" width="64" height="5" rx="2.5" style={{ fill: 'var(--text)' }} />
      <rect x="108" y="23" width="32" height="7" rx="3.5" style={{ fill: 'var(--accentbg)' }} />
      {/* Weekly availability blocks */}
      {[0, 1, 2, 3, 4].map((col) => (
        <g key={col}>
          <rect
            x={24 + col * 23}
            y="38"
            width="18"
            height="14"
            rx="3"
            style={{ fill: col === 2 ? 'var(--accent)' : 'var(--panel2)' }}
          />
          <rect
            x={24 + col * 23}
            y="56"
            width="18"
            height="14"
            rx="3"
            style={{
              fill: col === 1 || col === 3 ? 'var(--goodbg)' : 'var(--panel)',
              stroke: 'var(--border)',
            }}
            strokeWidth="0.8"
          />
          <rect
            x={24 + col * 23}
            y="74"
            width="18"
            height="14"
            rx="3"
            style={{ fill: col === 4 ? 'var(--accent)' : 'var(--panel2)' }}
          />
        </g>
      ))}
      <rect
        x="24"
        y="98"
        width="116"
        height="24"
        rx="6"
        style={{ fill: 'var(--panel)', stroke: 'var(--border)' }}
        strokeWidth="1"
      />
      <circle cx="35" cy="110" r="4" style={{ fill: 'var(--good)' }} />
      <rect x="44" y="106" width="60" height="4" rx="2" style={{ fill: 'var(--text-2)' }} />
      <rect x="44" y="113" width="42" height="3" rx="1.5" style={{ fill: 'var(--text-3)' }} />

      {/* Connector from slot to auto-created interview room */}
      <path
        d="M148 54 H164"
        fill="none"
        strokeWidth="1.5"
        strokeDasharray="2.5 2.5"
        style={{ stroke: 'var(--accent)' }}
      />

      {/* Right column: Shareable link + auto-linked interview room */}
      <rect
        x="160"
        y="16"
        width="104"
        height="52"
        rx="8"
        strokeWidth="1"
        style={{ fill: 'var(--bg)', stroke: 'var(--accent)' }}
      />
      <rect x="168" y="24" width="52" height="4.5" rx="2.25" style={{ fill: 'var(--accent)' }} />
      <rect x="168" y="33" width="84" height="4" rx="2" style={{ fill: 'var(--text)' }} />
      <rect x="168" y="43" width="88" height="16" rx="5" style={{ fill: 'var(--panel2)' }} />
      <rect x="174" y="49" width="64" height="4" rx="2" style={{ fill: 'var(--text-3)' }} />

      <rect
        x="160"
        y="76"
        width="104"
        height="56"
        rx="8"
        strokeWidth="1"
        style={{ fill: 'var(--bg)', stroke: 'var(--border)' }}
      />
      <rect x="168" y="84" width="58" height="12" rx="6" style={{ fill: 'var(--goodbg)' }} />
      <circle cx="175" cy="90" r="2.5" style={{ fill: 'var(--good)' }} />
      <rect x="181" y="88" width="38" height="4" rx="2" style={{ fill: 'var(--good)' }} />
      <rect x="168" y="102" width="76" height="4" rx="2" style={{ fill: 'var(--text-2)' }} />
      <rect x="168" y="110" width="56" height="4" rx="2" style={{ fill: 'var(--text-3)' }} />
      <rect x="168" y="118" width="44" height="4" rx="2" style={{ fill: 'var(--text-3)' }} />
    </svg>
  );
}

function readCalendlyTarget(): CalendlyHashTarget {
  return calendlyTargetFromLocation(window.location) ?? { tab: 'events' };
}

/**
 * Meetings — the owner scheduling surface. Set a weekly availability schedule,
 * publish shareable event-type links, and manage incoming bookings.
 *
 * Tabs sync to the URL hash (`/learn#scheduling/availability`, or the legacy
 * `/calendly#availability`) so each section is deep-linkable and survives
 * reloads; `replaceState` keeps Back for leaving the page, not for retracing tab
 * clicks. `#scheduling/bookings/{id}` opens a booking.
 */
export function CalendlyPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { goHome } = useWorkspaceNavigation();
  const { configured, isAnonymous, userId } = useAuth();
  const signedIn = configured && !isAnonymous && !!userId;
  const initial = readCalendlyTarget();
  const [target, setTarget] = useState<CalendlyHashTarget>(initial);
  const tab = target.tab;
  const [visitedTabs, setVisitedTabs] = useState<Set<CalendlyTab>>(
    () => new Set<CalendlyTab>([initial.tab]),
  );
  const activeTab = TABS.find((candidate) => candidate.id === tab) ?? TABS[0]!;
  // One name for this surface: the nav entry, the route label and the document
  // title all say "Scheduling"; only this header said "Meetings".
  useAppHeader({ title: 'Scheduling', onBack: goHome, backLabel: 'Back', enabled: !embedded });
  useDocumentTitle(pageTitle(`${activeTab.label} · Scheduling`), { enabled: !embedded });

  const applyTarget = useCallback((next: CalendlyHashTarget) => {
    setTarget(next);
    setVisitedTabs((visited) => (visited.has(next.tab) ? visited : new Set(visited).add(next.tab)));
  }, []);

  useEffect(() => {
    const sync = () => applyTarget(readCalendlyTarget());
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    const unsub = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
      unsub();
    };
  }, [applyTarget]);

  const selectTab = useCallback(
    (next: CalendlyTab) => {
      applyTarget({ tab: next });
      writeCalendlyHash({ tab: next });
    },
    [applyTarget],
  );

  const selectBooking = useCallback(
    (bookingId: string | null) => {
      const next: CalendlyHashTarget = bookingId
        ? { tab: 'bookings', bookingId }
        : { tab: 'bookings' };
      applyTarget(next);
      writeCalendlyHash(next);
    },
    [applyTarget],
  );

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, current: CalendlyTab) => {
    const index = TABS.findIndex((candidate) => candidate.id === current);
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const next = TABS[nextIndex]!.id;
    selectTab(next);
    document.getElementById(tabButtonId(next))?.focus();
  };

  return (
    <div
      className="flex h-full flex-col overflow-clip bg-bg"
      aria-labelledby="scheduling-page-title"
    >
      {/* Embedded hosts (Jobs › Scheduler) own the page h1. */}
      {embedded ? (
        <h2 id="scheduling-page-title" className="sr-only">
          Scheduling
        </h2>
      ) : (
        <h1 id="scheduling-page-title" className="sr-only">
          Scheduling
        </h1>
      )}

      <div className="shrink-0 border-b border-edge bg-bg px-2 sm:px-4">
        <nav
          className={cn(
            'mx-auto flex w-full gap-0.5 overflow-x-auto',
            embedded ? 'max-w-5xl' : 'max-w-3xl',
          )}
          aria-label="Scheduling sections"
          role="tablist"
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              id={tabButtonId(t.id)}
              role="tab"
              onClick={() => selectTab(t.id)}
              onKeyDown={(event) => onTabKeyDown(event, t.id)}
              aria-selected={tab === t.id}
              aria-controls={tabPanelId(t.id)}
              tabIndex={tab === t.id ? 0 : -1}
              className={cn(
                'flex min-h-11 shrink-0 grow items-center justify-center gap-1.5 whitespace-nowrap border-b-2 px-1.5 py-2.5 text-center text-xs font-medium leading-snug transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:flex-none sm:px-3 sm:text-sm',
                tab === t.id
                  ? 'border-accent text-ink'
                  : 'border-transparent text-ink3 hover:text-ink',
              )}
            >
              <span aria-hidden="true" className="hidden shrink-0 sm:inline-flex">
                {t.icon}
              </span>
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {/* Keyed on the account: the panels hold owner data (bookings, invitee
            contacts) and only refetch when `canWrite` flips, so a sign-out or an
            account switch from another tab otherwise kept the old account's rows. */}
        <div
          key={signedIn ? `user:${userId}` : 'signed-out'}
          className={cn('mx-auto flex w-full flex-col gap-3', embedded ? 'max-w-5xl' : 'max-w-3xl')}
        >
          {!signedIn ? (
            // Scheduling is fully server-backed — nothing here saves locally, so
            // the generic "saved on this device" notice would be a false promise.
            <div className="overflow-hidden rounded-[1.25rem] border border-edge bg-panel p-4 shadow-theme-sm sm:p-5">
              <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-12">
                <div className="flex flex-col items-start gap-2.5 md:col-span-7">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-accentbg px-2.5 py-0.5 text-[0.6875rem] font-semibold uppercase tracking-wider studio-accent-ink">
                    <CalendarCheckIcon className="h-3.5 w-3.5" aria-hidden />
                    Scheduling &amp; Interview Booking
                  </span>
                  <p className="text-sm font-semibold text-ink">
                    Publish booking links and auto-provision interview rooms
                  </p>
                  <p className="min-w-0 text-xs leading-relaxed text-ink2">
                    Scheduling lives on your account. Sign in free to publish booking links, set
                    availability, and track bookings.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {[
                      'Shareable /book/ links',
                      'Auto-linked interview rooms',
                      'Timezone-smart slots',
                      'ICS & calendar invites',
                    ].map((badge) => (
                      <span
                        key={badge}
                        className="rounded-full border border-edge bg-bg px-2.5 py-0.5 text-[0.6875rem] font-medium text-ink3"
                      >
                        {badge}
                      </span>
                    ))}
                  </div>
                  <div className="pt-1">
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => openAuthDialog({ tab: 'signup', source: 'scheduling' })}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-theme border border-border-brand bg-accent px-3 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] shadow-theme-sm transition hover:opacity-90"
                    >
                      <LogInIcon className="h-3.5 w-3.5" aria-hidden /> Sign in free
                    </button>
                  </div>
                </div>
                <div className="md:col-span-5">
                  <div className="overflow-hidden rounded-lg border border-edge bg-bg p-1.5">
                    <SchedulingHeroSvg />
                  </div>
                </div>
              </div>
            </div>
          ) : null}
          {visitedTabs.has('events') ? (
            <section
              id={tabPanelId('events')}
              role="tabpanel"
              aria-labelledby={tabButtonId('events')}
              hidden={tab !== 'events'}
            >
              <EventTypesPanel
                canWrite={signedIn}
                onOpenAvailability={() => selectTab('availability')}
              />
            </section>
          ) : null}
          {visitedTabs.has('availability') ? (
            <section
              id={tabPanelId('availability')}
              role="tabpanel"
              aria-labelledby={tabButtonId('availability')}
              hidden={tab !== 'availability'}
            >
              <AvailabilityEditor canWrite={signedIn} />
            </section>
          ) : null}
          {visitedTabs.has('calendars') ? (
            <section
              id={tabPanelId('calendars')}
              role="tabpanel"
              aria-labelledby={tabButtonId('calendars')}
              hidden={tab !== 'calendars'}
            >
              <CalendarConnections canWrite={signedIn} />
            </section>
          ) : null}
          {visitedTabs.has('bookings') ? (
            <section
              id={tabPanelId('bookings')}
              role="tabpanel"
              aria-labelledby={tabButtonId('bookings')}
              hidden={tab !== 'bookings'}
            >
              <BookingsList
                canWrite={signedIn}
                selectedId={target.bookingId ?? null}
                onSelect={selectBooking}
              />
            </section>
          ) : null}
          {visitedTabs.has('insights') ? (
            <section
              id={tabPanelId('insights')}
              role="tabpanel"
              aria-labelledby={tabButtonId('insights')}
              hidden={tab !== 'insights'}
            >
              <InsightsPanel canWrite={signedIn} />
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
