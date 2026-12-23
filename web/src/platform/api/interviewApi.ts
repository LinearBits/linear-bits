import {
  dropSupersededUnloadFlushes,
  platformFetchResult,
  platformSyncRequest,
  type PlatformResult,
} from './platformClient';
import type { InterviewBrief } from '@/lib/interview/interviewLaunch';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import {
  DEFAULT_INTERVIEW_SETTINGS,
  type BoardPurpose,
  type InterviewSettings,
} from '@/lib/session';
import { usageLimitMessage, usageLimitUpgradeNote } from './usageLimitApi';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { noteInterviewVersion, noteUnversionedWrite } from './interviewVersions';

export type { BoardPurpose } from '@/lib/session';

/** Categories mirror the interview-canvas reference. */
export type QuestionCategory = 'general' | 'technical' | 'behavioral' | 'system-design' | 'coding';

export interface InterviewQuestion {
  id: string;
  text: string;
  category: QuestionCategory;
  asked: boolean;
}

export interface RubricCriterion {
  id: string;
  label: string;
  /** 0 = unscored, 1–5 otherwise. */
  score: number;
  comment: string;
}

export type Recommendation = 'strong_hire' | 'hire' | 'lean_hire' | 'no_hire' | '';

type InterviewStatus = 'active' | 'ended';

/** Full owner view returned by create/get/update/end/reopen/rotate. */
/** Beat timeline event persisted on the durable session. */
interface InterviewTimelineEvent {
  id: string;
  at: number;
  kind: 'session' | 'marker' | 'layout' | 'panel' | 'question' | 'candidate';
  label: string;
  panelId?: string;
  snapshotRef?: string;
}

export interface InterviewSession {
  id: string;
  ownerProfileId: string | null;
  roomCode: string | null;
  title: string;
  purpose?: BoardPurpose;
  brief: Partial<InterviewBrief> | null;
  status: InterviewStatus;
  guestToken: string;
  guestLinkEnabled: boolean;
  canvasLocked: boolean;
  canvas: unknown;
  questions: InterviewQuestion[];
  notes: string;
  rubric: RubricCriterion[];
  recommendation: Recommendation;
  timeline: InterviewTimelineEvent[];
  /** Candidate-permission settings; absent when the backend predates the field. */
  settings?: InterviewSettings | null;
  createdAt: string;
  updatedAt: string;
  endedAt: string | null;
  /** On a PATCH answer only: the version the write replaced (see interviewVersions). */
  previousUpdatedAt?: string;
}

/** Lightweight row for the sessions list. */
export interface InterviewSummary {
  id: string;
  title: string;
  purpose?: BoardPurpose;
  brief: Partial<InterviewBrief> | null;
  status: InterviewStatus;
  roomCode: string | null;
  guestLinkEnabled: boolean;
  canvasLocked: boolean;
  updatedAt: string;
  /** Set while the owner has archived the board; older servers omit it. */
  archivedAt?: string | null;
}

/**
 * Sanitized guest view (no private fields / token echo).
 *
 * Deliberately carries no `canvas`: the host's prepared board is content, and a
 * guest link leaks through referrers and link previews. Guests receive the board
 * over the collab document after the token is checked there.
 */
export interface PublicInterviewSession {
  id: string;
  title: string;
  purpose?: BoardPurpose;
  status: InterviewStatus;
  canvasLocked: boolean;
  roomCode: string | null;
}

export interface UpdateInterviewPatch {
  title?: string;
  brief?: InterviewBrief;
  canvas?: unknown;
  questions?: InterviewQuestion[];
  notes?: string;
  rubric?: RubricCriterion[];
  recommendation?: Recommendation;
  timeline?: InterviewTimelineEvent[];
  canvasLocked?: boolean;
  guestLinkEnabled?: boolean;
  roomCode?: string;
  settings?: InterviewSettings;
  /**
   * The `updatedAt` this write was built on, echoed exactly as the server sent
   * it. A newer save from another tab or device then answers 409 instead of
   * being overwritten; omitted, the write lands unconditionally.
   */
  expectedUpdatedAt?: string;
}

