import {
  defaultInterviewRuntime,
  interviewSession,
  DEFAULT_INTERVIEW_SETTINGS,
  type InterviewRuntime,
  type SessionMeta,
} from '@/lib/session';
import { readShareFromUrl, writeShareToUrl } from '@/store/navigation/shareState';
import {
  createInterviewSession,
  deleteInterviewSession,
  getInterviewSession,
  listInterviewSessionsResult,
  updateInterviewSession,
  type InterviewSession,
  type InterviewSummary,
  type BoardPurpose,
} from '@/platform/api/interviewApi';
import type { InterviewLaunchConfig } from '@/lib/interview/interviewLaunch';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { markInterviewHostRoom } from '@/store/interview/hostRoom';

export interface HostInterviewBootstrap {
  sessionMeta: SessionMeta;
  backendDegraded: boolean;
}

export interface HostBoardOptions {
  purpose: BoardPurpose;
  title: string;
}

export class InterviewHostAuthorizationError extends Error {
  readonly status: 401 | 403;

  constructor(status: 401 | 403) {
    super(
      status === 401
        ? 'Sign in free to start an interview.'
        : 'This account cannot host interviews.',
    );
    this.name = 'InterviewHostAuthorizationError';
    this.status = status;
  }
}

function rejectUnauthorizedHost(result: { ok: boolean; status: number }): void {
  if (!result.ok && (result.status === 401 || result.status === 403)) {
    throw new InterviewHostAuthorizationError(result.status);
  }
}

/**
 * POST /api/interviews answered 402 usage_limit_reached: the host's
 * interview_boards allowance for the period is spent (migration 299; the admin
 * sets the number). Opening an unsaved room anyway would quietly sidestep the
 * plan, so the launch stops and says why. Not retried: the answer will not
 * change until the allowance refills.
 */
export class InterviewBoardLimitError extends Error {
  readonly status = 402;

  constructor(message: string) {
    super(message);
    this.name = 'InterviewBoardLimitError';
  }
}

function rejectSpentBoardAllowance(result: { ok: boolean; status: number; error?: string }): void {
  if (!result.ok && result.status === 402 && 'usageLimit' in result && result.usageLimit) {
    throw new InterviewBoardLimitError(result.error ?? 'You have used your free boards for now.');
  }
}

/**
 * PATCH /api/interviews answered 409: the room code is live under another host,
 * or was never issued to this account by `/new` (or its reservation lapsed).
 * Opening the relay anyway would put the host in someone else's room, so the
 * launch stops and asks for a fresh start, which mints a fresh code.
 */
export class InterviewRoomConflictError extends Error {
  readonly status = 409;

  constructor() {
    super('This interview room is already taken. Start the interview again to get a fresh room.');
    this.name = 'InterviewRoomConflictError';
  }
}

/**
 * The saved draft board a prep belongs to (Scheduling → Prep interview makes
 * one for the booking), when it is still waiting for its first room. That
 * draft already holds one of the host's boards: launching its prep opens it,
 * rather than creating a second board the allowance then refuses, and the
 * booking stays linked to the room that actually ran. A draft that is gone,
 * already launched or ended is not taken; the launch creates a board as usual.
 */
async function preparedDraftBoard(
  sessionId: string | undefined,
  purpose: BoardPurpose,
): Promise<InterviewSession | null> {
  if (!sessionId) return null;
  const result = await getInterviewSession(sessionId).catch(() => null);
  const draft = result?.ok ? result.data : null;
  if (!draft?.id || draft.status !== 'active' || draft.roomCode) return null;
  return (draft.purpose ?? 'interview') === purpose ? draft : null;
}

