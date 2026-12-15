import { createSyncStore, type SyncStore } from '@/store/createSyncStore';
import { createServerSync, type ServerSync } from '@/store/persistence/sync/syncEngine';
import { SYNC_OK } from '@/lib/network/syncResult';
export { serverLevelProgress } from '@/lib/progression/serverLevelProgress';
import { STORAGE_NS } from '@/store/storageKeys';
import { createAudienceEnvelope } from '@/store/persistence/sync/audienceEnvelope';

/**
 * Learner XP ledger — an **offline estimate**, never a confirmed total.
 *
 * The server derives XP and badges from rows it owns (`/api/learning/rewards`)
 * and ignores anything a client claims, so this ledger is not uploaded and is not
 * reconciled with the server's number: whenever the server answers, its total
 * replaces this one outright (see `useProgression`). Summing the two would be
 * double counting — they are two different economies scoring the same work, at
 * 50 XP per solve here and 20 XP per source-day there.
 *
 * What it is still for: a signed-out or offline learner gets the full experience —
 * a level, a bar and a badge wall — from durable local state alone, with the UI
 * labelling it as an estimate rather than passing it off as confirmed.
 *
 * The design rests on one rule: **an award's XP is a pure function of durable
 * learner state**, addressed by a stable key. Awarding is therefore idempotent by
 * construction rather than by bookkeeping — re-deriving `solved:x` for a problem
 * that was already solved produces the same key and the same 50 XP, so nothing
 * can be granted twice, and a device that was offline for a month catches up in
 * full the first time it reconciles.
 */
export type XpAwardKind = 'solved' | 'review' | 'streak' | 'daily' | 'course';

export interface XpAward {
  /** Stable identity, e.g. `solved:prep-arrays-two-sum`. Also the ledger key. */
  key: string;
  kind: XpAwardKind;
  xp: number;
  /** Epoch ms this award was first observed. */
  at: number;
}

export interface XpData {
  awards: Record<string, XpAward>;
}

/**
 * The local estimate's ladder — flat, one level per `XP_PER_LEVEL`. Deliberately
 * NOT the server's `profiles.level` formula; see `serverLevelProgress` for that
 * one. The two must never be mixed: a server XP total walked up this ladder drew
 * a bar that filled at the wrong rate and then ran past its own maximum.
 */
export const XP_PER_LEVEL = 250;

export const XP_VALUES: Record<XpAwardKind, number> = {
  solved: 50,
  review: 10,
  streak: 100,
  daily: 30,
  course: 200,
};

/** Day-streak lengths worth an award. Mirrors the dashboard's milestone copy. */
const XP_STREAK_MILESTONES = [7, 30, 100] as const;

/**
 * Cap on repetitions counted per card. Unbounded reps would let one over-drilled
 * card out-earn an entire course, and the ledger entry stays a single row either way.
 */
const MAX_SCORED_REPS = 50;

const KEY = `${STORAGE_NS}:learner-xp`;
const EMPTY: XpData = { awards: {} };

// Ownership survives reloads, but deliberately follows the stable user id: the
// session epoch only scopes server requests and must not discard this same user's
// offline estimate when their cookie is refreshed.
let accountAudience: string | null = null;

const AWARD_KINDS = new Set<string>(['solved', 'review', 'streak', 'daily', 'course']);

function isXpData(value: unknown): value is XpData {
  if (!value || typeof value !== 'object') return false;
  const awards = (value as Partial<XpData>).awards;
  if (!awards || typeof awards !== 'object') return false;
  return Object.values(awards).every((award) => {
    if (!award || typeof award !== 'object') return false;
    const entry = award as XpAward;
    return typeof entry.key === 'string' && typeof entry.xp === 'number';
  });
}

