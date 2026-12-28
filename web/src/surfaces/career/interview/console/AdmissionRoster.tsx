import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { CheckIcon, UserXIcon, Loader2Icon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { Button } from '@linearbits/shared/ui/formControls';
import {
  approveInterviewParticipant,
  kickInterviewParticipant,
  listInterviewParticipants,
  type InterviewParticipant,
  type InterviewRosterCounts,
} from '@/platform/api/interviewApi';
import type { UsageLimitDenial } from '@/platform/api/usageLimitApi';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';

/** The host's board_guests allowance is full (migration 301; the admin sets it). */
function guestLimitMessage({ limit, minPlan }: UsageLimitDenial): string {
  if (limit <= 0) return 'Your plan does not include guests on this board.';
  return `Your plan admits ${limit} ${limit === 1 ? 'guest' : 'guests'} per board. Remove one${minPlan ? ', or upgrade for more' : ' to admit another'}.`;
}

const POLL_MS = 3000;
const POLL_MAX_MS = 30_000;
const ROSTER_STALE = 'Can’t reach the room roster — retrying. Waiting guests may not be listed.';

interface RosterSnapshot {
  rows: InterviewParticipant[];
  pollError: string | null;
  /**
   * How many guests each state really holds. The server sends a bounded page,
   * so a flooded waiting room can hold more than `rows` shows. Null from an
   * older server, which sent everything.
   */
  counts: InterviewRosterCounts | null;
  /** How many guests the waiting room takes before new ones are turned away. */
  pendingCap: number | null;
}

const EMPTY_ROSTER: RosterSnapshot = { rows: [], pollError: null, counts: null, pendingCap: null };

/**
 * One roster per session for the whole tab. The board's topbar alert, the
 * Shared Desk and the console's Room panel each mounted their own copy: a
 * hosted board polled the endpoint twice every 3s, and admitting a guest in
 * one copy left the other showing them waiting until its own next poll.
 */
interface RosterSlot {
  snapshot: RosterSnapshot;
  listeners: Set<() => void>;
  /** Mounted copies that want the poll running. */
  pollers: number;
  /** The running poll loop; a stopped loop sees it replaced and exits. */
  loop: object | null;
  timer: number | undefined;
  /** Reads that failed in a row: drives the backoff and the stale label. */
  failures: number;
  /** Read generation: a slow response that lands after a newer one must not overwrite it. */
  gen: number;
}

const ROSTER_SLOTS_TOKEN = createRuntimeToken<Map<string, RosterSlot>>(
  'career/admission-roster-slots',
);

function createRosterSlots(runtime: AppRuntime): Map<string, RosterSlot> {
  const slots = new Map<string, RosterSlot>();
  runtime.onAccountReset(() => {
    for (const slot of slots.values()) {
      slot.loop = null;
      if (slot.timer !== undefined) window.clearTimeout(slot.timer);
      slot.timer = undefined;
      slot.gen += 1;
      slot.listeners.clear();
    }
    slots.clear();
  });
  return slots;
}

function getRosterSlots(runtime: AppRuntime): Map<string, RosterSlot> {
  return runtime.get(ROSTER_SLOTS_TOKEN, createRosterSlots);
}

function rosterSlot(rosterSlots: Map<string, RosterSlot>, sessionId: string): RosterSlot {
  let slot = rosterSlots.get(sessionId);
  if (!slot) {
    slot = {
      snapshot: EMPTY_ROSTER,
      listeners: new Set(),
      pollers: 0,
      loop: null,
      timer: undefined,
      failures: 0,
      gen: 0,
    };
    rosterSlots.set(sessionId, slot);
  }
  return slot;
}

function releaseRosterSlot(
  rosterSlots: Map<string, RosterSlot>,
  sessionId: string,
  slot: RosterSlot,
): void {
  if (slot.listeners.size > 0 || slot.pollers > 0) return;
  if (rosterSlots.get(sessionId) === slot) rosterSlots.delete(sessionId);
}

function setRosterSnapshot(slot: RosterSlot, patch: Partial<RosterSnapshot>): void {
  slot.snapshot = { ...slot.snapshot, ...patch };
  for (const listener of [...slot.listeners]) listener();
}

/**
 * Keep the last-known rows — the fix is to label them stale, not to blank
 * them. One blip stays silent; a second means the roster is not arriving, and
 * an empty roster is otherwise indistinguishable from "nobody waiting" while
 * the candidate sits behind the admission banner.
 */
function noteRosterFailure(slot: RosterSlot): void {
  slot.failures += 1;
  if (slot.failures >= 2 && slot.snapshot.pollError !== ROSTER_STALE) {
    setRosterSnapshot(slot, { pollError: ROSTER_STALE });
  }
}

async function refreshRoster(
  rosterSlots: Map<string, RosterSlot>,
  sessionId: string,
): Promise<void> {
  // An admit that settles after every copy left must not leave behind a slot
  // nobody releases (the next mount would open on its rows).
  const slot = rosterSlots.get(sessionId);
  if (!slot) return;
  const gen = ++slot.gen;
  let result;
  try {
    result = await listInterviewParticipants(sessionId);
  } catch {
    if (gen === slot.gen) noteRosterFailure(slot);
    return;
  }
  if (gen !== slot.gen) return;
  if (!result.ok || !result.data) {
    noteRosterFailure(slot);
    return;
  }
  slot.failures = 0;
  setRosterSnapshot(slot, {
    rows: result.data,
    pollError: null,
    counts: result.counts ?? null,
    pendingCap: result.pendingCap ?? null,
  });
}

/**
 * One request in flight at a time, re-armed after each answer. While the
 * roster endpoint keeps failing the gap doubles (3s, 6s, 12s, 24s, then a 30s
 * cap) instead of hitting a down API twenty times a minute. Ref-counted: the
 * first copy starts it, the last one to go stops it.
 */
function startRosterPoll(rosterSlots: Map<string, RosterSlot>, sessionId: string): () => void {
  const slot = rosterSlot(rosterSlots, sessionId);
  slot.pollers += 1;
  if (slot.pollers === 1) {
    const loop = {};
    slot.loop = loop;
    slot.failures = 0;
    const tick = async () => {
      slot.timer = undefined;
      if (slot.loop !== loop) return;
      // A backgrounded host tab has nobody to admit anyone; don't poll it.
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        try {
          await refreshRoster(rosterSlots, sessionId);
        } catch {
          slot.failures += 1;
        }
      }
      if (slot.loop !== loop) return;
      const backoff = 2 ** Math.min(slot.failures, 4);
      slot.timer = window.setTimeout(() => void tick(), Math.min(POLL_MAX_MS, POLL_MS * backoff));
    };
    void tick();
  }
  return () => {
    slot.pollers -= 1;
    if (slot.pollers > 0) return;
    slot.loop = null;
    if (slot.timer !== undefined) window.clearTimeout(slot.timer);
    slot.timer = undefined;
    // A read still out when the last copy leaves must not land.
    slot.gen += 1;
    releaseRosterSlot(rosterSlots, sessionId, slot);
  };
}

