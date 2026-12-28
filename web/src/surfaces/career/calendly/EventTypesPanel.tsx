import { Suspense, lazy, useMemo, useRef, useState } from 'react';
import {
  LayoutTemplateIcon,
  Link2Icon,
  PlusIcon,
  SearchIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { useKeyedCopyFeedback } from '@/hooks/useCopyFeedback';
import { Button } from '@linearbits/shared/ui/formControls';
import { useToast } from '@linearbits/shared/ui/toast';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import {
  BookingLinkLimitError,
  createEventType,
  deleteEventType,
  getAvailability,
  rotateEventTypeToken,
  updateEventType,
  type CalendlyEventType,
  type CalendlyEventTypeInput,
} from '@/platform/api/calendlyApi';
import {
  cancelAccountQuery,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { calendlyEventTypesQuery, isAwaitingRead } from '@/platform/api/queries/calendlyQueries';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import { planDisplayName, type BillingPlan } from '@/platform/api/billingApi';
import { resolvePlanAllowance } from '@/lib/billing/planAllowances';
import {
  CalBar,
  CalEmpty,
  CalList,
  CalLoading,
  browserTimezone,
  publicBookingUrl,
  CALENDLY_COPY_FEEDBACK_MS,
} from './calendlyUi';
import { ShareEventModal } from './ShareEventModal';
import type { KeptInvites } from './share/ShareInviteTab';
import { NO_EVENT_TYPES } from './eventTypePanelOptions';
import { EventTypeForm } from './EventTypeForm';
import { EventTypeRow, EventTypesGuestPreview } from './EventTypeRow';
import { knownPlaces } from './eventTypePresets';

const loadTemplateGallery = () =>
  import('./templates/EventTypeTemplateGalleryModal').then((module) => ({
    default: module.EventTypeTemplateGalleryModal,
  }));
const EventTypeTemplateGalleryModal = lazy(loadTemplateGallery);

export function EventTypesPanel({
  canWrite,
  onOpenAvailability,
}: {
  canWrite: boolean;
  onOpenAvailability?: () => void;
}) {
  const identity = useAccountIdentity();
  // Owner-only endpoint — see AvailabilityEditor. A guest gets a 401 here, not data.
  const eventTypesRead = useAccountQuery(canWrite ? calendlyEventTypesQuery : null);
  const eventTypes = eventTypesRead.data ?? NO_EVENT_TYPES;
  const loading = canWrite && isAwaitingRead(eventTypesRead);
  const loadError = canWrite && eventTypesRead.isError;
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [draftInput, setDraftInput] = useState<CalendlyEventTypeInput | null>(null);
  // The create form reads its seed once; a new seed (template, duplicate, blank)
  // has to remount it or picking one while the form is open changes nothing.
  const [draftSeq, setDraftSeq] = useState(0);
  /** What was typed in the open create form; null while it is untouched. */
  const typedDraft = useRef<CalendlyEventTypeInput | null>(null);
  const { push } = useToast();
  const places = useMemo(() => knownPlaces(eventTypes), [eventTypes]);
  const [templateGalleryOpen, setTemplateGalleryOpen] = useState(false);
  const [sharingEventType, setSharingEventType] = useState<CalendlyEventType | null>(null);
  const [keptInvites] = useState<KeptInvites>(() => new Map());
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'interview' | 'meeting'>('all');
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const { copiedKey: copiedId, copy: copyBookingLink } =
    useKeyedCopyFeedback<string>(CALENDLY_COPY_FEEDBACK_MS);
  const [moreId, setMoreId] = useState<string | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [confirmingRotateId, setConfirmingRotateId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<{
    id: string;
    kind: 'rotate' | 'toggle' | 'delete';
  } | null>(null);
  const busyActionRef = useRef(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const catalog = useOptionalEntitlements()?.catalog as BillingPlan[] | undefined;

  const { liveCount, interviewCount, meetingCount } = useMemo(() => {
    let live = 0;
    let interview = 0;
    let meeting = 0;
    for (let i = 0; i < eventTypes.length; i++) {
      const e = eventTypes[i]!;
      if (e.linkEnabled) live++;
      if (e.kind === 'interview') interview++;
      else if (e.kind === 'meeting') meeting++;
    }
    return { liveCount: live, interviewCount: interview, meetingCount: meeting };
  }, [eventTypes]);

  const filteredEventTypes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return eventTypes.filter((et) => {
      if (kindFilter !== 'all' && et.kind !== kindFilter) return false;
      if (!query) return true;
      return (
        et.title.toLowerCase().includes(query) ||
        et.description.toLowerCase().includes(query) ||
        et.location.toLowerCase().includes(query)
      );
    });
  }, [eventTypes, kindFilter, searchQuery]);

  // A write caches its effect for the account that made it (every reader of the
  // list sees it), after cancelling a read in flight that would paint it back.
  const setEventTypes = (update: (list: CalendlyEventType[]) => CalendlyEventType[]) =>
    setAccountQueryData(identity, calendlyEventTypesQuery, (current) => update(current ?? []));
  const supersedeRead = () => void cancelAccountQuery(identity, calendlyEventTypesQuery);

  const onCreate = async (input: CalendlyEventTypeInput): Promise<boolean> => {
    if (!canWrite) return false;
    let created: CalendlyEventType | null;
    supersedeRead();
    try {
      created = await createEventType(input);
    } catch (err) {
      if (!(err instanceof BookingLinkLimitError)) throw err;
      closeForm();
      setActionError(err.message);
      if (!err.denial.minPlan) return false;
      const proLinks = resolvePlanAllowance(catalog, 'pro', 'booking_links');
      const proName = planDisplayName('pro', catalog);
      premiumUpgrade?.open({
        source: 'scheduling-link-limit',
        planId: 'pro',
        title: 'Publish more booking links',
        lede: `${err.message} ${
          proLinks && proLinks.limit > 0
            ? `${proName} keeps up to ${proLinks.limit} links live at once.`
            : `${proName} keeps more links live at once.`
        }`,
      });
      return false;
    }
    if (!created) return false;
    setEventTypes((prev) => [created, ...prev]);
    closeForm();
    return true;
  };

  const startCreate = async () => {
    if (!canWrite || checkingAvailability) return;
    setCheckingAvailability(true);
    setActionError(null);
    const availability = await getAvailability();
    setCheckingAvailability(false);
    if (!availability) {
      setActionError('Couldn’t check your availability. Please try again.');
      return;
    }
    if (availability.rules.length === 0) {
      setActionError('Publish your weekly availability before creating a shareable link.');
      onOpenAvailability?.();
      return;
    }
    setDraftInput(null);
    setEditing('new');
  };

  const openTemplateGallery = async () => {
    if (!canWrite || checkingAvailability) return;
    setCheckingAvailability(true);
    setActionError(null);
    void loadTemplateGallery().catch(() => undefined);
    const availability = await getAvailability();
    setCheckingAvailability(false);
    if (!availability) {
      setActionError('Couldn’t check your availability. Please try again.');
      return;
    }
    if (availability.rules.length === 0) {
      setActionError('Publish your weekly availability before creating a shareable link.');
      onOpenAvailability?.();
      return;
    }
    setTemplateGalleryOpen(true);
  };

  /** Open the create form on these values, with a way back to anything typed there before. */
  const seedForm = (input: CalendlyEventTypeInput | null, message: string) => {
    const typed = editing === 'new' ? typedDraft.current : null;
    typedDraft.current = null;
    setDraftInput(input);
    setDraftSeq((seq) => seq + 1);
    setEditing('new');
    if (!typed) return;
    push(message, 'info', {
      label: 'Undo',
      onClick: () => {
        typedDraft.current = typed;
        setDraftInput(typed);
        setDraftSeq((seq) => seq + 1);
        setEditing('new');
      },
    });
  };

  const closeForm = () => {
    typedDraft.current = null;
    setEditing(null);
    setDraftInput(null);
  };

  const onDuplicate = (et: CalendlyEventType) => {
    const copy: CalendlyEventTypeInput = {
      title: `${et.title} (Copy)`,
      durationMinutes: et.durationMinutes,
      timezone: et.timezone,
      location: et.location,
      description: et.description,
      kind: et.kind,
      bufferBeforeMin: et.bufferBeforeMin,
      bufferAfterMin: et.bufferAfterMin,
      minNoticeMin: et.minNoticeMin,
      maxAdvanceDays: et.maxAdvanceDays,
      color: et.color,
    };
    seedForm(copy, `Replaced the form with a copy of “${et.title}”`);
  };

  const onUpdate =
    (id: string) =>
    async (input: CalendlyEventTypeInput): Promise<boolean> => {
      if (!canWrite) return false;
      supersedeRead();
      const updated = await updateEventType(id, input);
      if (!updated) return false;
      setEventTypes((prev) => prev.map((e) => (e.id === id ? updated : e)));
      setEditing(null);
      return true;
    };

  const onCopy = (et: CalendlyEventType) =>
    copyBookingLink(et.id, publicBookingUrl(et.publicToken));

  const onRotate = async (et: CalendlyEventType) => {
    if (!canWrite || busyActionRef.current) return;
    busyActionRef.current = true;
    setConfirmingRotateId(null);
    setActionError(null);
    setBusyAction({ id: et.id, kind: 'rotate' });
    supersedeRead();
    try {
      const updated = await rotateEventTypeToken(et.id);
      if (updated) setEventTypes((prev) => prev.map((e) => (e.id === et.id ? updated : e)));
      else setActionError('Couldn’t rotate that link. Please try again.');
    } catch {
      setActionError('Couldn’t rotate that link. Please try again.');
    } finally {
      busyActionRef.current = false;
      setBusyAction(null);
    }
  };

  const onToggleLink = async (et: CalendlyEventType) => {
    if (!canWrite || busyActionRef.current) return;
    busyActionRef.current = true;
    setActionError(null);
    setBusyAction({ id: et.id, kind: 'toggle' });
    supersedeRead();
    try {
      const updated = await updateEventType(et.id, { linkEnabled: !et.linkEnabled });
      if (updated) setEventTypes((prev) => prev.map((e) => (e.id === et.id ? updated : e)));
      else setActionError('Couldn’t update that link. Please try again.');
    } catch {
      setActionError('Couldn’t update that link. Please try again.');
    } finally {
      busyActionRef.current = false;
      setBusyAction(null);
    }
  };

  const onDelete = async (et: CalendlyEventType) => {
    if (!canWrite || busyActionRef.current) return;
    busyActionRef.current = true;
    setConfirmingDeleteId(null);
    setActionError(null);
    // Remember where the row sat so a failed delete can restore it in place.
    const index = eventTypes.findIndex((e) => e.id === et.id);
    const removeRow = () => setEventTypes((prev) => prev.filter((e) => e.id !== et.id));
    supersedeRead();
    removeRow();
    setBusyAction({ id: et.id, kind: 'delete' });
    const restore = () => {
      setActionError('Couldn’t archive that event type. Please try again.');
      setEventTypes((prev) => {
        if (prev.some((e) => e.id === et.id)) return prev;
        const next = [...prev];
        next.splice(index < 0 ? prev.length : index, 0, et);
        return next;
      });
    };
    try {
      // Removed again on success: a read cancelled above may have put it back.
      if (await deleteEventType(et.id)) removeRow();
      else restore();
    } catch {
      restore();
    } finally {
      busyActionRef.current = false;
      setBusyAction(null);
    }
  };

  const toggleMore = (id: string) => {
    setConfirmingDeleteId(null);
    setConfirmingRotateId(null);
    setMoreId((current) => (current === id ? null : id));
  };

  if (loading) return <CalLoading />;

  if (loadError) {
    return (
      <CalEmpty
        icon={<TriangleAlertIcon />}
        title="Couldn’t load your event types"
        body="Something went wrong loading your event types. Check your connection and try again."
        action={
          <Button variant="ghost" size="sm" onClick={() => void eventTypesRead.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {actionError ? (
        <p
          role="alert"
          className="rounded-theme border border-edge bg-badbg px-3 py-2 text-sm text-bad"
        >
          {actionError}
        </p>
      ) : null}

      {editing !== 'new' ? (
        <CalBar
          meta={
            eventTypes.length > 0
              ? `${countLabel(eventTypes.length, 'event type')} · ${liveCount} live`
              : !canWrite
                ? 'Sign in free to create and share bookable event links.'
                : undefined
          }
        >
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void openTemplateGallery()}
              disabled={!canWrite || checkingAvailability}
              className="gap-1.5"
            >
              <LayoutTemplateIcon aria-hidden className="h-3.5 w-3.5" /> Templates
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void startCreate()}
              loading={checkingAvailability}
              disabled={!canWrite}
            >
              {!checkingAvailability ? <PlusIcon className="h-3.5 w-3.5" /> : null} New event type
            </Button>
          </div>
        </CalBar>
      ) : (
        <EventTypeForm
          key={draftSeq}
          initial={draftInput ?? undefined}
          places={places}
          onCancel={closeForm}
          onSubmit={onCreate}
          onOpenTemplates={() => setTemplateGalleryOpen(true)}
          onDraftChange={(input) => {
            typedDraft.current = input;
          }}
        />
      )}

      {eventTypes.length > 0 && editing !== 'new' ? (
        <div className="flex flex-col gap-2 rounded-theme border border-edge bg-panel p-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search event types..."
              aria-label="Search event types"
              className="w-full rounded-md border border-edge bg-bg py-1.5 pl-8 pr-7 text-xs text-ink placeholder:text-ink3 outline-none focus:border-accent"
            />
            {searchQuery ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink3 hover:text-ink"
                aria-label="Clear search"
              >
                <XIcon className="h-3 w-3" />
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-1 self-start sm:self-auto">
            <button
              tabIndex={0}
              type="button"
              onClick={() => setKindFilter('all')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition',
                kindFilter === 'all'
                  ? 'bg-accent text-[var(--accent-contrast)]'
                  : 'bg-panel2 text-ink3 hover:text-ink',
              )}
            >
              All ({eventTypes.length})
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setKindFilter('interview')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition',
                kindFilter === 'interview'
                  ? 'bg-accent text-[var(--accent-contrast)]'
                  : 'bg-panel2 text-ink3 hover:text-ink',
              )}
            >
              Interviews ({interviewCount})
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setKindFilter('meeting')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition',
                kindFilter === 'meeting'
                  ? 'bg-accent text-[var(--accent-contrast)]'
                  : 'bg-panel2 text-ink3 hover:text-ink',
              )}
            >
              Meetings ({meetingCount})
            </button>
          </div>
        </div>
      ) : null}

      {eventTypes.length === 0 && editing !== 'new' ? (
        <>
          <CalEmpty
            icon={<Link2Icon />}
            title={canWrite ? 'Create your first event type' : 'No event types yet'}
            body="Publish your weekly availability, then start from a template or set up your own booking link."
            action={
              canWrite ? (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button variant="primary" size="sm" onClick={() => void openTemplateGallery()}>
                    <LayoutTemplateIcon aria-hidden className="h-3.5 w-3.5" /> Browse templates
                  </Button>
                  {onOpenAvailability ? (
                    <Button variant="ghost" size="sm" onClick={onOpenAvailability}>
                      Set availability
                    </Button>
                  ) : null}
                </div>
              ) : undefined
            }
          />
          {!canWrite ? <EventTypesGuestPreview /> : null}
        </>
      ) : null}

      {filteredEventTypes.length > 0 ? (
        <CalList>
          {filteredEventTypes.map((et) =>
            editing === et.id ? (
              <li key={et.id} className="p-3">
                <EventTypeForm
                  initial={et}
                  places={places}
                  onCancel={() => setEditing(null)}
                  onSubmit={onUpdate(et.id)}
                />
              </li>
            ) : (
              <EventTypeRow
                key={et.id}
                eventType={et}
                copied={copiedId === et.id}
                moreOpen={moreId === et.id}
                confirmingRotate={confirmingRotateId === et.id}
                confirmingDelete={confirmingDeleteId === et.id}
                busyAction={busyAction}
                onCopy={() => void onCopy(et)}
                onShare={() => setSharingEventType(et)}
                onEdit={() => setEditing(et.id)}
                onToggleMore={() => toggleMore(et.id)}
                onDuplicate={() => onDuplicate(et)}
                onRequestRotate={() => setConfirmingRotateId(et.id)}
                onCancelRotate={() => setConfirmingRotateId(null)}
                onConfirmRotate={() => void onRotate(et)}
                onRequestDelete={() => setConfirmingDeleteId(et.id)}
                onCancelDelete={() => setConfirmingDeleteId(null)}
                onConfirmDelete={() => void onDelete(et)}
                onToggleLink={() => void onToggleLink(et)}
              />
            ),
          )}
        </CalList>
      ) : eventTypes.length > 0 && filteredEventTypes.length === 0 ? (
        <CalEmpty
          icon={<SearchIcon />}
          title="No matching event types"
          body={`No event types found matching "${searchQuery}".`}
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setKindFilter('all');
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : null}

      {templateGalleryOpen ? (
        <Suspense fallback={null}>
          <EventTypeTemplateGalleryModal
            open
            timezone={browserTimezone()}
            places={places}
            onClose={() => setTemplateGalleryOpen(false)}
            onUse={(input, template, answered) => {
              setTemplateGalleryOpen(false);
              seedForm(input, `Replaced the form with “${template.title}”`);
              // Answers typed on the way here are as much their work as the form is.
              if (answered) typedDraft.current = input;
            }}
            onStartBlank={() => {
              setTemplateGalleryOpen(false);
              seedForm(null, 'Cleared the form');
            }}
          />
        </Suspense>
      ) : null}

      {/* Keyed per event: one candidate's prefilled name and email must not
          carry into the link shared for the next event (or the next opening). */}
      <ShareEventModal
        key={sharingEventType?.id ?? 'closed'}
        open={Boolean(sharingEventType)}
        eventType={sharingEventType}
        onClose={() => setSharingEventType(null)}
        keptInvites={keptInvites}
      />
    </div>
  );
}