/** Create a durable REST session (when available) and bind it to a live room code. */
export async function bootstrapHostInterviewSession(
  problemId: string,
  roomCode: string,
  config?: InterviewLaunchConfig,
  board?: HostBoardOptions,
): Promise<HostInterviewBootstrap> {
  let backendDegraded = false;

  const purpose = board?.purpose ?? 'interview';
  const prepared = await preparedDraftBoard(config?.sessionId, purpose);
  const title = prepared?.title || (config?.title ?? board?.title ?? 'Untitled interview');
  const createResult = prepared
    ? { ok: true as const, status: 200, data: prepared }
    : await createInterviewSession(title, purpose).catch((err) => {
        console.warn('[interview] create session failed; continuing without durable backend', err);
        // The API client resolves its own HTTP and network failures (and reports
        // the 5xx/offline ones itself), so a rejection reaching here is a
        // client-side bug that no other sink sees.
        reportCrash(err, { where: 'interview-session-create' });
        backendDegraded = true;
        return { ok: false as const, status: 0, error: 'create failed' };
      });
  rejectUnauthorizedHost(createResult);
  rejectSpentBoardAllowance(createResult);
  const created = createResult.ok ? createResult.data : null;
  if (!createResult.ok) {
    if (createResult.status !== 0) {
      console.warn('[interview] create session rejected; continuing without durable backend', {
        status: createResult.status,
        error: 'error' in createResult ? createResult.error : 'unknown',
      });
    }
    backendDegraded = true;
  } else if (!created?.id) {
    console.warn('[interview] create session returned no id; continuing without durable backend');
    // A 2xx create with no id is a backend contract break, so it passes every
    // status-based check upstream.
    reportCrash(new Error('Interview create session returned no id'), {
      where: 'interview-session-create',
    });
    backendDegraded = true;
  }

  // A board this launch created (not the prepared draft) that never got bound
  // still holds one of the host's boards: drop it rather than leave an orphan
  // draft that counts against the allowance on every retry.
  const discardUnboundBoard = () => {
    if (prepared || !created?.id) return;
    void deleteInterviewSession(created.id).catch(() => null);
  };

  let persisted: Extract<Awaited<ReturnType<typeof updateInterviewSession>>, { ok: true }>['data'] =
    null;
  if (created?.id) {
    const bindRoom = () =>
      updateInterviewSession(created.id, {
        roomCode,
        ...(config
          ? {
              questions: config.questions,
              rubric: config.rubric,
              notes: config.notes,
              brief: config.brief,
            }
          : {}),
      }).catch((err) => {
        console.warn('[interview] update session failed; room still usable locally', err);
        reportCrash(err, { where: 'interview-session-update' });
        return null;
      });
    let updateResult = await bindRoom();
    // One retry for a transient failure (thrown, offline or 5xx) before the room
    // runs unsaved; a 4xx answer will not change on a second ask.
    if (
      !updateResult ||
      (!updateResult.ok && (updateResult.status === 0 || updateResult.status >= 500))
    ) {
      updateResult = await bindRoom();
    }
    if (!updateResult) backendDegraded = true;
    if (updateResult) rejectUnauthorizedHost(updateResult);
    if (updateResult && !updateResult.ok && updateResult.status === 409) {
      discardUnboundBoard();
      throw new InterviewRoomConflictError();
    }
    if (updateResult?.ok && updateResult.data) {
      persisted = updateResult.data;
    } else {
      if (updateResult && !updateResult.ok) {
        console.warn('[interview] update session rejected; room still usable locally', {
          status: updateResult.status,
          error: 'error' in updateResult ? updateResult.error : 'unknown',
        });
      }
      backendDegraded = true;
    }
  }

  const durable = !!created?.id && !!persisted;
  if (!durable) discardUnboundBoard();
  if (
    purpose === 'study' &&
    (!durable || created?.purpose !== 'study' || persisted?.purpose !== 'study')
  ) {
    if (durable) discardUnboundBoard();
    throw new Error(
      'A study board needs a supported, saved session. Check the server and try again.',
    );
  }
  markInterviewHostRoom(roomCode);
  const share = readShareFromUrl() ?? {};
  writeShareToUrl({ ...share, room: roomCode, sessionKind: 'interview' });
  return {
    sessionMeta: interviewSession(problemId, config?.settings ?? DEFAULT_INTERVIEW_SETTINGS, {
      boardPurpose: purpose,
      boardTitle: title,
      ...(durable && created?.id !== undefined ? { sessionId: created.id } : {}),
      ...(durable && created?.guestToken !== undefined ? { guestToken: created.guestToken } : {}),
      ...(config
        ? {
            // Armed, not running — the clock waits in the lobby until the first
            // candidate joins (or the host starts it manually), so a late join
            // still gets the full configured duration.
            runtime: {
              ...defaultInterviewRuntime(),
              timer: {
                durationMs: config.durationMinutes * 60_000,
                running: false,
                endsAt: null,
                remainingMs: config.durationMinutes * 60_000,
              },
            },
          }
        : {}),
    }),
    backendDegraded: backendDegraded || !durable,
  };
}

export function buildResumeInterviewSession(row: InterviewSummary): SessionMeta {
  const runtime: InterviewRuntime = { ...defaultInterviewRuntime(), locked: row.canvasLocked };
  return interviewSession('', DEFAULT_INTERVIEW_SETTINGS, {
    boardPurpose: row.purpose ?? 'interview',
    boardTitle: row.title,
    sessionId: row.id,
    runtime,
  });
}

/** Recover the durable document identity when a host opens the room in another tab. */
export async function findActiveHostedInterview(
  roomCode: string,
): Promise<InterviewSummary | null> {
  const target = roomCode.trim().toUpperCase();
  const limit = 100;
  // Archiving hides a board without ending its room, so a live room can sit in
  // the archived list; missing it rejoined without the session id and nothing
  // the host did was saved for the rest of the interview.
  for (const archived of [false, true]) {
    let offset = 0;
    while (true) {
      const page = await listInterviewSessionsResult({
        limit,
        offset,
        ...(archived ? { archived } : {}),
      });
      if (!page.ok) throw new Error('Could not load saved interviews.');
      const match = page.items.find(
        (row) => row.status === 'active' && row.roomCode?.trim().toUpperCase() === target,
      );
      if (match) return match;
      offset += page.items.length;
      if (page.items.length === 0 || offset >= page.total) break;
    }
  }
  return null;
}

/**
 * Whether reviewing an ended interview may rejoin its room code. A host's
 * personal room keeps its code across interviews, so an ended one's code can
 * belong to a newer live session; rejoining with the old session id pushed the
 * ended interview's envelope into that room. Unknown counts as taken.
 */
export async function canRejoinEndedRoom(sessionId: string, roomCode: string): Promise<boolean> {
  try {
    const live = await findActiveHostedInterview(roomCode);
    return !live || live.id === sessionId;
  } catch {
    return false;
  }
}

export function persistInterviewHostRoom(roomCode: string): void {
  markInterviewHostRoom(roomCode);
  const share = readShareFromUrl() ?? {};
  writeShareToUrl({ ...share, room: roomCode, sessionKind: 'interview' });
}

export function buildJoinInterviewSession(
  problemId: string,
  guestToken?: string,
  boardPurpose: BoardPurpose = 'interview',
  boardTitle?: string,
  sessionId?: string,
): SessionMeta {
  return interviewSession(problemId, DEFAULT_INTERVIEW_SETTINGS, {
    boardPurpose,
    ...(boardTitle ? { boardTitle } : {}),
    ...(sessionId ? { sessionId } : {}),
    ...(guestToken !== undefined ? { guestToken } : {}),
  });
}