function normalize(raw: XpData): XpData {
  const awards: Record<string, XpAward> = {};
  for (const [key, award] of Object.entries(raw.awards ?? {})) {
    if (!key || !AWARD_KINDS.has(award?.kind)) continue;
    awards[key] = {
      key,
      kind: award.kind,
      xp: Number.isFinite(award.xp) ? Math.max(0, Math.round(award.xp)) : 0,
      at: Number.isFinite(award.at) ? Math.max(0, Math.round(award.at)) : 0,
    };
  }
  return { awards };
}

const envelope = createAudienceEnvelope<XpData>({
  key: KEY,
  empty: EMPTY,
  isData: isXpData,
  normalize,
});

function persistXp(value: XpData): void {
  envelope.persist(accountAudience, value);
}

function load(): XpData {
  const stored = envelope.read();
  accountAudience = stored.accountAudience;
  return stored.data;
}

// ─── Derivation ────────────────────────────────────────────────────────────────

/** The durable facts every award is derived from. Kept structural so this stays pure. */
export interface ProgressionSignals {
  /** Problems with a latched canonical run / mastery. */
  solvedIds: string[];
  /** problemId → completed spaced-repetition repetitions. */
  reviewReps: Record<string, number>;
  /** Longest day-streak ever reached (not just the current one). */
  bestDayStreak: number;
  /** 'YYYY-MM-DD' of every completed daily challenge. */
  completedDailyDates: string[];
  /** Courses (or sections) the learner has finished. */
  completedCourseIds: string[];
}

/** Longest run of consecutive active days anywhere in the activity map. */
export function bestDayStreak(days: Record<string, number>): number {
  const active = Object.keys(days)
    .filter((key) => (days[key] ?? 0) > 0)
    .sort();
  let best = 0;
  let run = 0;
  let previous = '';
  for (const key of active) {
    const parsed = Date.parse(`${key}T00:00:00Z`);
    if (!Number.isFinite(parsed)) continue;
    const yesterday = new Date(parsed - 86_400_000).toISOString().slice(0, 10);
    run = previous === yesterday ? run + 1 : 1;
    previous = key;
    if (run > best) best = run;
  }
  return best;
}

/**
 * Every award the learner has earned, given their current state. Pure — the same
 * signals always produce the same keys and the same XP.
 */
export function deriveXpAwards(signals: ProgressionSignals, now = Date.now()): XpAward[] {
  const awards: XpAward[] = [];
  const push = (key: string, kind: XpAwardKind, xp: number): void => {
    if (xp > 0) awards.push({ key, kind, xp, at: now });
  };

  for (const id of signals.solvedIds) push(`solved:${id}`, 'solved', XP_VALUES.solved);
  for (const [id, reps] of Object.entries(signals.reviewReps)) {
    push(`review:${id}`, 'review', XP_VALUES.review * Math.min(reps, MAX_SCORED_REPS));
  }
  for (const milestone of XP_STREAK_MILESTONES) {
    if (signals.bestDayStreak >= milestone) push(`streak:${milestone}`, 'streak', XP_VALUES.streak);
  }
  for (const date of signals.completedDailyDates) push(`daily:${date}`, 'daily', XP_VALUES.daily);
  for (const id of signals.completedCourseIds) push(`course:${id}`, 'course', XP_VALUES.course);
  return awards;
}

/**
 * Fold derived awards into a ledger. The earliest observation wins the timestamp
 * (so a badge keeps the day it was earned) and the larger XP wins the value (a
 * card gains reps, it never loses them) — both make the fold order-independent.
 */
export function mergeXp(local: XpData, remote: XpData): XpData {
  const awards: Record<string, XpAward> = { ...local.awards };
  for (const [key, award] of Object.entries(remote.awards)) {
    const mine = awards[key];
    awards[key] = mine
      ? {
          key,
          kind: mine.kind,
          xp: Math.max(mine.xp, award.xp),
          at: mine.at && award.at ? Math.min(mine.at, award.at) : mine.at || award.at,
        }
      : award;
  }
  return { awards };
}

export function totalXp(data: XpData): number {
  return Object.values(data.awards).reduce((sum, award) => sum + award.xp, 0);
}

