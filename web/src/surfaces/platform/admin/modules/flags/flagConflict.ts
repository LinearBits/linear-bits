import type { FeatureFlagKey } from '@/lib/featureFlags';
import { hasOverride, type AdminFeatureFlagState } from '@admin/modules/flags/featureFlagsApi';
import type { FlagDraft } from './flagDrafts';

export type ConflictRow = {
  key: FeatureFlagKey;
  label: string;
  /** What this console believed when it built the batch. */
  base: AdminFeatureFlagState;
  /** What the server holds now. */
  server: AdminFeatureFlagState;
  draft: FlagDraft;
  /** The other operator already landed the change this draft asks for. */
  agreesWithDraft: boolean;
  reason: string;
  updatedBy?: string;
  updatedAt?: string;
};

/**
 * Which of the staged keys actually moved under us.
 *
 * The server names only the first conflicting key in its 409, so the recovery
 * re-fetches and diffs instead of parsing the message. Nothing was published —
 * the whole batch runs in one transaction — so every draft is still valid, it
 * just needs a fresh `expectedVersion` or an explicit surrender.
 */
export function conflictRows(
  base: readonly AdminFeatureFlagState[],
  server: readonly AdminFeatureFlagState[],
  drafts: ReadonlyMap<FeatureFlagKey, FlagDraft>,
): ConflictRow[] {
  const baseByKey = new Map(base.map((state) => [state.key, state]));
  const serverByKey = new Map(server.map((state) => [state.key, state]));
  const out: ConflictRow[] = [];
  for (const [key, draft] of drafts) {
    const before = baseByKey.get(key);
    const now = serverByKey.get(key);
    if (!before || !now || before.version === now.version) continue;
    const wanted = draft.kind === 'reset' ? !hasOverride(now) : now.enabled === draft.enabled;
    out.push({
      key,
      label: now.label,
      base: before,
      server: now,
      draft,
      agreesWithDraft: wanted,
      reason: now.reason ?? '',
      ...(now.updatedBy ? { updatedBy: now.updatedBy } : {}),
      ...(now.updatedAt ? { updatedAt: now.updatedAt } : {}),
    });
  }
  return out.sort((a, b) => a.key.localeCompare(b.key));
}
