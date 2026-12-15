import { resolveAdminRole } from '@linearbits/shared/permissions';
import { useAuth as useAppAuth, type AuthApi } from '@/platform/session/authContext';

export type { PhoneAuthChannel } from '@/platform/session/authContext';

/**
 * The console's view of the session. It is the learner app's session — the
 * console is a route inside that app, so a second provider would mean a second
 * `/api/auth/me`, a second cookie read, and two truths about who is signed in.
 *
 * Only `isAdmin` is added on top: the workbenches ask "may this operator act?",
 * not "what does the profile say", and the answer has to come from the same
 * role resolution the Go handlers enforce.
 */
export interface AdminAuthApi extends AuthApi {
  isAdmin: boolean;
}

export function useAuth(): AdminAuthApi {
  const auth = useAppAuth();
  return { ...auth, isAdmin: resolveAdminRole(auth.profile) !== null };
}
