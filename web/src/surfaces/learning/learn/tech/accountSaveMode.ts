import { useCallback, useRef } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useAuthOptional } from '@/platform/session/authContext';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import { useLearningStorageMode } from '@/store/user-prefs/learningStoragePrefs';
import { PERSONALIZATION, usePremiumFeature } from '../premium/premiumFeatures';

/**
 * Where this viewer's Tech Hub and company loop work is saved. `checking` and
 * `unconfirmed` mean a signed-in plan is still loading or could not be read:
 * work stays on the device until the answer is in.
 */
type AccountSaveMode = 'device' | 'account' | 'checking' | 'unconfirmed';

/**
 * What to tell the learner about their saves. `error`: the account copy did not
 * load. `unsent`: some changes are only on this device. `overflow`: device
 * notes do not fit in the account's.
 */
export type AccountSaveStatus =
  'device' | 'loading' | 'saved' | 'error' | 'unconfirmed' | 'unsent' | 'overflow';

export interface AccountSave {
  mode: AccountSaveMode;
  accountId: string | null;
  signedIn: boolean;
  /** Key suffix of this viewer's device copy. */
  viewerKey: string;
  viewerScope: string;
  /** The learner chose to keep learning on this device only. */
  deviceOnly: boolean;
  /** The plan is not known, so neither locks nor upsells may show. */
  planUnresolved: boolean;
  planPending: boolean;
  /** The request layer already acts for this account, so reads and writes are its own. */
  sessionReady: boolean;
  /** False while identity settles or staff view the account read-only. */
  canAdopt: boolean;
  recheckPlan: () => Promise<unknown>;
}

export function useAccountSave(): AccountSave {
  const auth = useAuthOptional();
  const access = usePersonalizationAccess();
  const gate = usePremiumFeature(PERSONALIZATION);
  const billing = useOptionalEntitlements();
  const accountId = auth && !auth.isAnonymous ? (auth.profile?.id ?? auth.userId ?? null) : null;
  const identity = useAccountIdentity();
  const deviceOnly = useLearningStorageMode(accountId) === 'device' && accountId !== null;

  // The last confirmed answer stands while a later billing read is in doubt.
  const confirmed = useRef<string | null>(null);
  if (access.savesToAccount) confirmed.current = accountId;
  else if (!access.planUnresolved || deviceOnly) confirmed.current = null;

  let mode: AccountSaveMode = 'device';
  if (accountId && !deviceOnly) {
    if (access.savesToAccount || confirmed.current === accountId) mode = 'account';
    else if (access.planUnresolved) {
      if (access.pending) mode = 'checking';
      else mode = gate.allowed ? 'account' : 'unconfirmed';
    }
  }

  const refresh = billing?.refresh;
  const recheckPlan = useCallback(async () => refresh?.(), [refresh]);
  const viewerKey = accountId ? `account:${accountId}` : 'guest';
  return {
    mode,
    accountId,
    signedIn: accountId !== null,
    viewerKey,
    viewerScope: `${viewerKey}:${auth?.identityEpoch ?? 0}`,
    deviceOnly,
    planUnresolved: access.planUnresolved,
    planPending: access.pending,
    sessionReady: accountId !== null && identity === `user:${accountId}`,
    canAdopt: !access.accountBlocked,
    recheckPlan,
  };
}

export function isNewer(candidate: string | undefined, than: string | undefined): boolean {
  const left = Date.parse(candidate ?? '');
  const right = Date.parse(than ?? '');
  return Number.isFinite(left) && (!Number.isFinite(right) || left > right);
}

/**
 * One text holding both notes, or null when it would pass `maxChars`. Text
 * already present is not repeated.
 */
export function mergeNotes(base: string, device: string, maxChars: number): string | null {
  const fits = (text: string) => ([...text].length <= maxChars ? text : null);
  if (!device.trim() || base.includes(device.trim())) return base;
  if (!base.trim() || device.includes(base.trim())) return fits(device);
  const known = new Set(base.split('\n').map((line) => line.trim()));
  const added = device.split('\n').filter((line) => !known.has(line.trim()));
  return added.length ? fits(`${base.trimEnd()}\n\n${added.join('\n')}`) : base;
}

/**
 * Sends the saves of one record in the order they were made, so a slow early
 * response can never undo a later edit.
 */
export interface SaveQueue {
  /** Marks a new edit of `key`; the result says whether it is still the newest. */
  supersede: (key: string) => () => boolean;
  /** Whether no edit of `key` was made since this call. */
  watch: (key: string) => () => boolean;
  /** Resolves false when the task threw. */
  run: (key: string, task: () => Promise<void>) => Promise<boolean>;
}

export function createSaveQueue(): SaveQueue {
  const edits = new Map<string, number>();
  const tails = new Map<string, Promise<boolean>>();
  const watch = (key: string) => {
    const seen = edits.get(key) ?? 0;
    return () => (edits.get(key) ?? 0) === seen;
  };
  return {
    watch,
    supersede: (key) => {
      edits.set(key, (edits.get(key) ?? 0) + 1);
      return watch(key);
    },
    run: (key, task) => {
      const next = (tails.get(key) ?? Promise.resolve(true)).then(task).then(
        () => true,
        () => false,
      );
      tails.set(key, next);
      return next;
    },
  };
}
