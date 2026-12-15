/**
 * Orbit — the wire contract for reactions and short comments.
 *
 * Routes, envelopes and field names are the Go handler's
 * (backend/internal/domains/learning/orbit/api.go) and are pinned by
 * learningRouteContract.test.ts. Every call inlines its path literal so that
 * pin can read it; a helper that assembled the path would hide the route from
 * the guard and let the two sides drift.
 *
 * The parsers are liberal on shape (a row that cannot be identified is
 * dropped, an unknown reaction reads as none) but strict on vocabulary, so a
 * future fifth grade never reaches a shell the client cannot draw.
 */
import { isRecord } from '@/lib/utils/isRecord';
import {
  isOrbitEntityType,
  isOrbitReaction,
  type OrbitEntityType,
  type OrbitReaction,
} from '@/lib/orbit/reactions';
import { platformFetchResult, type PlatformResult } from './platformClient';

interface OrbitAuthor {
  profileId: string;
  displayName: string;
  avatarSeed: string;
}

export interface OrbitLevel {
  reaction: OrbitReaction;
  count: number;
}

export interface OrbitElectron {
  profileId: string;
  displayName: string;
  avatarSeed: string;
  reaction: OrbitReaction;
  reactedAt: string;
  commentId: string | null;
  excerpt: string | null;
}

export interface OrbitComment {
  id: string;
  entityType: OrbitEntityType;
  entityId: string;
  /** Null once the author's account is gone. */
  author: OrbitAuthor | null;
  reaction: OrbitReaction | null;
  body: string;
  createdAt: string;
  editedAt: string | null;
  mine: boolean;
}

export interface OrbitSnapshot {
  entityType: OrbitEntityType;
  entityId: string;
  /** Every shell, innermost first, zero counts included. */
  levels: OrbitLevel[];
  electrons: OrbitElectron[];
  /** Reactors per shell beyond the electrons returned. */
  overflow: Partial<Record<OrbitReaction, number>>;
  mine: OrbitReaction | null;
  comments: OrbitComment[];
  nextBefore: string | null;
  nextBeforeId: string | null;
  commentCount: number;
  canModerate: boolean;
}

interface OrbitCommentsPage {
  comments: OrbitComment[];
  nextBefore: string | null;
  nextBeforeId: string | null;
}

interface OrbitLevelsResult {
  levels: OrbitLevel[];
  mine: OrbitReaction | null;
}

interface OrbitPostResult extends OrbitLevelsResult {
  comment: OrbitComment;
}

function readString(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  return typeof value === 'string' ? value : '';
}

