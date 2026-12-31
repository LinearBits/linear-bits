import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { currentAccountSession } from '@/lib/session/accountSession';
import { claimGuestTemplates } from '@/lib/templates/templateLocalCopies';
import { getPlatformFetchAudience } from '@/platform/api/platformClient';
import {
  createPrepPlan,
  getPrepPlan,
  listPrepPlans,
  setPrepPlanArchived,
  updatePrepPlan,
  type PrepPlanSummary,
} from '@/platform/api/prepPlansApi';
import { planActivePointer } from '@/store/study/planActivePointer';
import { isLocalId } from '@/store/guestPersistence/localId';
import {
  claimGuestPrepPlan,
  claimGuestPrepPlans,
  clearGuestPrepPlans,
  deleteGuestPrepPlan,
  listGuestPrepPlans,
  listMigratableGuestPrepPlans,
  markGuestPrepPlanUploaded,
} from '@/store/guestPersistence/prepPlansStore';
import type { MigrationResult } from '@/store/guestPersistence/types';
import { track } from '@/lib/analytics/track';

/*
 * Guest migration coverage (sign-in sync): local prep plans and saved templates. Product modules
 * (Jobs) register their own migrators in `store/guestPersistence/productMigrators`,
 * and `useGuestDataSync` runs them for the account that signed in.
 */

export interface MigrateGuestOptions {
  canPlans: boolean;
  /**
   * Account being migrated INTO. Guest plans left behind by a failed upload are
   * stamped with it, so the next account on this browser cannot claim work that
   * already belongs to someone else.
   */
  userId: string;
  runtime?: AppRuntime;
}

/** Remap (or clear) a guest active-plan pointer after uploads assign cloud ids. */
function remapActivePlanPointer(localToCloud: Map<string, string>): void {
  const stored = planActivePointer.read();
  if (!stored || !isLocalId(stored.planId)) return;
  const cloudId = localToCloud.get(stored.planId);
  if (cloudId) {
    planActivePointer.write({ ...stored, planId: cloudId });
    return;
  }
  // Stale guest pointer with no remaining local plan — drop it so cloud restore
  // never GETs /api/prep-plans/local-….
  if (!listGuestPrepPlans().some((p) => p.id === stored.planId)) {
    planActivePointer.clear();
  }
}

/** Identity of a template clone: one per (origin, source template) per account. */
function templateKey(sourceTemplateId: string): string {
  return `template:${sourceTemplateId}`;
}

/**
 * Template clones already on the account, keyed by {@link templateKey}, or null
 * when the list could not be read.
 *
 * Without this the free practice plan double-files: a guest starts it locally,
 * signs in on a device whose account already has one, and the upload adds a
 * second copy of the same 24 problems. Null (not an empty map) on failure so
 * callers can hold the upload back rather than dedupe against nothing.
 */
async function existingTemplatePlans(): Promise<Map<string, string> | null> {
  const result = await listPrepPlans();
  if (!result.ok) return null;
  const byTemplate = new Map<string, string>();
  for (const row of result.data ?? []) {
    // The server sends origin/sourceTemplateId on summaries; the platform row
    // type is narrower than the wire.
    const wire = row as PrepPlanSummary & { origin?: string; sourceTemplateId?: string };
    const source = wire.sourceTemplateId?.trim();
    if (source) byTemplate.set(templateKey(source), row.id);
  }
  return byTemplate;
}

/**
 * Folds a guest copy's completion into the account's existing clone.
 *
 * Only ticks items the cloud plan actually holds — a template reseeded since
 * the guest copy was made can have dropped one, and the API rejects completion
 * for items outside the plan. Returns false when the merge could not be
 * confirmed, so the caller keeps the local copy for a later retry.
 */
async function mergeCompletionInto(
  cloudPlanId: string,
  completedItemIds: string[],
): Promise<boolean> {
  if (completedItemIds.length === 0) return true;
  const existing = await getPrepPlan(cloudPlanId);
  if (!existing.ok || !existing.data) return false;
  const items = existing.data.items;
  const already = new Set(items.filter((it) => it.completed).map((it) => it.itemId));
  const onPlan = new Set(items.map((it) => it.itemId));
  const completedAdd = completedItemIds.filter(
    (itemId) => onPlan.has(itemId) && !already.has(itemId),
  );
  if (completedAdd.length === 0) return true;
  // A full completedItems list replaces the cloud set. A check that landed
  // after this GET and before the PUT was wiped. Send only the guest adds.
  const updated = await updatePrepPlan(cloudPlanId, { completedAdd });
  return updated.ok;
}

