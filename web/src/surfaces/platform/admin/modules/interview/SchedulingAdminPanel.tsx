import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarClockIcon, CalendarRangeIcon, ClockIcon } from 'lucide-react';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { ConfirmDialog } from '@admin/shell/overlays';
import { AvailabilityPanel } from './AvailabilityPanel';
import { BookingsPanel } from './BookingsPanel';
import { EventTypesPanel } from './EventTypesPanel';

type SchedulingTab = 'bookings' | 'event-types' | 'availability';

const SCHEDULING_TABS: readonly AdminTabOption<SchedulingTab>[] = [
  {
    id: 'bookings',
    label: 'Bookings',
    icon: CalendarClockIcon,
    info: {
      summary:
        'Reservations made through public booking links, with the selected booking’s lifecycle controls beside the list.',
      points: [
        'Search by invitee, owner or event and filter by status.',
        'Reschedule or cancel (both notify the invitee), or mark completed or no-show (terminal).',
        'Open the interview session a booking created.',
        'Export CSV of the current filter, up to 5,000 rows, audited first.',
      ],
      note: 'Every change needs Interview manage and an operator reason, saved in operation history with before and after values.',
    },
  },
  {
    id: 'event-types',
    label: 'Event types',
    icon: CalendarRangeIcon,
    info: {
      summary:
        'The bookable meeting templates — title, owner, duration, buffers, minimum notice, booking window and time zone — that public links offer.',
      points: [
        'Create an event type for an owner, edit its fields, or archive it.',
        'Switch the public link off without archiving.',
        'Export the filtered list as CSV (audited).',
      ],
      note: 'Saves send only the changed fields, so archiving or turning a link off works while the interview flag is off. Ownership cannot be reassigned.',
    },
  },
  {
    id: 'availability',
    label: 'Availability',
    icon: ClockIcon,
    info: {
      summary:
        'One owner’s weekly time blocks and date overrides — the hours their event types can be booked in.',
      points: [
        'Pick an owner, then add, edit or remove blocks per weekday; a day keeps every block it holds.',
        'Add a date override to close a day or open extra hours.',
      ],
      note: 'Weekly blocks apply in each event type’s time zone. Writes need Interview manage and a reason of at least three characters.',
    },
  },
];

const DEFAULT_TAB: SchedulingTab = 'bookings';

function readTab(params: URLSearchParams): SchedulingTab {
  const section = params.get('section');
  return SCHEDULING_TABS.find((tab) => tab.id === section)?.id ?? DEFAULT_TAB;
}

/**
 * The scheduling calendar inside Interview ops: bookings, the bookable event
 * types, and an owner's weekly availability. Reads need Interview view; every
 * write needs Interview manage (or Site Config manage) and an operator reason.
 * The open tab is `?section=`, so a reload or a shared link lands on it.
 */
export function SchedulingAdminPanel({
  onOpenSession,
}: {
  /** Opens the interview room behind a booking in the Sessions tab. */
  onOpenSession?: (sessionId: string) => void;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = readTab(searchParams);
  const [tabDirty, setTabDirty] = useState(false);
  const [pendingTab, setPendingTab] = useState<SchedulingTab | null>(null);
  const setTab = (next: SchedulingTab) =>
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        if (next === DEFAULT_TAB) params.delete('section');
        else params.set('section', next);
        return params;
      },
      { replace: true },
    );
  const openTab = (next: SchedulingTab) => {
    if (next === tab) return;
    if (tabDirty) {
      setPendingTab(next);
      return;
    }
    setTab(next);
  };
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <AdminTabs
        id="scheduling-operations"
        label="Scheduling operations"
        tabs={SCHEDULING_TABS}
        value={tab}
        onValueChange={openTab}
        className="self-start"
      />
      <div
        id={'scheduling-operations-panel-' + tab}
        role="tabpanel"
        aria-labelledby={'scheduling-operations-tab-' + tab}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto"
      >
        {tab === 'bookings' ? (
          <BookingsPanel
            onDirtyChange={setTabDirty}
            {...(onOpenSession ? { onOpenSession } : {})}
          />
        ) : null}
        {tab === 'event-types' ? <EventTypesPanel onDirtyChange={setTabDirty} /> : null}
        {tab === 'availability' ? <AvailabilityPanel onDirtyChange={setTabDirty} /> : null}
      </div>
      <ConfirmDialog
        open={pendingTab !== null}
        onClose={() => setPendingTab(null)}
        title="Discard unsaved scheduling changes?"
        description="Switching sections resets the unsaved fields in the scheduling panel you are leaving."
        confirmLabel="Discard and switch"
        destructive
        onConfirm={() => {
          if (!pendingTab) return;
          setTabDirty(false);
          setTab(pendingTab);
          setPendingTab(null);
        }}
      />
    </div>
  );
}
