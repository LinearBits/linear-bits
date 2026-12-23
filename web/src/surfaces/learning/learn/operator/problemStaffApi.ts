import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import { setProblemVerification } from '@/lib/problem/problemVerificationStore';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  replaceMemoryRoomOverridesForItem,
  type MemoryRoomOverride,
} from '@/lib/memory/memoryRoomOverrides';
import type { MemoryRoomPublishStatus } from '@/lib/memory/memoryRoomPublishStatus';

/**
 * Learner-side clients for the staff controls on problem pages. The admin
 * console has its own clients under `@admin/**`, which the app may not import.
 */

export type ProblemStaffTarget = Readonly<{
  itemId: string;
  title: string;
  pluginId?: string | undefined;
  courseId?: string | undefined;
}>;

export type ProblemVerificationRecord = Readonly<{
  itemId: string;
  verified: boolean;
  note: string;
  verifiedAt: string | null;
  verifiedBy: string | null;
  version: number;
  updatedAt: string | null;
}>;

const itemPath = (itemId: string) =>
  `/api/admin/problems/${encodeURIComponent(itemId)}/verification`;

export async function readProblemVerification(itemId: string): Promise<ProblemVerificationRecord> {
  const res = await platformFetchStatus<ProblemVerificationRecord>(itemPath(itemId));
  if (!res.ok) throw new Error(res.error);
  return res.data;
}

export async function saveProblemVerification(
  itemId: string,
  input: Readonly<{ verified: boolean; note: string; expectedVersion: number }>,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ProblemVerificationRecord> {
  const res = await platformAuthRequest<ProblemVerificationRecord>(itemPath(itemId), {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(res.error);
  setProblemVerification(itemId, res.data.verified ? res.data.verifiedAt : null, runtime);
  return res.data;
}

export type StaffRoomState = Readonly<{
  roomId: string;
  publishStatus: MemoryRoomPublishStatus;
  isDefault: boolean;
  sortOrder: number | null;
  version: number;
  statusNote: string | null;
}>;

type AdminOverrideRow = StaffRoomState & { itemId: string; hidden: boolean };

/** Every override row the review desk holds for one problem, keyed by room. */
export async function readStaffRoomStates(
  itemId: string,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ReadonlyMap<string, StaffRoomState>> {
  const res = await platformFetchStatus<{ overrides: AdminOverrideRow[] }>(
    '/api/admin/memory-rooms',
  );
  if (!res.ok) throw new Error(res.error);
  const rows = (res.data.overrides ?? []).filter((row) => row.itemId === itemId);
  // Keep the learner mirror in step with what the desk just reported.
  replaceMemoryRoomOverridesForItem(
    itemId,
    rows.map((row): MemoryRoomOverride => ({
      itemId,
      roomId: row.roomId,
      publishStatus: row.publishStatus,
      hidden: row.hidden,
      isDefault: row.isDefault,
      sortOrder: row.sortOrder,
    })),
    runtime,
  );
  return new Map(rows.map((row) => [row.roomId, row]));
}

/** Move one room through the publication lifecycle, then refresh the item. */
export async function setStaffRoomStatus(
  itemId: string,
  roomId: string,
  input: Readonly<{
    publishStatus: MemoryRoomPublishStatus;
    reason: string;
    expectedVersion: number;
    statusNote: string | null;
  }>,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ReadonlyMap<string, StaffRoomState>> {
  const res = await platformAuthRequest<{ override: AdminOverrideRow }>(
    `/api/admin/memory-rooms/${encodeURIComponent(itemId)}/${encodeURIComponent(roomId)}/status`,
    { method: 'POST', body: JSON.stringify(input) },
  );
  if (!res.ok) throw new Error(res.error);
  return readStaffRoomStates(itemId, runtime);
}

/** Make one published room the platform default, then refresh the item. */
export async function setStaffDefaultRoom(
  itemId: string,
  roomId: string,
  input: Readonly<{ reason: string; expectedVersion: number }>,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ReadonlyMap<string, StaffRoomState>> {
  const res = await platformAuthRequest<{ overrides: MemoryRoomOverride[] }>(
    `/api/admin/memory-rooms/${encodeURIComponent(itemId)}/${encodeURIComponent(roomId)}/default`,
    { method: 'POST', body: JSON.stringify(input) },
  );
  if (!res.ok) throw new Error(res.error);
  return readStaffRoomStates(itemId, runtime);
}

export type StaffProblemAccess = Readonly<{
  problemId: string;
  isPro: boolean;
  effectivePro: boolean;
  /** A paywall row the Free/Pro switch does not own (an offer, another entitlement). */
  foreignRequirement: boolean;
  inheritedFrom: readonly string[];
}>;

type ContentAccessSnapshot = {
  problems: {
    id: string;
    isPro: boolean;
    effectivePro: boolean;
    requirement?: unknown;
    inheritedFrom?: string[];
    placements?: { itemId: string }[];
  }[];
};

/**
 * The Free/Pro state of the catalog problem behind a learner item. Content
 * access is keyed by problem, and one problem can sit in several courses, so
 * the item is found among its placements.
 */
export async function readStaffProblemAccess(
  itemId: string,
  pluginId?: string,
): Promise<StaffProblemAccess | null> {
  const res = await platformFetchStatus<ContentAccessSnapshot>('/api/admin/learn/content-access');
  if (!res.ok) throw new Error(res.error);
  const problems = res.data.problems ?? [];
  // The placement is authoritative; an id match is only a fallback, because a
  // legacy alias row can share the id while another row owns the placement.
  const problem =
    problems.find((row) => row.placements?.some((placement) => placement.itemId === itemId)) ??
    problems.find((row) => row.id === itemId) ??
    (pluginId === undefined ? undefined : problems.find((row) => row.id === pluginId));
  if (!problem) return null;
  return {
    problemId: problem.id,
    isPro: problem.isPro,
    effectivePro: problem.effectivePro,
    foreignRequirement: problem.requirement != null,
    inheritedFrom: problem.inheritedFrom ?? [],
  };
}

export async function saveStaffProblemAccess(
  problemId: string,
  isPro: boolean,
  reason: string,
): Promise<void> {
  const res = await platformAuthRequest<{ ok: boolean }>('/api/admin/learn/content-access', {
    method: 'PUT',
    body: JSON.stringify({ problems: [{ problemId, isPro }], reason }),
  });
  if (!res.ok) throw new Error(res.error);
}