async function migratePrepPlans(userId: string): Promise<{ migrated: number; failed: number }> {
  // Only this account's own claims and genuinely unclaimed guest work. A plan
  // stranded by another account's failed migration stays put and invisible here.
  const local = listMigratableGuestPrepPlans(userId);
  if (local.length === 0) return { migrated: 0, failed: 0 };
  const expectedAudience = `user:${userId}`;
  const initialAudience = getPlatformFetchAudience();
  if (initialAudience.startsWith('user:') && initialAudience !== expectedAudience) {
    return { migrated: 0, failed: local.length };
  }
  const isStillOwner = (): boolean => getPlatformFetchAudience() === initialAudience;
  const migratedIds: string[] = [];
  const stampedIds: string[] = [];
  const abortMidMigration = (): { migrated: number; failed: number } => {
    for (const id of migratedIds) deleteGuestPrepPlan(id);
    const deleted = new Set(migratedIds);
    // Any plan stamped with this account's cloudPlanId must stay claimed by this
    // account so the next signer cannot merge into or mutate this account's cloud copy.
    for (const id of stampedIds) {
      if (!deleted.has(id)) claimGuestPrepPlan(id, userId);
    }
    return { migrated, failed: local.length - migrated };
  };

  const existingTemplates = await existingTemplatePlans();
  const localToCloud = new Map<string, string>();
  let migrated = 0;
  let failed = 0;
  if (!isStillOwner()) return abortMidMigration();
  for (const plan of local) {
    if (!isStillOwner()) return abortMidMigration();
    // Cloud accepts template clones and generated daily sessions. Legacy
    // blank/manual guest plans (no template, no generated stamp) stay local.
    const sourceTemplateId = plan.sourceTemplateId?.trim();
    const itemIds = plan.items.map((it) => it.itemId);
    let created: Awaited<ReturnType<typeof createPrepPlan>> | null = null;
    if (sourceTemplateId) {
      // An unreadable plan list cannot be deduped against. Uploading anyway
      // would risk the duplicate this whole path exists to prevent, so the
      // guest copy stays put and the next sign-in retries it.
      if (!existingTemplates) {
        failed++;
        continue;
      }
      const alreadyOnAccount = existingTemplates.get(templateKey(sourceTemplateId));
      if (alreadyOnAccount) {
        const mergedCompletion = await mergeCompletionInto(
          alreadyOnAccount,
          plan.items.filter((it) => it.completed).map((it) => it.itemId),
        );
        if (!isStillOwner()) return abortMidMigration();
        if (!mergedCompletion) {
          failed++;
          continue;
        }
        migrated++;
        migratedIds.push(plan.id);
        localToCloud.set(plan.id, alreadyOnAccount);
        continue;
      }
      created = await createPrepPlan(plan.title, itemIds, {
        origin: 'template',
        sourceTemplateId,
      });
      if (!isStillOwner()) return abortMidMigration();
      // Registered before the result is checked below so a second local copy of
      // the same template merges into this one instead of creating a third.
      if (created.ok && created.data) {
        existingTemplates.set(templateKey(sourceTemplateId), created.data.id);
      }
    } else if (plan.origin === 'generated') {
      // An earlier pass already created this session but could not confirm its
      // completion. Generated sessions have no template key to dedupe on, so
      // without the stamp every retry filed another cloud copy.
      if (plan.cloudPlanId) {
        const mergedCompletion = await mergeCompletionInto(
          plan.cloudPlanId,
          plan.items.filter((it) => it.completed).map((it) => it.itemId),
        );
        if (!isStillOwner()) return abortMidMigration();
        if (!mergedCompletion) {
          failed++;
          continue;
        }
        if (plan.archivedAt) {
          await setPrepPlanArchived(plan.cloudPlanId, true).catch(() => undefined);
          if (!isStillOwner()) return abortMidMigration();
        }
        migrated++;
        migratedIds.push(plan.id);
        localToCloud.set(plan.id, plan.cloudPlanId);
        continue;
      }
      created = await createPrepPlan(plan.title, itemIds, {
        origin: 'generated',
        ...(plan.generationParams ? { generationParams: plan.generationParams } : {}),
      });
      if (!isStillOwner()) return abortMidMigration();
      if (created.ok && created.data) {
        markGuestPrepPlanUploaded(plan.id, created.data.id);
        stampedIds.push(plan.id);
      }
    } else {
      failed++;
      continue;
    }
    if (!created.ok || !created.data) {
      failed++;
      continue;
    }
    const completedItems = plan.items.filter((it) => it.completed).map((it) => it.itemId);
    if (completedItems.length > 0) {
      const updated = await updatePrepPlan(created.data.id, { completedItems });
      if (!isStillOwner()) return abortMidMigration();
      // Keep the guest plan until the follow-up update lands — deleting after a
      // partial create would drop completed state with no recovery path.
      if (!updated.ok) {
        failed++;
        continue;
      }
    }
    // An archived guest plan stays archived on the account. Best effort: the
    // plan itself has landed, and a missed flag only puts it back in the queue.
    if (plan.archivedAt) {
      await setPrepPlanArchived(created.data.id, true).catch(() => undefined);
      if (!isStillOwner()) return abortMidMigration();
    }
    migrated++;
    migratedIds.push(plan.id);
    localToCloud.set(plan.id, created.data.id);
  }
  if (!isStillOwner()) return abortMidMigration();
  for (const id of migratedIds) deleteGuestPrepPlan(id);
  // Anything still on the device after this pass is either a retryable failure
  // or a legacy blank plan the cloud will not take. Either way it is now THIS
  // account's, not the next signer's.
  claimGuestPrepPlans(userId);
  remapActivePlanPointer(localToCloud);
  return { migrated, failed };
}

