import {
  CalendarClockIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  Loader2Icon,
} from 'lucide-react';
import { Button } from '@linearbits/shared/ui/formControls';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuth } from '@/platform/session/authContext';
import { useCollabBridgeStore } from '@/store/collab';
import type { CalendlyEventType } from '@/platform/api/calendlyApi';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { calendlyEventTypesQuery, isAwaitingRead } from '@/platform/api/queries/calendlyQueries';
import { useKeyedCopyFeedback } from '@/hooks/useCopyFeedback';
import {
  CALENDLY_COPY_FEEDBACK_MS,
  CalList,
  InterviewBadge,
  durationLabel,
  publicBookingUrl,
} from './calendlyUi';

/** How many links to surface inline before deferring to the scheduling page. */
const MAX_INLINE_LINKS = 3;

/**
 * Profile surface for the scheduler: the owner's shareable booking links, so
 * they can grab one without first navigating to the scheduling page.
 */
export function ProfileSchedulingSection() {
  const openScheduling = () => useCollabBridgeStore.getState().openHub('scheduling');
  const { userId, isAnonymous, loading: authLoading } = useAuth();
  const hasAccount = !authLoading && !!userId && !isAnonymous;
  const { copiedKey: copiedId, copy: copyBookingLink } =
    useKeyedCopyFeedback<string>(CALENDLY_COPY_FEEDBACK_MS);
  // Keyed on the account, so another account signing in from another tab reads its own rows.
  const eventTypesRead = useAccountQuery(hasAccount ? calendlyEventTypesQuery : null);

  const onCopy = (et: CalendlyEventType) =>
    copyBookingLink(et.id, publicBookingUrl(et.publicToken));

  if (authLoading || (hasAccount && isAwaitingRead(eventTypesRead))) {
    return (
      <div
        role="status"
        className="flex items-center gap-2.5 rounded-2xl border border-edge/80 bg-[var(--surface-glass,var(--panel))] px-4 py-3.5 text-sm text-ink3 shadow-theme-sm [-webkit-backdrop-filter:blur(12px)] backdrop-blur-sm"
      >
        <Loader2Icon className="h-4 w-4 animate-spin text-accent" />
        Loading your booking links…
      </div>
    );
  }

  if (!hasAccount) {
    return (
      <div className="rounded-3xl border border-edge/80 bg-[var(--surface-glass,var(--panel))] p-4.5 shadow-theme-sm sm:p-5 [-webkit-backdrop-filter:blur(16px)] backdrop-blur-md">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-ink2">
              Sign in free to see your booking links.
            </p>
            <p className="mt-0.5 text-xs text-ink3">
              Booking links belong to your account. Sign in free, then open scheduling to publish
              one.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            className="shrink-0 self-start sm:self-center active:scale-95 touch-manipulation transition-transform shadow-theme-xs"
            onClick={() => openAuthDialog({ tab: 'signup', source: 'profile-scheduling' })}
          >
            Sign in free
          </Button>
        </div>
        <div
          aria-hidden="true"
          className="mt-3.5 grid grid-cols-1 gap-2.5 border-t border-edge/80 pt-3.5 sm:grid-cols-3"
        >
          {[
            { label: 'Technical Screen', detail: '45 min · Auto-creates room' },
            { label: 'System Design Loop', detail: '60 min · Whiteboard + code' },
            { label: 'Intro & Prep Chat', detail: '30 min · Calendar invite' },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-edge/80 bg-panel2/70 p-3 transition-all duration-200 hover:border-accent/30"
            >
              <p className="text-xs font-semibold text-ink">{item.label}</p>
              <p className="mt-0.5 text-[0.6875rem] text-ink3">{item.detail}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (eventTypesRead.isError) {
    return (
      <div className="rounded-3xl border border-bad/30 bg-bad/10 p-4 shadow-theme-sm sm:p-5 [-webkit-backdrop-filter:blur(12px)] backdrop-blur-sm">
        <p className="text-sm font-semibold text-bad">Couldn’t load booking links.</p>
        <p className="mt-0.5 text-xs text-ink3">
          Check your connection, then open scheduling to try again.
        </p>
        <Button
          variant="ghost"
          size="sm"
          className="mt-3 active:scale-95 touch-manipulation transition-transform"
          onClick={openScheduling}
        >
          <CalendarClockIcon className="h-3.5 w-3.5" /> Open scheduling
        </Button>
      </div>
    );
  }

  const shareable = (eventTypesRead.data ?? []).filter((e) => e.linkEnabled);

  if (shareable.length === 0) {
    return (
      <div className="rounded-3xl border border-edge/80 bg-[var(--surface-glass,var(--panel))] p-4 shadow-theme-sm sm:p-5 [-webkit-backdrop-filter:blur(16px)] backdrop-blur-md">
        <p className="text-sm font-semibold text-ink">No booking links yet.</p>
        <p className="mt-0.5 text-xs text-ink3">
          Publish a link and anyone can reserve a slot from your availability — calendar invites and
          reminders go out automatically.
        </p>
        <Button
          variant="ghost"
          size="sm"
          className="mt-3 active:scale-95 touch-manipulation transition-transform"
          onClick={openScheduling}
        >
          <CalendarClockIcon className="h-3.5 w-3.5" /> Set up scheduling
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <CalList>
        {shareable.slice(0, MAX_INLINE_LINKS).map((et) => (
          <li
            key={et.id}
            className="flex items-center justify-between gap-3 px-4 py-3 transition-colors duration-150 hover:bg-panel2/50"
          >
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-ink">
                {et.title}
                {et.kind === 'interview' ? <InterviewBadge /> : null}
              </p>
              <p className="truncate text-xs text-ink3">
                {durationLabel(et.durationMinutes)} · {publicBookingUrl(et.publicToken)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                variant="ghost"
                size="xs"
                onClick={() => void onCopy(et)}
                aria-label={
                  copiedId === et.id
                    ? `${et.title} booking link copied`
                    : `Copy ${et.title} booking link`
                }
                className="active:scale-95 touch-manipulation transition-transform"
              >
                {copiedId === et.id ? (
                  <CheckIcon className="h-3.5 w-3.5" />
                ) : (
                  <CopyIcon className="h-3.5 w-3.5" />
                )}
                {copiedId === et.id ? 'Copied' : 'Copy'}
              </Button>
              <Button
                variant="quiet"
                size="icon"
                asChild
                className="active:scale-95 touch-manipulation transition-transform"
              >
                <a
                  href={publicBookingUrl(et.publicToken)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open ${et.title} booking page`}
                >
                  <ExternalLinkIcon className="h-4 w-4" />
                </a>
              </Button>
            </div>
          </li>
        ))}
      </CalList>
      <Button
        variant="quiet"
        size="sm"
        onClick={openScheduling}
        className="active:scale-95 touch-manipulation transition-transform"
      >
        <CalendarClockIcon className="h-3.5 w-3.5" /> Manage scheduling
      </Button>
    </div>
  );
}