/**
 * Host-facing admit list: pending join requests + kick for approved guests.
 */
export function AdmissionRoster({ compact = false }: { compact?: boolean }) {
  const runtime = useAppRuntime();
  const { session, isHost, isCollaborating } = useCanvasCollab();
  const sessionId = session.sessionId;
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!sessionId) return () => {};
      const rosterSlots = getRosterSlots(runtime);
      const slot = rosterSlot(rosterSlots, sessionId);
      slot.listeners.add(listener);
      return () => {
        slot.listeners.delete(listener);
        releaseRosterSlot(rosterSlots, sessionId, slot);
      };
    },
    [runtime, sessionId],
  );
  const readRoster = useCallback(
    () =>
      sessionId ? (getRosterSlots(runtime).get(sessionId)?.snapshot ?? EMPTY_ROSTER) : EMPTY_ROSTER,
    [runtime, sessionId],
  );
  const { rows, pollError, counts, pendingCap } = useSyncExternalStore(
    subscribe,
    readRoster,
    readRoster,
  );
  // Per guest: one shared id let an earlier request's finish re-enable the
  // buttons of a guest whose admit or kick was still in flight.
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);
  // Removing a guest who is in the room ejects them at once (often the
  // candidate, and Kick sits beside Admit): it asks first.
  const [confirmKickId, setConfirmKickId] = useState<string | null>(null);
  const premiumUpgrade = useOptionalPremiumUpgrade();
  // `error` carries an approve/kick failure the host just caused in this copy;
  // the shared roster's `pollError` is a background poll's, and neither
  // overwrites the other.
  const sessionRef = useRef(sessionId);
  sessionRef.current = sessionId;

  const refresh = useCallback(async () => {
    if (!sessionId || !isHost) return;
    await refreshRoster(getRosterSlots(runtime), sessionId);
  }, [isHost, runtime, sessionId]);

  useEffect(() => {
    setBusyIds(new Set());
    setError(null);
    setConfirmKickId(null);
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId || !isHost || !isCollaborating) return;
    return startRosterPoll(getRosterSlots(runtime), sessionId);
  }, [runtime, sessionId, isHost, isCollaborating]);

  if (!isHost || !sessionId || !isCollaborating) return null;

  const pending = rows.filter((r) => r.role !== 'host' && r.admissionStatus === 'pending');
  const approved = rows.filter((r) => r.role !== 'host' && r.admissionStatus === 'approved');
  // Listed so a guest removed by mistake can be let back in without rotating the link.
  const kicked = rows.filter((r) => r.role !== 'host' && r.admissionStatus === 'kicked');
  // The page is bounded: what each state holds past it, and whether new
  // guests are being turned away at the door.
  const pendingTotal = Math.max(counts?.pending ?? 0, pending.length);
  const morePending = pendingTotal - pending.length;
  const moreApproved = Math.max(0, (counts?.approved ?? 0) - approved.length);
  const moreKicked = Math.max(0, (counts?.kicked ?? 0) - kicked.length);
  const waitingRoomFull = pendingCap != null && pendingCap > 0 && pendingTotal >= pendingCap;
  // Self-gating on the healthy-but-empty case is deliberate (RoomControlsPanel
  // relies on it), but not when there is something to say.
  const act = async (profileId: string, action: 'approve' | 'kick') => {
    if (!sessionId || busyIds.has(profileId)) return;
    setBusyIds((current) => new Set(current).add(profileId));
    setError(null);
    let result;
    try {
      result =
        action === 'approve'
          ? await approveInterviewParticipant(sessionId, profileId)
          : await kickInterviewParticipant(sessionId, profileId);
    } catch {
      if (sessionRef.current === sessionId) {
        setError(action === 'approve' ? 'Could not approve.' : 'Could not kick.');
      }
      return;
    } finally {
      if (sessionRef.current === sessionId) {
        setBusyIds((current) => {
          const next = new Set(current);
          next.delete(profileId);
          return next;
        });
      }
    }
    if (sessionRef.current !== sessionId) return;
    if (!result.ok) {
      if (action === 'approve' && result.usageLimit) {
        const message = guestLimitMessage(result.usageLimit);
        setError(message);
        premiumUpgrade?.open({
          source: 'interview-guest-limit',
          planId: 'pro',
          title: 'Bring more guests onto the board',
          lede: message,
        });
        return;
      }
      setError(action === 'approve' ? 'Could not approve.' : 'Could not kick.');
      return;
    }
    const updated = result.data;
    const slot = getRosterSlots(runtime).get(sessionId);
    if (updated && slot) {
      // Every copy of the roster shows the guest's new state at once.
      setRosterSnapshot(slot, {
        rows: slot.snapshot.rows.map((row) => (row.profileId === profileId ? updated : row)),
      });
    }
    await refresh();
  };

  if (compact) {
    const first = pending[0];
    if (!first && !pollError && !error) return null;
    return (
      <div
        className={cn(
          'interview-admission-alert flex max-w-full shrink-0 flex-wrap items-center gap-1.5 rounded-theme border px-2 py-1',
          first
            ? 'border-warn/50 bg-warnbg text-warn'
            : 'border-border bg-card text-muted-foreground',
          chromeText.xs,
        )}
        data-testid="interview-admission-alert"
      >
        {first ? (
          <>
            <span role="status" className="max-w-28 truncate font-medium">
              {first.displayName || 'Guest'} waiting
              {pendingTotal > 1 ? ` +${pendingTotal - 1}` : ''}
              {waitingRoomFull ? ' · room full' : ''}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busyIds.has(first.profileId)}
              className="h-6 px-1.5"
              onClick={() => void act(first.profileId, 'approve')}
            >
              {busyIds.has(first.profileId) ? (
                <Loader2Icon className="h-3 w-3 animate-spin" />
              ) : (
                <CheckIcon className="h-3 w-3" />
              )}
              Admit
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busyIds.has(first.profileId)}
              className="h-6 px-1.5"
              onClick={() => void act(first.profileId, 'kick')}
            >
              <UserXIcon className="h-3 w-3" />
              Decline
            </Button>
          </>
        ) : null}
        {error || pollError ? (
          <span role="alert" className="max-w-48 text-bad">
            {error || pollError}
          </span>
        ) : null}
        {pollError ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => void refresh()}>
            Retry
          </Button>
        ) : null}
      </div>
    );
  }

  if (
    pending.length === 0 &&
    approved.length === 0 &&
    kicked.length === 0 &&
    !pollError &&
    !error
  ) {
    return null;
  }

  return (
    <div
      className="interview-admission space-y-2 rounded-md border border-border bg-card/80 p-2"
      data-testid="interview-admission-roster"
    >
      <p className={cn('font-medium text-ink', chromeText.xs)}>Room access</p>
      {waitingRoomFull ? (
        <p role="status" className={cn('text-warn', chromeText.xs)} data-testid="waiting-room-full">
          Waiting room full ({pendingCap} waiting) — new guests are turned away until you admit or
          remove someone.
        </p>
      ) : null}
      {pending.length > 0 ? (
        <ul className="space-y-1.5">
          {pending.map((p) => (
            <li
              key={p.profileId}
              className="flex items-center justify-between gap-2 rounded border border-border/60 bg-bg px-2 py-1.5"
            >
              <span className={cn('truncate text-ink', chromeText.xs)}>
                {p.displayName || 'Guest'} <span className="text-muted-foreground">· waiting</span>
              </span>
              <span className="flex shrink-0 gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busyIds.has(p.profileId)}
                  className="h-7 px-2"
                  onClick={() => void act(p.profileId, 'approve')}
                >
                  {busyIds.has(p.profileId) ? (
                    <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckIcon className="h-3.5 w-3.5" />
                  )}
                  Admit
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busyIds.has(p.profileId)}
                  className="h-7 px-2 text-bad"
                  onClick={() => void act(p.profileId, 'kick')}
                >
                  <UserXIcon className="h-3.5 w-3.5" />
                  Kick
                </Button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {morePending > 0 ? (
        <p className={cn('text-muted-foreground', chromeText.xs)} data-testid="roster-more-pending">
          +{morePending} more waiting — admit or remove guests above to see them.
        </p>
      ) : null}
      {approved.length > 0 ? (
        <ul className="space-y-1.5">
          {approved.map((p) => (
            <li
              key={p.profileId}
              className="flex items-center justify-between gap-2 rounded border border-border/60 bg-bg px-2 py-1.5"
            >
              <span className={cn('truncate text-ink', chromeText.xs)}>
                {p.displayName || 'Guest'}{' '}
                <span className="text-muted-foreground">
                  {confirmKickId === p.profileId ? '· remove from the room?' : '· in room'}
                </span>
              </span>
              {confirmKickId === p.profileId ? (
                <span className="flex shrink-0 gap-1">
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    disabled={busyIds.has(p.profileId)}
                    className="h-7 px-2"
                    onClick={() => {
                      setConfirmKickId(null);
                      void act(p.profileId, 'kick');
                    }}
                  >
                    Remove
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2"
                    onClick={() => setConfirmKickId(null)}
                  >
                    Cancel
                  </Button>
                </span>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busyIds.has(p.profileId)}
                  className="h-7 px-2 text-bad"
                  onClick={() => setConfirmKickId(p.profileId)}
                >
                  <UserXIcon className="h-3.5 w-3.5" />
                  Kick
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {moreApproved > 0 ? (
        <p className={cn('text-muted-foreground', chromeText.xs)}>
          +{moreApproved} more in the room
        </p>
      ) : null}
      {kicked.length > 0 ? (
        <ul className="space-y-1.5">
          {kicked.map((p) => (
            <li
              key={p.profileId}
              className="flex items-center justify-between gap-2 rounded border border-border/60 bg-bg px-2 py-1.5"
            >
              <span className={cn('truncate text-ink', chromeText.xs)}>
                {p.displayName || 'Guest'} <span className="text-muted-foreground">· removed</span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busyIds.has(p.profileId)}
                className="h-7 px-2"
                onClick={() => void act(p.profileId, 'approve')}
              >
                <CheckIcon className="h-3.5 w-3.5" />
                Admit again
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {moreKicked > 0 ? (
        <p className={cn('text-muted-foreground', chromeText.xs)}>+{moreKicked} more removed</p>
      ) : null}
      {error ? (
        <p role="alert" className={cn('text-bad', chromeText.xs)}>
          {error}
        </p>
      ) : null}
      {pollError ? (
        <p role="alert" className={cn('text-warn', chromeText.xs)}>
          {pollError}
        </p>
      ) : null}
    </div>
  );
}