export function xpLevel(xp: number): number {
  return Math.floor(Math.max(0, xp) / XP_PER_LEVEL) + 1;
}

/** XP earned inside the current level, and what the level costs. */
export function xpLevelProgress(xp: number): { into: number; span: number } {
  return { into: Math.max(0, xp) % XP_PER_LEVEL, span: XP_PER_LEVEL };
}

// ─── Store ─────────────────────────────────────────────────────────────────────

// Explicitly annotated (here and on `store` below): the pull reads `store`, which
// is itself built from this engine's `save`, and TypeScript cannot infer through
// that cycle — without the annotations both collapse to `any`.
//
// There is no server half to this engine: the ledger is a local estimate the
// server's own numbers override, so `pull` is the local value and `push` is a
// no-op that never reports failure. It is registered anyway for the shared
// sign-out `reset` and account-switch replace every other learner store has —
// without it the previous account's estimate stayed visible to the next user of a
// shared browser.
const xpSync: ServerSync<XpData> = createServerSync<XpData>({
  key: KEY,
  hydratePriority: 5,
  empty: EMPTY,
  // Returning the local value (not null) keeps `hydrateReplace` from reporting a
  // failed pull, which would stall every other learner store's hydrate.
  pull: async (): Promise<XpData | null> => store.get(),
  push: async () => SYNC_OK,
  merge: mergeXp,
  persist: persistXp,
  onReset: () => {
    accountAudience = null;
    persistXp(store.get());
  },
});

const store: SyncStore<XpData> = createSyncStore<XpData>(KEY, load, xpSync.save);
xpSync.attach(store);

export function useXp(): XpData {
  return store.use();
}

/** @internal test-only */
export function xpSnapshotForTests(): XpData {
  return store.get();
}

export interface XpAudienceTransition {
  discardedAccountData: boolean;
  migratedLocalData: boolean;
}

export interface XpMutationGuard {
  accountAudience: string | null;
  isCurrent: () => boolean;
}

/** Bind the device ledger to a local visitor or one exact account session. */
export function activateXpAudience(nextAccountAudience: string | null): XpAudienceTransition {
  if (accountAudience === nextAccountAudience) {
    return { discardedAccountData: false, migratedLocalData: false };
  }

  const previousAccountAudience = accountAudience;
  accountAudience = nextAccountAudience;
  if (previousAccountAudience !== null) store.set({ awards: {} });
  else persistXp(store.get());
  return {
    discardedAccountData: previousAccountAudience !== null,
    migratedLocalData: previousAccountAudience === null && nextAccountAudience !== null,
  };
}

export function xpAudienceIsCurrent(expectedAccountAudience: string | null): boolean {
  return accountAudience === expectedAccountAudience;
}

export function xpAudienceWillDiscard(nextAccountAudience: string | null): boolean {
  return accountAudience !== null && accountAudience !== nextAccountAudience;
}

/** @internal test-only */
export function resetXpForTests(): void {
  accountAudience = null;
  store.set({ awards: {} });
}

/**
 * Award everything the learner's current state entitles them to. Returns the keys
 * that were newly granted, so a caller can celebrate them; calling it twice with
 * unchanged state returns an empty list.
 */
export function reconcileXp(
  signals: ProgressionSignals,
  now = Date.now(),
  guard?: XpMutationGuard,
): string[] {
  const derived = deriveXpAwards(signals, now);
  if (derived.length === 0) return [];
  const granted: string[] = [];
  store.update((data) => {
    if (guard && (accountAudience !== guard.accountAudience || !guard.isCurrent())) {
      return data;
    }
    const next: Record<string, XpAward> = { ...data.awards };
    let changed = false;
    for (const award of derived) {
      const mine = next[award.key];
      if (!mine) granted.push(award.key);
      if (mine && mine.xp >= award.xp) continue;
      next[award.key] = mine ? { ...mine, xp: award.xp } : award;
      changed = true;
    }
    return changed ? { awards: next } : data;
  });
  return granted;
}
