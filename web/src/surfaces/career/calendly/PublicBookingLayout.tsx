import { memo, useEffect, useMemo, type ReactNode } from 'react';
import {
  CalendarDaysIcon,
  CalendarPlusIcon,
  ClockIcon,
  DownloadIcon,
  GlobeIcon,
  MapPinIcon,
  MessagesSquareIcon,
  SparklesIcon,
} from 'lucide-react';
import { Button } from '@linearbits/shared/ui/formControls';
import { getAppBasePath } from '@/lib/navigation/appRoute';
import { cn } from '@/lib/utils/cn';
import { bookingIcsUrl, type CalendlyPublicEventType } from '@/platform';
import { BrandLogo, BrandWordmark } from '@/shell/BrandLogo';
import { CalAvatar, durationLabel, googleCalendarUrl, outlookCalendarUrl } from './calendlyUi';

export const BOOKING_ACTION_HEIGHT = 'min-h-11 pointer-fine:min-h-9';

export function PublicBookingFrame({
  children,
  managing = false,
}: {
  children: ReactNode;
  managing?: boolean;
}) {
  const isEmbed =
    typeof window !== 'undefined' &&
    (() => {
      try {
        const sp = new URLSearchParams(window.location.search);
        if (sp.get('embed') === '1' || sp.get('embed') === 'true') return true;
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const sp = new URLSearchParams(window.location.search);
      const themeParam = sp.get('theme');
      if (themeParam === 'dark') {
        document.documentElement.classList.add('dark');
      } else if (themeParam === 'light') {
        document.documentElement.classList.remove('dark');
      }
    } catch {
      // ignore
    }
  }, []);

  return (
    <div
      className={cn(
        'flex h-full min-h-0 min-w-0 flex-col overflow-clip bg-bg text-ink',
        isEmbed && 'bg-transparent',
      )}
    >
      {!isEmbed && (
        <header className="shrink-0 border-b border-edge bg-(--studio-rail) pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex min-h-(--studio-header-h) w-full max-w-3xl items-center gap-2 ps-[max(0.75rem,env(safe-area-inset-left))] pe-[max(0.75rem,env(safe-area-inset-right))] sm:px-6">
            <a
              href={`${getAppBasePath()}/`}
              aria-label="LinearBits home"
              className="inline-flex min-h-(--studio-control-h) min-w-0 items-center gap-2 rounded-md font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            >
              <BrandLogo size="sm" />
              <BrandWordmark />
            </a>
            <span aria-hidden className="studio-path-divider" />
            <span className="inline-flex min-w-0 items-center gap-1.5 text-[length:var(--studio-nav-font)] font-medium text-ink2">
              <CalendarDaysIcon className="size-4 shrink-0 text-accent" aria-hidden="true" />
              {managing ? 'Manage booking' : 'Scheduling'}
            </span>
          </div>
        </header>
      )}
      <div
        className={cn(
          'min-h-0 flex-1 overflow-y-auto overscroll-contain',
          isEmbed
            ? 'p-2 sm:p-4'
            : 'ps-[max(0.75rem,env(safe-area-inset-left))] pe-[max(0.75rem,env(safe-area-inset-right))] pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:py-8',
        )}
      >
        <div className="mx-auto w-full max-w-3xl [overflow-wrap:anywhere]">{children}</div>
      </div>
    </div>
  );
}