/** Accounts whose guest→account conversion the runtime already reported. */
const CONVERSION_REPORTED_TOKEN = createRuntimeToken<Set<string>>(
  'shell/migrateGuestData/conversionReported',
);

function conversionReportedOf(runtime: AppRuntime): Set<string> {
  return runtime.get(CONVERSION_REPORTED_TOKEN, (rt) => {
    const reported = new Set<string>();
    rt.onAccountReset(() => reported.clear());
    return reported;
  });
}

/** Test hook: clear reported conversions on the given runtime. */
export function resetGuestConversionReportForTests(
  runtime: AppRuntime = currentAppRuntime(),
): void {
  conversionReportedOf(runtime).clear();
}

export async function migrateGuestData(opts: MigrateGuestOptions): Promise<MigrationResult> {
  // Now, and not when a page with templates opens: by then someone else may be signed in.
  const expectedAudience = `user:${opts.userId}`;
  const activeAudience = getPlatformFetchAudience();
  const sessionAccountId = currentAccountSession().accountId;
  const audienceMatches =
    (!activeAudience.startsWith('user:') || activeAudience === expectedAudience) &&
    (!sessionAccountId || sessionAccountId === opts.userId);
  if (audienceMatches) {
    claimGuestTemplates();
  }
  const skippedPlans = !opts.canPlans && listMigratableGuestPrepPlans(opts.userId).length > 0;
  const plans = opts.canPlans ? await migratePrepPlans(opts.userId) : { migrated: 0, failed: 0 };

  // The guest→account conversion is the funnel step that decides whether free
  // trial work turns into a retained user, so it is measured separately from
  // sign_up — which also fires for someone who never used the app as a guest.
  // One conversion per account: a pass that leaves a plan behind returns
  // 'retry', and every entitlements/catalog change re-runs it — a legacy
  // blank plan the cloud never takes re-ran it all session, counting one
  // sign-in as many conversions.
  const reported = conversionReportedOf(opts.runtime ?? currentAppRuntime());
  if (!reported.has(opts.userId)) {
    reported.add(opts.userId);
    track('guest_to_account');
  }

  return { prepPlans: plans.migrated, failedPlans: plans.failed, skippedPlans };
}

export function buildMigrationMessage(result: MigrationResult): string | null {
  if (result.prepPlans > 0) {
    return `Saved ${result.prepPlans} Practice plan${result.prepPlans === 1 ? '' : 's'} to your account.`;
  }
  if (result.skippedPlans) {
    return 'Signed in. Practice will sync once your account finishes loading.';
  }
  return null;
}

/**
 * Account-switch cleanup for guest-local data.
 *
 * Deliberately a no-op while any plan remains: `migratePrepPlans` deletes a
 * guest plan only after its upload lands, so anything still here has never
 * reached any account and wiping it would destroy the only copy.
 *
 * Keeping the data is therefore correct, but it is NOT on its own sufficient —
 * leftovers used to be claimable by whoever signed in next. Cross-account
 * safety comes from `claimGuestPrepPlans`, which stamps every survivor of a
 * migration pass with the account that attempted it; this function only clears
 * the store once it is genuinely empty.
 */
export function clearAllGuestData(): void {
  if (listGuestPrepPlans().length > 0) return;
  clearGuestPrepPlans();
}