function readNumber(source: Record<string, unknown>, key: string): number {
  const value = source[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function readReaction(value: unknown): OrbitReaction | null {
  return isOrbitReaction(value) ? value : null;
}

function readNullableString(source: Record<string, unknown>, key: string): string | null {
  const value = source[key];
  return typeof value === 'string' && value !== '' ? value : null;
}

function parseOrbitLevels(value: unknown): OrbitLevel[] {
  if (!Array.isArray(value)) return [];
  const out: OrbitLevel[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const reaction = readReaction(raw.reaction);
    if (!reaction) continue;
    out.push({ reaction, count: Math.max(0, Math.round(readNumber(raw, 'count'))) });
  }
  return out;
}

function parseAuthor(value: unknown): OrbitAuthor | null {
  if (!isRecord(value)) return null;
  const profileId = readString(value, 'profileId');
  if (!profileId) return null;
  return {
    profileId,
    displayName: readString(value, 'displayName'),
    avatarSeed: readString(value, 'avatarSeed'),
  };
}

function parseElectron(value: unknown): OrbitElectron | null {
  if (!isRecord(value)) return null;
  const profileId = readString(value, 'profileId');
  const reaction = readReaction(value.reaction);
  if (!profileId || !reaction) return null;
  return {
    profileId,
    displayName: readString(value, 'displayName'),
    avatarSeed: readString(value, 'avatarSeed'),
    reaction,
    reactedAt: readString(value, 'reactedAt'),
    commentId: readNullableString(value, 'commentId'),
    excerpt: readNullableString(value, 'excerpt'),
  };
}

function parseOrbitComment(value: unknown): OrbitComment | null {
  if (!isRecord(value)) return null;
  const id = readString(value, 'id');
  const entityType = value.entityType;
  if (!id || !isOrbitEntityType(entityType)) return null;
  return {
    id,
    entityType,
    entityId: readString(value, 'entityId'),
    author: parseAuthor(value.author),
    reaction: readReaction(value.reaction),
    body: readString(value, 'body'),
    createdAt: readString(value, 'createdAt'),
    editedAt: readNullableString(value, 'editedAt'),
    mine: value.mine === true,
  };
}

function parseComments(value: unknown): OrbitComment[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(parseOrbitComment)
    .filter((comment): comment is OrbitComment => comment !== null);
}

function parseOverflow(value: unknown): Partial<Record<OrbitReaction, number>> {
  const out: Partial<Record<OrbitReaction, number>> = {};
  if (!isRecord(value)) return out;
  for (const [key, count] of Object.entries(value)) {
    if (isOrbitReaction(key) && typeof count === 'number' && count > 0)
      out[key] = Math.round(count);
  }
  return out;
}

export function parseOrbitSnapshot(value: unknown): OrbitSnapshot | null {
  if (!isRecord(value)) return null;
  const entityType = value.entityType;
  const entityId = readString(value, 'entityId');
  if (!isOrbitEntityType(entityType) || !entityId) return null;
  const electrons = Array.isArray(value.electrons)
    ? value.electrons
        .map(parseElectron)
        .filter((electron): electron is OrbitElectron => electron !== null)
    : [];
  return {
    entityType,
    entityId,
    levels: parseOrbitLevels(value.levels),
    electrons,
    overflow: parseOverflow(value.overflow),
    mine: readReaction(value.mine),
    comments: parseComments(value.comments),
    nextBefore: readNullableString(value, 'nextBefore'),
    nextBeforeId: readNullableString(value, 'nextBeforeId'),
    commentCount: Math.max(0, Math.round(readNumber(value, 'commentCount'))),
    canModerate: value.canModerate === true,
  };
}

function parseLevelsResult(value: unknown): OrbitLevelsResult | null {
  if (!isRecord(value)) return null;
  return { levels: parseOrbitLevels(value.levels), mine: readReaction(value.mine) };
}

function parsePostResult(value: unknown): OrbitPostResult | null {
  if (!isRecord(value)) return null;
  const comment = parseOrbitComment(value.comment);
  if (!comment) return null;
  return { comment, levels: parseOrbitLevels(value.levels), mine: readReaction(value.mine) };
}

function parseCommentsPage(value: unknown): OrbitCommentsPage | null {
  if (!isRecord(value)) return null;
  return {
    comments: parseComments(value.comments),
    nextBefore: readNullableString(value, 'nextBefore'),
    nextBeforeId: readNullableString(value, 'nextBeforeId'),
  };
}

/**
 * A 2xx whose body does not parse is reported as a failure, not as an empty
 * orbit: an empty atom is a real answer and must never be invented.
 */
function mapResult<T>(
  result: PlatformResult<unknown>,
  parse: (value: unknown) => T | null,
): PlatformResult<T> {
  if (!result.ok) return result;
  const data = parse(result.data);
  if (data === null) return { ok: false, status: result.status, error: 'unreadable response' };
  return { ok: true, status: result.status, data };
}

export function fetchOrbit(
  entityType: OrbitEntityType,
  entityId: string,
  signal?: AbortSignal,
): Promise<PlatformResult<OrbitSnapshot>> {
  return platformFetchResult<unknown>(
    `/api/orbit/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`,
    signal ? { signal } : {},
  ).then((result) => mapResult(result, parseOrbitSnapshot));
}

export function setOrbitReaction(
  entityType: OrbitEntityType,
  entityId: string,
  reaction: OrbitReaction,
): Promise<PlatformResult<OrbitLevelsResult>> {
  return platformFetchResult<unknown>(
    `/api/orbit/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}/reaction`,
    { method: 'PUT', body: JSON.stringify({ reaction }) },
  ).then((result) => mapResult(result, parseLevelsResult));
}

export function clearOrbitReaction(
  entityType: OrbitEntityType,
  entityId: string,
): Promise<PlatformResult<OrbitLevelsResult>> {
  return platformFetchResult<unknown>(
    `/api/orbit/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}/reaction`,
    { method: 'DELETE' },
  ).then((result) => mapResult(result, parseLevelsResult));
}

export function listOrbitComments(
  entityType: OrbitEntityType,
  entityId: string,
  cursor?: { before: string; beforeId: string } | null,
  limit = 20,
): Promise<PlatformResult<OrbitCommentsPage>> {
  const query = new URLSearchParams({ limit: String(limit) });
  if (cursor) {
    query.set('before', cursor.before);
    query.set('beforeId', cursor.beforeId);
  }
  return platformFetchResult<unknown>(
    `/api/orbit/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}/comments?${query.toString()}`,
  ).then((result) => mapResult(result, parseCommentsPage));
}

/** The signed-in learner's own comments across every entity, newest first. */
export function listMyOrbitComments(
  limit = 50,
  signal?: AbortSignal,
): Promise<PlatformResult<OrbitCommentsPage>> {
  return platformFetchResult<unknown>(
    `/api/orbit/comments/mine?limit=${limit}`,
    signal ? { signal } : {},
  ).then((result) => mapResult(result, parseCommentsPage));
}

export function postOrbitComment(
  entityType: OrbitEntityType,
  entityId: string,
  input: { body: string; reaction?: OrbitReaction | null | undefined },
): Promise<PlatformResult<OrbitPostResult>> {
  return platformFetchResult<unknown>(
    `/api/orbit/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}/comments`,
    {
      method: 'POST',
      body: JSON.stringify({
        body: input.body,
        ...(input.reaction ? { reaction: input.reaction } : {}),
      }),
    },
  ).then((result) => mapResult(result, parsePostResult));
}

export function editOrbitComment(
  id: string,
  body: string,
): Promise<PlatformResult<{ comment: OrbitComment }>> {
  return platformFetchResult<unknown>(`/api/orbit/comments/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ body }),
  }).then((result) =>
    mapResult(result, (value) => {
      const comment = isRecord(value) ? parseOrbitComment(value.comment) : null;
      return comment ? { comment } : null;
    }),
  );
}

export function deleteOrbitComment(id: string): Promise<PlatformResult<null>> {
  return platformFetchResult<null>(`/api/orbit/comments/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
