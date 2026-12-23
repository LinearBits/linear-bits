import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

/**
 * The newest `updatedAt` this tab has seen per interview session, from its own
 * acknowledged writes and the reads the console merged. It is what the
 * console's notes/rubric save sends as `expectedUpdatedAt`, so a copy another
 * tab or device saved since is refused (409) and rebased, never overwritten.
 *
 * Only record a version whose content this tab knows: a read it merged, a write
 * the server checked against the version it named (`expectedUpdatedAt`), or an
 * unversioned write (the board autosave) whose answer says it replaced the very
 * version this tab already knew (`previousUpdatedAt`). An unversioned write's
 * answer adopted regardless spanned whatever another device saved in between,
 * and the next notes save then overwrote it without a 409.
 */
const INTERVIEW_VERSIONS_TOKEN = createRuntimeToken<Map<string, string>>(
  'platform/api/interviewVersions',
);

function versionsFor(runtime: AppRuntime): Map<string, string> {
  return runtime.get(INTERVIEW_VERSIONS_TOKEN, (rt) => {
    const map = new Map<string, string>();
    rt.onAccountReset(() => {
      map.clear();
    });
    return map;
  });
}

/** Microsecond sort key; the server sends up to six fractional digits. */
function versionKey(updatedAt: string): number {
  const ms = Date.parse(updatedAt);
  if (!Number.isFinite(ms)) return Number.NaN;
  const micros = Number((/\.(\d+)/.exec(updatedAt)?.[1] ?? '').padEnd(6, '0').slice(3, 6));
  return ms * 1000 + micros;
}

export function noteInterviewVersion(
  sessionId: string,
  updatedAt: unknown,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (typeof updatedAt !== 'string' || !updatedAt) return;
  const latest = versionsFor(runtime);
  const known = latest.get(sessionId);
  // An ack that arrives after a newer one must not move the version back.
  if (known && versionKey(known) > versionKey(updatedAt)) return;
  latest.set(sessionId, updatedAt);
}

/**
 * An acknowledged write that named no `expectedUpdatedAt`. Its version is
 * adopted only when the server says it replaced the version this tab already
 * knew; otherwise the next versioned save meets a 409 and rebases onto a read,
 * which is the point. An answer without `previousUpdatedAt` (an older server,
 * or end/reopen/rotate) adopts nothing for the same reason.
 */
export function noteUnversionedWrite(
  sessionId: string,
  updatedAt: unknown,
  previousUpdatedAt: unknown,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (typeof previousUpdatedAt !== 'string' || !previousUpdatedAt) return;
  const known = versionsFor(runtime).get(sessionId);
  if (!known || versionKey(known) !== versionKey(previousUpdatedAt)) return;
  noteInterviewVersion(sessionId, updatedAt, runtime);
}

/** The version to send as `expectedUpdatedAt`, exactly as the server sent it; null when unknown. */
export function latestInterviewVersion(
  sessionId: string,
  runtime: AppRuntime = currentAppRuntime(),
): string | null {
  return versionsFor(runtime).get(sessionId) ?? null;
}

export function __resetInterviewVersionsForTests(runtime: AppRuntime = currentAppRuntime()): void {
  versionsFor(runtime).clear();
}