export function BookingLoading() {
  return (
    <div className="flex items-center justify-center py-20" role="status">
      <span
        aria-hidden
        className="h-5 w-5 animate-spin rounded-full border-2 border-edge border-t-accent motion-reduce:animate-none"
      />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export function BookingNotice({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto mt-10 flex max-w-sm flex-col items-center gap-3 text-center">
      <span
        aria-hidden="true"
        className="grid size-12 place-items-center rounded-lg bg-panel2 text-ink3 [&>svg]:size-5"
      >
        {icon}
      </span>
      <div>
        <h1 className="font-semibold text-ink">{title}</h1>
        <p className="mt-1 text-sm text-ink3">{body}</p>
      </div>
      {action}
    </div>
  );
}

/** One card, two panes: what you're booking on the left, what you do on the right. */
export function BookingCard({ info, children }: { info: ReactNode; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[1.25rem] border border-edge bg-panel shadow-theme-sm md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="min-w-0 border-b border-edge p-3 sm:p-5 md:border-e md:border-b-0">
        {info}
      </aside>
      <section className="min-w-0 p-3 sm:p-5">{children}</section>
    </div>
  );
}

export function BookingEventInfo({
  title,
  ownerName,
  durationMinutes,
  timezone,
  location,
  description,
  kind,
}: {
  title: string;
  ownerName?: string | undefined;
  durationMinutes?: number | undefined;
  timezone?: string | undefined;
  location?: string | undefined;
  description?: string | undefined;
  kind?: CalendlyPublicEventType['kind'] | undefined;
}) {
  return (
    <div>
      {ownerName ? (
        <div className="mb-2 flex items-center gap-2">
          <CalAvatar name={ownerName} seed={ownerName} className="h-7 w-7 text-xs" />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-ink">{ownerName}</p>
            <span className="text-[0.625rem] text-ink3">Host</span>
          </div>
        </div>
      ) : null}
      <h1 className="mt-0.5 text-lg font-semibold leading-snug text-ink">{title}</h1>
      {kind === 'interview' ? (
        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-accentbg px-2.5 py-0.5 text-xs font-semibold studio-accent-ink">
          <MessagesSquareIcon className="h-3.5 w-3.5" /> Interactive Studio
        </div>
      ) : null}
      <ul className="mt-3 flex flex-col gap-1.5 text-sm text-ink2">
        {durationMinutes ? (
          <li className="flex items-center gap-2">
            <ClockIcon aria-hidden className="h-4 w-4 shrink-0 text-ink3" />
            {durationLabel(durationMinutes)}
          </li>
        ) : null}
        {location ? (
          <li className="flex items-start gap-2">
            <MapPinIcon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink3" />
            <span className="min-w-0 break-words">{location}</span>
          </li>
        ) : null}
        {timezone ? (
          <li className="flex items-center gap-2 text-ink3">
            <GlobeIcon aria-hidden className="h-4 w-4 shrink-0" />
            <span className="min-w-0 break-words">{timezone}</span>
          </li>
        ) : null}
      </ul>
      {description ? (
        <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ink2">{description}</p>
      ) : null}
      {kind === 'interview' ? (
        <div className="mt-4 rounded-lg border border-edge bg-panel2 p-3 text-xs text-ink2">
          <p className="flex items-center gap-1 font-semibold text-ink">
            <SparklesIcon className="h-3.5 w-3.5 text-accent" /> Candidate Prep
          </p>
          <p className="mt-1 text-[0.6875rem] leading-relaxed text-ink3">
            Live coding environment with multi-language execution and whiteboard canvas.
          </p>
        </div>
      ) : null}
    </div>
  );
}

/** Google / Outlook deep-links + a downloadable .ics for a confirmed booking. */
export const AddToCalendar = memo(function AddToCalendar({
  title,
  startUtc,
  endUtc,
  location,
  details,
  manageToken,
  center,
}: {
  title: string;
  startUtc: string;
  endUtc: string;
  location?: string | undefined;
  details?: string | undefined;
  manageToken: string;
  center?: boolean;
}) {
  const { gUrl, oUrl, icsUrl } = useMemo(() => {
    const ev = { title, startUtc, endUtc, location, details };
    return {
      gUrl: googleCalendarUrl(ev),
      oUrl: outlookCalendarUrl(ev),
      icsUrl: bookingIcsUrl(manageToken),
    };
  }, [title, startUtc, endUtc, location, details, manageToken]);

  return (
    <div>
      <p className={cn('mb-1.5 text-xs font-medium text-ink2', center && 'text-center')}>
        Add to calendar
      </p>
      <div className={cn('flex flex-wrap items-center gap-1.5', center && 'justify-center')}>
        <Button variant="ghost" size="sm" className={BOOKING_ACTION_HEIGHT} asChild>
          <a href={gUrl} target="_blank" rel="noreferrer">
            <CalendarPlusIcon className="h-3.5 w-3.5" /> Google
          </a>
        </Button>
        <Button variant="ghost" size="sm" className={BOOKING_ACTION_HEIGHT} asChild>
          <a href={oUrl} target="_blank" rel="noreferrer">
            <CalendarPlusIcon className="h-3.5 w-3.5" /> Outlook
          </a>
        </Button>
        <Button variant="ghost" size="sm" className={BOOKING_ACTION_HEIGHT} asChild>
          <a href={icsUrl}>
            <DownloadIcon className="h-3.5 w-3.5" /> .ics
          </a>
        </Button>
      </div>
    </div>
  );
});