// ---- Candidate-permission settings mirror ---------------------------------
// The backend may ignore or reject the `settings` field (older servers, no
// database). Every settings write is mirrored to localStorage keyed by session
// id, and full-session reads fall back to the mirror when the server omits the
// field — so host permission choices survive reload and resume regardless.

const SETTINGS_MIRROR_KEY = (sessionId: string) => `linear-pad:interview:settings:${sessionId}`;

/** Coerce an untrusted value into InterviewSettings, or null if not an object. */
export function normalizeInterviewSettings(value: unknown): InterviewSettings | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const bool = (key: string): boolean | undefined =>
    typeof v[key] === 'boolean' ? (v[key] as boolean) : undefined;
  const settings: InterviewSettings = {
    hideHints: bool('hideHints') ?? DEFAULT_INTERVIEW_SETTINGS.hideHints,
    hideSolutions: bool('hideSolutions') ?? DEFAULT_INTERVIEW_SETTINGS.hideSolutions,
  };
  const board = bool('guestCanEditBoard');
  if (board !== undefined) settings.guestCanEditBoard = board;
  const code = bool('guestCanEditCode');
  if (code !== undefined) settings.guestCanEditCode = code;
  const move = bool('guestCanMoveNodes');
  if (move !== undefined) settings.guestCanMoveNodes = move;
  return settings;
}

