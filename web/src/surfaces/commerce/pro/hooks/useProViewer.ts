import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { useEntitlements } from '@/hooks/useEntitlements';
import { useAuthOptional } from '@/platform/session/authContext';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { useSessionIntegrity } from '@/surfaces/commerce/billing/checkout/sessionIntegrity';

export type ProViewer =
  /** The session or the plan has not answered yet. */
  | 'checking'
  | 'guest'
  | 'session-expired'
  /** Signed in without Pro, whatever single features the account was granted. */
  | 'free'
  | 'member'
  | 'staff'
  /** Billing could not be read, so a plan the viewer may hold is unknown. */
  | 'unconfirmed'
  /** An admin is viewing this account, and its plan is withheld from them. */
  | 'withheld';

/** Who is looking, as far as Pro is concerned. Every Pro page asks this one hook. */
export function useProViewer(): ProViewer {
  const auth = useAuthOptional();
  const staff = useStaffAccess();
  const billing = useOptionalEntitlements();
  const { effectivePlanId } = useEntitlements();
  const { accountChanged, freshness, revalidating, sessionExpired, trusted } =
    useSessionIntegrity();

  if (staff) return 'staff';
  if (auth?.loading) return 'checking';
  if (sessionExpired) return 'session-expired';
  if (!auth?.profile || auth.isAnonymous) return 'guest';
  if (billing?.meHidden) return 'withheld';
  if (trusted && effectivePlanId === 'pro') return 'member';
  if (billing?.meError || accountChanged || freshness === 'expired') return 'unconfirmed';
  // A payload that just arrived is stamped as fresh one render later.
  const unread = billing !== null && (planPayloadUnread(billing) || freshness === 'unknown');
  return unread || revalidating ? 'checking' : 'free';
}
