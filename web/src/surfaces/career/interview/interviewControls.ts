import {
  endInterviewSession,
  getInterviewSession,
  updateInterviewSession,
} from '@/platform/api/interviewApi';
import { copyText } from '@/platform/clipboard';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { SessionMeta } from '@/lib/session';
import { flushInterviewBoard } from './boardFlushRegistry';

/** Default countdown when the timer is toggled on without picking a preset. */
export const DEFAULT_TIMER_MS = 45 * 60_000;

export interface SessionTimerApi {
  startTimer: (durationMs: number) => void;
  pauseTimer: () => void;
  resumeTimer: () => void;
}

export type EndInterviewResult = { ok: true } | { ok: false; error: string };

/** Play/pause semantics over the host timer: running → pause, paused → resume, unset → start. */
export function toggleSessionTimer(
  session: SessionMeta,
  api: SessionTimerApi,
  defaultMs: number = DEFAULT_TIMER_MS,
): 'paused' | 'resumed' | 'started' {
  const timer = session.interviewRuntime?.timer;
  if (timer?.running) {
    api.pauseTimer();
    return 'paused';
  }
  if (timer && (timer.remainingMs > 0 || timer.durationMs > 0)) {
    api.resumeTimer();
    return 'resumed';
  }
  api.startTimer(defaultMs);
  return 'started';
}

/**
 * Both best-effort calls in the end flow swallow their failure, and both sit on
 * the last path that persists the candidate's final code — the session is locked
 * straight after, so nothing retries and nothing tells the host. platformClient
 * already reports 5xx and network failures, so only the 4xx (host auth lapsed,
 * payload rejected) would otherwise reach no sink at all. Status only: the
 * canvas is candidate content and must never travel.
 */
function reportEndPersistFailure(where: string, result: { ok: boolean; status: number }): void {
  if (result.ok || result.status < 400 || result.status >= 500) return;
  reportCrash(new Error(`Interview end persist rejected (${result.status}): ${where}`), {
    where,
    extra: { status: result.status },
  });
}

async function saveFinalInterviewCode(id: string, code: unknown): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const current = await getInterviewSession(id).catch((error: unknown) => {
      reportCrash(error, { where: 'interview-end-read-session' });
      return null;
    });
    if (current) reportEndPersistFailure('interview-end-read-session', current);
    if (!current?.ok || current.data?.id !== id || current.data.canvas === undefined) return;

    const { canvas, updatedAt } = current.data;
    const merged =
      canvas && typeof canvas === 'object' && !Array.isArray(canvas)
        ? { ...canvas, code }
        : { whiteboard: canvas, code };
    const saved = await updateInterviewSession(id, {
      canvas: merged,
      ...(updatedAt ? { expectedUpdatedAt: updatedAt } : {}),
    }).catch((error: unknown) => {
      reportCrash(error, { where: 'interview-end-save-snapshot' });
      return null;
    });
    if (saved?.status === 409 && updatedAt && attempt === 0) continue;
    if (saved) reportEndPersistFailure('interview-end-save-snapshot', saved);
    return;
  }
}

/**
 * End the interview the same way the Room-controls widget does: close the
 * durable REST session when present, then lock the board, tell the room it has
 * ended, and leave.
 * When a durable session exists, leave/lock only happen after a successful end —
 * a failed REST call keeps the host in the room so they can retry.
 * Optional `codeSnapshot` is best-effort persisted into canvas.code on end.
 */
export async function endInterview(api: {
  session: SessionMeta;
  setLocked: (locked: boolean) => void;
  /**
   * Hands the final envelope (board locked, interview ended) to the relay socket
   * before returning. `setLocked` alone only queues a state update, and its
   * publish runs in an effect — after `leaveSession`, in the same tick, has
   * already closed the socket — so the candidate never heard the interview end.
   */
  publishInterviewEnded?: () => boolean;
  leaveSession: () => void;
  codeSnapshot?: unknown;
  runtime?: AppRuntime;
}): Promise<EndInterviewResult> {
  if (api.session.sessionId) {
    const id = api.session.sessionId;
    try {
      // Land the strokes still inside the autosave debounce first: the snapshot
      // below is written over the canvas as stored, and the server seals the
      // board once the session ends, so a later flush would be refused.
      await flushInterviewBoard(id, api.runtime);
      if (api.codeSnapshot !== undefined) {
        await saveFinalInterviewCode(id, api.codeSnapshot);
      }
      const ended = await endInterviewSession(id);
      if (!ended.ok) {
        return { ok: false, error: 'Could not end the interview. Try again.' };
      }
    } catch {
      return { ok: false, error: 'Could not end the interview. Try again.' };
    }
  }
  api.setLocked(true);
  api.publishInterviewEnded?.();
  api.leaveSession();
  return { ok: true };
}

/**
 * Clipboard write with the legacy textarea fallback. The implementation is
 * shared: this was the third hand-rolled copy of it, and the one that had not
 * learned about the `clipboard-write` permissions policy.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  return copyText(text);
}

/**
 * Lock or unlock the shared board, on the relay and on the stored session.
 *
 * The server mints guest write tokens from the stored flag. A lock that only
 * reached connected clients left it stale: guests kept write access after a
 * lock, or stayed cut off after an unlock from a different control.
 */
export function setInterviewBoardLock(
  api: { session: Pick<SessionMeta, 'sessionId'>; setLocked: (locked: boolean) => void },
  locked: boolean,
  onError?: (message: string) => void,
): void {
  api.setLocked(locked);
  const id = api.session.sessionId;
  if (!id) return;
  void updateInterviewSession(id, { canvasLocked: locked })
    .then((result) => {
      if (!result.ok) {
        api.setLocked(!locked);
        onError?.('Could not update board lock. Try again.');
        reportCrash(new Error(`Interview board lock not saved (${result.status})`), {
          where: 'interview-board-lock',
        });
      }
    })
    .catch((err: unknown) => {
      api.setLocked(!locked);
      onError?.('Could not update board lock. Try again.');
      reportCrash(err, { where: 'interview-board-lock' });
    });
}
