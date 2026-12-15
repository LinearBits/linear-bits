import type { FeatureFlagKey } from '@/lib/featureFlags';
import {
  hasOverride,
  type AdminFeatureFlagChange,
  type AdminFeatureFlagState,
} from '@admin/modules/flags/featureFlagsApi';

/**
 * What the operator asked for, as intent rather than as a value.
 *
 * `reset` and `set(false)` are not the same operation even when they produce
 * the same value today: reset deletes the override row and lets the flag track
 * the shipped default again, while set pins it. Collapsing them to a boolean
 * is how a console ends up unable to ever return a flag to "default".
 */
export type FlagDraft = { kind: 'set'; enabled: boolean } | { kind: 'reset' };

export type FlagDraftMap = ReadonlyMap<FeatureFlagKey, FlagDraft>;

/** The server rejects a batch over this, and a partial publish is worse. */
export const FLAG_BATCH_LIMIT = 50;

/** The server requires 3–500 characters and stores it on the override row. */
const REASON_MIN = 3;
export const REASON_MAX = 500;

export type StagedChange = {
  key: FeatureFlagKey;
  label: string;
  draft: FlagDraft;
  from: string;
  to: string;
};

/**
 * What the operator will actually get.
 *
 * Resetting a DERIVED flag clears the override and hands the decision back to
 * the backend capability, so its result is `available`, not `defaultOn` — and
 * the label has to say which authority decided, or "default (off)" reads as a
 * promise the server does not keep.
 */
const describe = (state: AdminFeatureFlagState, draft: FlagDraft): string => {
  if (draft.kind === 'set') return draft.enabled ? 'on' : 'off';
  return state.derived
    ? `capability (${state.available ? 'on' : 'off'})`
    : `default (${state.defaultOn ? 'on' : 'off'})`;
};

const currently = (state: AdminFeatureFlagState): string =>
  hasOverride(state) ? (state.enabled ? 'on' : 'off') : `default (${state.enabled ? 'on' : 'off'})`;

/**
 * True when this draft asks the server for something it has already done.
 *
 * A `reset` with no override in force is silently ignored by the server, and a
 * `set` matching the stored value burns a version bump and an audit row for
 * nothing.
 */
export function isNoopDraft(state: AdminFeatureFlagState, draft: FlagDraft): boolean {
  if (draft.kind === 'reset') return !hasOverride(state);
  return state.enabled === draft.enabled;
}

/**
 * Drop every draft that is not a change against `states`.
 *
 * `stagedChanges` hides a no-op draft, so one that outlives the snapshot it was
 * made against goes INVISIBLE while staying armed: the staged list reads empty,
 * which disables Discard, drops the unsaved-changes guard and re-enables
 * Refresh — and the next, newer snapshot turns the survivor back into a real
 * change nobody asked for twice, carrying a reason typed for an incident that is
 * already over. So this runs on every snapshot replacement, not only at the
 * moment a switch is thrown.
 *
 * A draft for a key the server does not publish goes too: `stagedChanges` skips
 * it and `buildFlagRows` renders no row for it, which is the same invisibility.
 */
export function pruneDrafts(
  states: readonly AdminFeatureFlagState[],
  drafts: FlagDraftMap,
): FlagDraftMap {
  const byKey = new Map(states.map((state) => [state.key, state]));
  const next = new Map(drafts);
  for (const [key, draft] of drafts) {
    const state = byKey.get(key);
    if (!state || isNoopDraft(state, draft)) next.delete(key);
  }
  // Same size means same contents — every removal shrinks it. Returning the
  // original map keeps a no-op prune from re-rendering the whole switchboard.
  return next.size === drafts.size ? drafts : next;
}

/**
 * The changes a publish would actually send.
 *
 * Pruning here is presentation only — `pruneDrafts` keeps the stored map free of
 * drafts that are not changes, so an invisible draft cannot sit in it and re-arm
 * itself against a newer snapshot after a refresh or a conflict re-read.
 */
export function stagedChanges(
  states: readonly AdminFeatureFlagState[],
  drafts: FlagDraftMap,
): StagedChange[] {
  const byKey = new Map(states.map((state) => [state.key, state]));
  const out: StagedChange[] = [];
  for (const [key, draft] of drafts) {
    const state = byKey.get(key);
    if (!state) continue;
    if (isNoopDraft(state, draft)) continue;
    out.push({
      key,
      label: state.label,
      draft,
      from: currently(state),
      to: describe(state, draft),
    });
  }
  // Sorted so the audit row's record_id and summary are deterministic, which is
  // what makes two identical incidents comparable in the log afterwards.
  return out.sort((a, b) => a.key.localeCompare(b.key));
}

export function buildFlagChanges(
  states: readonly AdminFeatureFlagState[],
  changes: readonly StagedChange[],
): AdminFeatureFlagChange[] {
  const byKey = new Map(states.map((state) => [state.key, state]));
  return changes.map((change) => {
    const state = byKey.get(change.key);
    if (!state) throw new Error(`Feature flag ${change.key} is missing from the server catalog.`);
    return change.draft.kind === 'reset'
      ? { key: change.key, expectedVersion: state.version, reset: true }
      : { key: change.key, expectedVersion: state.version, enabled: change.draft.enabled };
  });
}

export function reasonError(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed.length < REASON_MIN) return `Give a reason of at least ${REASON_MIN} characters.`;
  if (trimmed.length > REASON_MAX) return `Reasons are capped at ${REASON_MAX} characters.`;
  return null;
}

/**
 * The drafts that would put flags back the way an audit entry found them.
 *
 * Intent, not value: a flag that had no override before the change is restored
 * with a reset (back to tracking its default), not pinned to whatever that
 * default happened to resolve to. Keys the server no longer publishes, and
 * flags already at their previous state, are left out — an empty map is what
 * disables Revert.
 */
export function revertDrafts(
  states: readonly AdminFeatureFlagState[],
  before: readonly { key: string; enabled: boolean; overridden: boolean }[],
): Map<FeatureFlagKey, FlagDraft> {
  const byKey = new Map(states.map((state) => [state.key as string, state]));
  const out = new Map<FeatureFlagKey, FlagDraft>();
  for (const previous of before) {
    const state = byKey.get(previous.key);
    if (!state) continue;
    const draft: FlagDraft = previous.overridden
      ? { kind: 'set', enabled: previous.enabled }
      : { kind: 'reset' };
    if (!isNoopDraft(state, draft)) out.set(state.key, draft);
  }
  return out;
}

/** The reason a revert stages, appended once to whatever is already typed. */
export function revertReason(current: string, entryId: number): string {
  const note = `Revert change #${entryId}`;
  const trimmed = current.trim();
  if (!trimmed) return note;
  return trimmed.includes(note) ? current : `${trimmed}; ${note}`;
}