export function readInterviewSettingsMirror(sessionId: string): InterviewSettings | null {
  const store = safeLocalStorage();
  if (!sessionId || !store) return null;
  try {
    const raw = store.getItem(SETTINGS_MIRROR_KEY(sessionId));
    return raw ? normalizeInterviewSettings(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeInterviewSettingsMirror(sessionId: string, settings: InterviewSettings): void {
  const store = safeLocalStorage();
  if (!sessionId || !store) return;
  try {
    store.setItem(SETTINGS_MIRROR_KEY(sessionId), JSON.stringify(settings));
  } catch {
    /* storage blocked/full — mirror is best-effort */
  }
}

/** Fill/sanitize `settings` on a full-session response, falling back to the mirror. */
function withMirroredSettings(session: InterviewSession): InterviewSession {
  const fromServer = normalizeInterviewSettings(session.settings);
  const settings = fromServer ?? readInterviewSettingsMirror(session.id);
  return settings ? { ...session, settings } : session;
}

function mapSessionResult(
  result: PlatformResult<InterviewSession>,
): PlatformResult<InterviewSession> {
  if (!result.ok) return result;
  if (!result.data) return result;
  return { ok: true, status: result.status, data: withMirroredSettings(result.data) };
}

export async function createInterviewSession(
  title: string,
  purpose: BoardPurpose = 'interview',
): Promise<PlatformResult<InterviewSession>> {
  const result = await platformFetchResult<InterviewSession>('/api/interviews', {
    method: 'POST',
    body: JSON.stringify({ title, purpose }),
  });
  // Every open board counts, the personal room included, so ending or deleting
  // one is what frees a slot.
  if (!result.ok && result.usageLimit) {
    return {
      ...result,
      error: `${usageLimitMessage(result.usageLimit, 'live boards')} End or delete one to free a slot.${usageLimitUpgradeNote(result.usageLimit)}`,
    };
  }
  return mapSessionResult(result);
}

export type ListInterviewsResult =
  | {
      ok: true;
      items: InterviewSummary[];
      /**
       * Rows the server holds for this account, not the rows in `items`. A
       * paged request (`limit`) answers a window of `total`; the legacy
       * unpaged response is the whole list, so there the two coincide.
       */
      total: number;
      /**
       * Open boards the allowance counts, across every window. Older servers
       * omit it; the hub then counts the loaded window instead.
       */
      activeCount?: number;
      /** Boards the owner archived. Older servers omit it. */
      archivedCount?: number;
    }
  | { ok: false; error: string; status: number };

interface ListInterviewsPage {
  items: InterviewSummary[];
  total: number;
  limit: number;
  offset: number;
  activeCount?: number;
  archivedCount?: number;
}

function optionalCount(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return undefined;
  return value;
}

/** Prefer this for UI that must distinguish empty vs network/auth failure. */
export async function listInterviewSessionsResult(opts?: {
  limit?: number;
  offset?: number;
  /** List the archived boards instead of the working list. */
  archived?: boolean;
}): Promise<ListInterviewsResult> {
  const limit = opts?.limit;
  const offset = opts?.offset ?? 0;
  const params = new URLSearchParams();
  if (limit != null) {
    params.set('limit', String(limit));
    params.set('offset', String(offset));
  }
  if (opts?.archived) params.set('archived', '1');
  const query = params.toString();
  const path = query ? `/api/interviews?${query}` : '/api/interviews';
  const result = await platformFetchResult<InterviewSummary[] | ListInterviewsPage>(path);
  if (!result.ok) {
    return {
      ok: false,
      error: result.error ?? 'Failed to load interviews',
      status: result.status,
    };
  }
  const data = result.data;
  if (Array.isArray(data)) return { ok: true, items: data, total: data.length };
  if (data && typeof data === 'object' && Array.isArray(data.items)) {
    const total =
      typeof data.total === 'number' && Number.isFinite(data.total) && data.total >= 0
        ? Math.max(data.total, data.items.length)
        : data.items.length;
    const activeCount = optionalCount(data.activeCount);
    const archivedCount = optionalCount(data.archivedCount);
    return {
      ok: true,
      items: data.items,
      total,
      ...(activeCount !== undefined ? { activeCount } : {}),
      ...(archivedCount !== undefined ? { archivedCount } : {}),
    };
  }
  // An unrecognised body is not "no interviews": the list must show an error,
  // not an empty state.
  return { ok: false, error: 'Unexpected response', status: result.status };
}

export async function getInterviewSession(id: string): Promise<PlatformResult<InterviewSession>> {
  return mapSessionResult(
    await platformFetchResult<InterviewSession>(`/api/interviews/${encodeURIComponent(id)}`),
  );
}

export async function updateInterviewSession(
  id: string,
  patch: UpdateInterviewPatch,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<PlatformResult<InterviewSession>> {
  // Mirror before the request so the choice sticks even when the server
  // rejects or silently drops the field.
  if (patch.settings) writeInterviewSettingsMirror(id, patch.settings);
  return noteWrittenVersion(
    id,
    mapSessionResult(
      await platformFetchResult<InterviewSession>(`/api/interviews/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    ),
    patch,
    runtime,
  );
}

/**
 * An acknowledged write moves the tab's version for the session (see
 * interviewVersions): at once when the server checked it against the version
 * it named, and for an unversioned one only when it replaced the version this
 * tab already knew.
 */
function noteWrittenVersion<T extends { updatedAt?: string; previousUpdatedAt?: string }>(
  id: string,
  result: PlatformResult<T>,
  patch?: UpdateInterviewPatch,
  runtime: AppRuntime = currentAppRuntime(),
): PlatformResult<T> {
  if (!result.ok) return result;
  if (patch?.expectedUpdatedAt) noteInterviewVersion(id, result.data?.updatedAt, runtime);
  else noteUnversionedWrite(id, result.data?.updatedAt, result.data?.previousUpdatedAt, runtime);
  return result;
}

/**
 * Write-only acknowledgement of a PATCH. Servers that predate `return=minimal`
 * still echo the full session; callers must only rely on `ok`.
 */
export interface InterviewSaveAck {
  id?: string;
  updatedAt?: string;
  /** The version this write replaced; older servers omit it. */
  previousUpdatedAt?: string;
}

/**
 * Autosave variant of {@link updateInterviewSession}: asks the server not to
 * echo the whole row (canvas up to 2 MiB) back on every save. A `keepalive`
 * (page-hide) flush goes through `platformSyncRequest`, which measures the body
 * in bytes against the browser's keepalive budget: within it the PATCH outlives
 * the page; past it a plain PATCH goes out (a keepalive one would be refused
 * outright) and the body is stashed for the next boot to replay should the
 * unload cancel it. `patch` is already only the fields being saved (the board
 * is the whole `canvas`), so there is no smaller patch to fall back to.
 */
export async function saveInterviewSessionPatch(
  id: string,
  patch: UpdateInterviewPatch,
  opts?: { keepalive?: boolean; runtime?: AppRuntime },
): Promise<PlatformResult<InterviewSaveAck>> {
  if (patch.settings) writeInterviewSettingsMirror(id, patch.settings);
  const path = `/api/interviews/${encodeURIComponent(id)}?return=minimal`;
  const init = { method: 'PATCH', body: JSON.stringify(patch) };
  // A stashed copy of an older patch to the same fields must not replay over this one.
  const keys = Object.keys(patch);
  const supersede = () =>
    dropSupersededUnloadFlushes(path, (body) => {
      try {
        const stashed = JSON.parse(body) as Record<string, unknown>;
        return Object.keys(stashed).every((key) => keys.includes(key));
      } catch {
        return false;
      }
    });
  if (!opts?.keepalive) {
    const result = await platformFetchResult<InterviewSaveAck>(path, init);
    if (result.ok) supersede();
    return noteWrittenVersion(id, result, patch, opts?.runtime);
  }
  const sent = await platformSyncRequest<InterviewSaveAck>(path, { ...init, keepalive: true });
  if (sent.ok) supersede();
  return noteWrittenVersion(
    id,
    sent.ok
      ? {
          ok: true,
          status: sent.status,
          data: (sent.value as InterviewSaveAck | undefined) ?? null,
        }
      : { ok: false, status: sent.status, error: sent.code },
    patch,
    opts?.runtime,
  );
}

/** Persist candidate-permission settings — mirror always, REST best-effort. */
export async function saveInterviewSettings(
  id: string,
  settings: InterviewSettings,
): Promise<boolean> {
  const result = await saveInterviewSessionPatch(id, { settings });
  return result.ok;
}

export async function endInterviewSession(id: string): Promise<PlatformResult<InterviewSession>> {
  return noteWrittenVersion(
    id,
    mapSessionResult(
      await platformFetchResult<InterviewSession>(`/api/interviews/${encodeURIComponent(id)}/end`, {
        method: 'POST',
      }),
    ),
  );
}

export async function reopenInterviewSession(
  id: string,
): Promise<PlatformResult<InterviewSession>> {
  const result = await platformFetchResult<InterviewSession>(
    `/api/interviews/${encodeURIComponent(id)}/reopen`,
    { method: 'POST' },
  );
  if (!result.ok && result.usageLimit?.key === 'interview_boards') {
    return {
      ...result,
      error: 'You’ve reached your active board limit. End an active board to reopen this one.',
    };
  }
  return noteWrittenVersion(id, mapSessionResult(result));
}

/**
 * Remove a draft (never bound to a room) or an ended session. The server
 * answers 409 for a live room — end it first — and 404 for a row the caller
 * does not own.
 */
export async function deleteInterviewSession(
  id: string,
): Promise<PlatformResult<{ id: string; deleted: boolean }>> {
  return platformFetchResult<{ id: string; deleted: boolean }>(
    `/api/interviews/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
}

/**
 * Archive (hide from the working list) or restore one of the caller's boards.
 * Archiving never ends a live room or changes its status; the board stays
 * readable under the Archived view. 404 for a row the caller does not own.
 */
export async function setInterviewSessionArchived(
  id: string,
  archived: boolean,
): Promise<PlatformResult<{ id: string; archived: boolean; archivedAt: string | null }>> {
  return platformFetchResult<{ id: string; archived: boolean; archivedAt: string | null }>(
    `/api/interviews/${encodeURIComponent(id)}/${archived ? 'archive' : 'restore'}`,
    { method: 'POST' },
  );
}

export async function rotateInterviewToken(id: string): Promise<PlatformResult<InterviewSession>> {
  return noteWrittenVersion(
    id,
    mapSessionResult(
      await platformFetchResult<InterviewSession>(
        `/api/interviews/${encodeURIComponent(id)}/rotate-token`,
        { method: 'POST' },
      ),
    ),
  );
}

/** Host admit-roster row for a collab interview session. */
export interface InterviewParticipant {
  profileId: string;
  role: string;
  admissionStatus: 'pending' | 'approved' | 'kicked' | string;
  displayName: string;
  firstJoinedAt?: string;
  lastSeenAt?: string;
}

/**
 * Guest waiting-room entry. Creates (or refreshes) the pending participant row
 * that the collab-token mint requires: without it the interview document 403s
 * every guest and the host's admit roster has nobody to approve. Re-posting is
 * safe — an already-approved guest stays approved.
 */
export async function requestInterviewAdmission(
  token: string,
  displayName: string,
): Promise<PlatformResult<InterviewParticipant>> {
  return platformFetchResult<InterviewParticipant>(
    `/api/interviews/token/${encodeURIComponent(token)}/join-request`,
    { method: 'POST', body: JSON.stringify({ displayName }) },
  );
}

/** How many guests a session holds in each admission state (the host row aside). */
export interface InterviewRosterCounts {
  pending: number;
  approved: number;
  kicked: number;
}

/**
 * The host roster's page: the server returns at most its row bound, waiting
 * guests first. `counts` says how many each state really holds, and
 * `pendingCap` how many guests the waiting room takes before new ones are
 * turned away; both are absent from an older server's bare array.
 */
export type InterviewRosterResult = PlatformResult<InterviewParticipant[]> & {
  counts?: InterviewRosterCounts;
  pendingCap?: number;
};

interface InterviewRosterPage {
  items?: unknown;
  counts?: Partial<InterviewRosterCounts>;
  pendingCap?: unknown;
}

const ROSTER_LIMIT = 100;

export async function listInterviewParticipants(sessionId: string): Promise<InterviewRosterResult> {
  const result = await platformFetchResult<InterviewParticipant[] | InterviewRosterPage>(
    `/api/interviews/sessions/${encodeURIComponent(sessionId)}/participants?limit=${ROSTER_LIMIT}`,
  );
  if (!result.ok) return result;
  const data = result.data;
  if (Array.isArray(data) || data == null) {
    return { ok: true, status: result.status, data: data ?? null };
  }
  if (!Array.isArray(data.items)) {
    return { ok: false, status: result.status, error: 'Unexpected response' };
  }
  const pending = optionalCount(data.counts?.pending);
  const approved = optionalCount(data.counts?.approved);
  const kicked = optionalCount(data.counts?.kicked);
  const pendingCap = optionalCount(data.pendingCap);
  return {
    ok: true,
    status: result.status,
    data: data.items as InterviewParticipant[],
    ...(pending !== undefined && approved !== undefined && kicked !== undefined
      ? { counts: { pending, approved, kicked } }
      : {}),
    ...(pendingCap !== undefined ? { pendingCap } : {}),
  };
}

export async function approveInterviewParticipant(
  sessionId: string,
  profileId: string,
): Promise<PlatformResult<InterviewParticipant>> {
  return platformFetchResult<InterviewParticipant>(
    `/api/interviews/sessions/${encodeURIComponent(sessionId)}/participants/${encodeURIComponent(profileId)}/approve`,
    { method: 'POST' },
  );
}

export async function kickInterviewParticipant(
  sessionId: string,
  profileId: string,
): Promise<PlatformResult<InterviewParticipant>> {
  return platformFetchResult<InterviewParticipant>(
    `/api/interviews/sessions/${encodeURIComponent(sessionId)}/participants/${encodeURIComponent(profileId)}/kick`,
    { method: 'POST' },
  );
}
