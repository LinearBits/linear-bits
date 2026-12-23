import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  getInterviewSession,
  saveInterviewSessionPatch,
  type UpdateInterviewPatch,
} from '@/platform/api/interviewApi';
import { syncFailure } from '@/lib/network/syncResult';
import { pushAppToast } from '@/lib/hooks/toastBridge';
import { latestInterviewVersion, noteInterviewVersion } from '@/platform/api/interviewVersions';
import type { TimelineEvent } from './sessionTimeline';
import { markStudioSaveError, markStudioSaved } from './studioStore';
import { hasPatchFields, holdsForegroundFields, splitDrainSafePatch } from './drainSafePatch';
import {
  isSessionVersionConflict,
  rebaseSessionEdits,
  sessionDocFields,
  sessionDocOf,
  type SessionDoc,
} from './logic/sessionMerge';
import type { StudioSaveStatus } from './studioSessionContext';

/** Backoff for a failed session PATCH so re-queued panel edits still reach the server. */
export const RETRY_SAVE_MS = 4000;
/** Longest a debounced edit waits while keystrokes keep restarting the debounce. */
export const PATCH_MAX_WAIT_MS = 5000;
/**
 * Background cadence for timeline-only saves. Candidate activity lands every
 * couple of seconds for the whole interview and each save carries the whole
 * log, so routine beats ride the next save instead of forcing their own;
 * host beats, an edit, page hide and unmount all flush sooner.
 */
export const TIMELINE_SAVE_MS = 20_000;
/** Beats the host made on purpose: persist promptly, like an edit. */
export const PROMPT_TIMELINE_KINDS = new Set<TimelineEvent['kind']>(['session', 'marker']);
export const PROMPT_TIMELINE_SAVE_MS = 1200;
/** Rebase rounds in a row that may each meet a newer copy before the save reports an error. */
const MAX_CONFLICT_REBASES = 3;
/** Retry schedule for edits whose session the host has left (switched away, closed the console). */
const LEFT_SAVE_BACKOFF_MS = [0, 2000, 5000, 15_000];
const LEFT_SAVE_DROPPED = 'Your last interview edits could not be saved — check your connection.';
const DRAIN_HELD_RETRY_MS = 60_000;
const DRAIN_HELD_ERROR =
  'Notes, rubric and recommendation are saved; other session changes have not saved yet and will retry.';

/**
 * Deliver edits for a session the console no longer shows.
 */
