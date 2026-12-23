import { useEffect, useMemo, useRef } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { hasFeature } from '@/platform/api/billingApi';
import { useAuth } from '@/platform/session/authContext';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useLearningStorageMode } from '@/store/user-prefs/learningStoragePrefs';
import { claimGuestPrepPlans, listMigratableGuestPrepPlans } from '@/store/guestPersistence';
import {
  claimLegacyPlanActivePointer,
  createAccountPlanActivePointer,
  planActivePointer,
} from '@/store/study/planActivePointer';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  cloudPlanRepository,
  createDevicePlanRepository,
  guestPlanRepository,
  type PlansRepository,
} from '../data/planRepository';

const DEVICE_PLAN_REPOS_TOKEN = createRuntimeToken<Map<string, PlansRepository>>(
  'learning/device-plan-repositories',
);
import { createUnconfirmedPlanRepository } from './planContextHelpers';

export function usePlanRepository() {
  const runtime = useAppRuntime();
  const { userId, isAnonymous, profile } = useAuth();
  const { can, catalog: billingCatalog } = useEntitlements();
  const billing = useOptionalEntitlements();
  // Three homes for a plan. Pro saving to the account: the account. A signed-in
  // account that keeps learning on this device (Free, or Pro by choice): this
  // browser, claimed by the account, so `migrateGuestData` carries it up when
  // it saves to the account. Signed out: this browser as a guest's, so
  // completion survives a reload and the next sign-in can carry it up.
  const signedIn = !!userId && !isAnonymous;
  const keepOnDevice = useLearningStorageMode(signedIn ? userId : null) === 'device';
  // A failed billing read answers `can()` as Free. The signed-in profile may
  // still name the plan; failing that, the home confirmed earlier this session
  // stands, and with neither the plans stay unlisted until billing answers.
  const planUnread = signedIn && billing?.meError === true;
  const entitled =
    can('personalization') ||
    (planUnread &&
      hasFeature(
        profile?.plan_id,
        profile?.subscription_status,
        'personalization',
        false,
        billingCatalog,
        profile?.current_period_end,
      ));
  const confirmedHome = useRef<{ userId: string; entitled: boolean } | null>(null);
  if (signedIn && userId && !planUnread && (!billing || billing.me || billing.meHidden)) {
    confirmedHome.current = { userId, entitled };
  }
  const lastHome = confirmedHome.current?.userId === userId ? confirmedHome.current : null;
  const planUnconfirmed = planUnread && !entitled && !keepOnDevice && lastHome === null;
  const savesPlans = (entitled || (planUnread && lastHome?.entitled === true)) && !keepOnDevice;
  const recheckPlanRef = useRef(billing?.refresh);
  recheckPlanRef.current = billing?.refresh;
  const unconfirmedRepo = useMemo(
    () =>
      planUnconfirmed
        ? createUnconfirmedPlanRepository(async () => recheckPlanRef.current?.())
        : null,
    [planUnconfirmed],
  );
  useEffect(() => {
    if (!signedIn || !userId || savesPlans) return;
    claimGuestPrepPlans(userId);
    const guestRun = planActivePointer.read();
    if (guestRun && listMigratableGuestPrepPlans(userId).some((p) => p.id === guestRun.planId)) {
      claimLegacyPlanActivePointer(userId, guestRun.planId);
    }
  }, [signedIn, userId, savesPlans]);
  const deviceRepo = useMemo(() => {
    if (!signedIn || !userId || savesPlans) return null;
    const repos = runtime.get(DEVICE_PLAN_REPOS_TOKEN, () => new Map<string, PlansRepository>());
    let existing = repos.get(userId);
    if (!existing) {
      existing = createDevicePlanRepository(userId);
      repos.set(userId, existing);
    }
    return existing;
  }, [runtime, signedIn, userId, savesPlans]);
  const repo = !signedIn
    ? guestPlanRepository
    : savesPlans
      ? cloudPlanRepository
      : (unconfirmedRepo ?? deviceRepo ?? guestPlanRepository);
  const accountPointer = useMemo(
    () => (userId ? createAccountPlanActivePointer(userId) : null),
    [userId],
  );
  const activePointer =
    repo === guestPlanRepository || !accountPointer ? planActivePointer : accountPointer;

  return { repo, activePointer };
}