export async function persistLeftEdits(
  sessionId: string,
  edits: UpdateInterviewPatch,
  base: SessionDoc,
  needsRead: boolean,
  fromAttempt = 0,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<void> {
  let body = edits;
  let known = base;
  let read = needsRead;
  let deferred: UpdateInterviewPatch = {};
  for (let attempt = fromAttempt; attempt < LEFT_SAVE_BACKOFF_MS.length; attempt++) {
    const delay = LEFT_SAVE_BACKOFF_MS[attempt] ?? 0;
    if (delay > 0) await new Promise((resolve) => window.setTimeout(resolve, delay));
    try {
      if (read) {
        const current = await getInterviewSession(sessionId);
        if (!current.ok || !current.data) {
          if (current.ok || !syncFailure(current.status).retryable) break;
          continue;
        }
        const server = sessionDocOf(current.data);
        body = rebaseSessionEdits(known, body, server);
        known = server;
        noteInterviewVersion(sessionId, current.data.updatedAt, runtime);
        read = false;
      }
      const expected = latestInterviewVersion(sessionId, runtime);
      const result = await saveInterviewSessionPatch(
        sessionId,
        expected ? { ...body, expectedUpdatedAt: expected } : body,
        { runtime },
      );
      if (result.ok) {
        if (!hasPatchFields(deferred)) return;
        body = deferred;
        deferred = {};
        attempt = 0;
        continue;
      }
      if (isSessionVersionConflict(result)) {
        read = true;
        continue;
      }
      const split = result.status === 503 ? splitDrainSafePatch(body) : null;
      if (split && hasPatchFields(split.safe) && hasPatchFields(split.held)) {
        deferred = { ...split.held, ...deferred };
        body = split.safe;
        continue;
      }
      if (!syncFailure(result.status).retryable) break;
    } catch {
      // A thrown request is a network failure: try again on the schedule.
    }
  }
  pushAppToast(LEFT_SAVE_DROPPED, 'bad');
}

export function executeStudioSessionFlush({
  sessionId,
  canPersist,
  opts,
  runtime,
  persistTimer,
  burstStartedAt,
  hydratedRef,
  inFlightRef,
  deferredFlush,
  pending,
  baseRef,
  liveSessionIdRef,
  mountedRef,
  conflictRebases,
  drainHeld,
  drainHeldTimer,
  setSaveStatus,
  setPersistTimer,
  refresh,
}: {
  sessionId: string | null;
  canPersist: boolean;
  opts?: { keepalive?: boolean } | undefined;
  runtime?: AppRuntime;
  persistTimer: MutableRefObject<number | null>;
  burstStartedAt: MutableRefObject<number | null>;
  hydratedRef: MutableRefObject<boolean>;
  inFlightRef: MutableRefObject<object | null>;
  deferredFlush: MutableRefObject<boolean>;
  pending: MutableRefObject<UpdateInterviewPatch>;
  baseRef: MutableRefObject<SessionDoc>;
  liveSessionIdRef: MutableRefObject<string | null>;
  mountedRef: MutableRefObject<boolean>;
  conflictRebases: MutableRefObject<number>;
  drainHeld: MutableRefObject<UpdateInterviewPatch>;
  drainHeldTimer: MutableRefObject<number | null>;
  setSaveStatus: Dispatch<SetStateAction<StudioSaveStatus>>;
  setPersistTimer: (delayMs: number) => void;
  refresh: () => Promise<void>;
}) {
  const holdDrainRefused = (body: UpdateInterviewPatch): boolean => {
    const { safe, held } = splitDrainSafePatch(body);
    if (!hasPatchFields(held)) return false;
    pending.current = { ...safe, ...pending.current };
    drainHeld.current = { ...drainHeld.current, ...held };
    if (drainHeldTimer.current == null) {
      drainHeldTimer.current = window.setTimeout(() => {
        drainHeldTimer.current = null;
        if (!hasPatchFields(drainHeld.current)) return;
        pending.current = { ...drainHeld.current, ...pending.current };
        drainHeld.current = {};
        setPersistTimer(0);
      }, DRAIN_HELD_RETRY_MS);
    }
    return true;
  };

  if (persistTimer.current != null) window.clearTimeout(persistTimer.current);
  persistTimer.current = null;
  burstStartedAt.current = null;
  if (!hydratedRef.current) return;
  if (inFlightRef.current && !opts?.keepalive) {
    deferredFlush.current = true;
    return;
  }
  const body = pending.current;
  pending.current = {};
  if (!sessionId || !canPersist || Object.keys(body).length === 0) return;
  const background = Object.keys(body).every((k) => k === 'timeline');
  if (!background) setSaveStatus('saving');
  const expected = latestInterviewVersion(sessionId, runtime);
  const baseAtSend = baseRef.current;
  const token = {};
  inFlightRef.current = token;
  const failed = (status: number) => {
    pending.current = { ...body, ...pending.current };
    setSaveStatus('error');
    markStudioSaveError('Session save failed', runtime);
    if (syncFailure(status).retryable && persistTimer.current == null) {
      setPersistTimer(RETRY_SAVE_MS);
    }
  };
  const settled = (r: {
    ok: boolean;
    status: number;
    error?: string;
    updatedAt?: string | undefined;
  }) => {
    if (inFlightRef.current === token) inFlightRef.current = null;
    if (liveSessionIdRef.current !== sessionId || !mountedRef.current) {
      if (r.ok) return;
      const conflict = isSessionVersionConflict(r);
      if (conflict || syncFailure(r.status).retryable) {
        void persistLeftEdits(sessionId, body, baseAtSend, conflict, 1, runtime);
      } else {
        pushAppToast(LEFT_SAVE_DROPPED, 'bad');
      }
      return;
    }
    if (r.ok) {
      conflictRebases.current = 0;
      noteInterviewVersion(sessionId, r.updatedAt, runtime);
      baseRef.current = { ...baseRef.current, ...sessionDocFields(body) };
      markStudioSaved(undefined, runtime);
      if (holdsForegroundFields(drainHeld.current)) {
        setSaveStatus('error');
        markStudioSaveError(DRAIN_HELD_ERROR, runtime);
      } else {
        setSaveStatus(background ? (s) => (s === 'error' ? 'saved' : s) : 'saved');
      }
    } else if (r.status === 503 && holdDrainRefused(body)) {
      deferredFlush.current = false;
      if (Object.keys(pending.current).length > 0) {
        setPersistTimer(0);
      } else {
        setSaveStatus('error');
        markStudioSaveError(DRAIN_HELD_ERROR, runtime);
      }
      return;
    } else if (isSessionVersionConflict(r) && conflictRebases.current < MAX_CONFLICT_REBASES) {
      conflictRebases.current += 1;
      pending.current = { ...body, ...pending.current };
      inFlightRef.current = token;
      void refresh().finally(() => {
        if (inFlightRef.current === token) inFlightRef.current = null;
        deferredFlush.current = false;
        if (persistTimer.current == null && Object.keys(pending.current).length > 0) {
          setPersistTimer(RETRY_SAVE_MS);
        }
      });
      return;
    } else {
      if (isSessionVersionConflict(r)) conflictRebases.current = 0;
      failed(r.status);
    }
    if (deferredFlush.current && persistTimer.current == null) setPersistTimer(0);
    deferredFlush.current = false;
  };
  void saveInterviewSessionPatch(
    sessionId,
    expected ? { ...body, expectedUpdatedAt: expected } : body,
    opts || runtime ? { ...(opts ?? {}), ...(runtime ? { runtime } : {}) } : undefined,
  )
    .then((r) => settled(r.ok ? { ok: true, status: r.status, updatedAt: r.data?.updatedAt } : r))
    .catch(() => settled({ ok: false, status: 0 }));
}
