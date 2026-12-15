import { profileCanAccessModule } from '@linearbits/shared/permissions';
import type { Profile } from '@/platform';

/**
 * Whether this person gets the operator "Report a task" form instead of the
 * reporter one.
 *
 * The predicate is the same question the Go handler asks — `CanManageFeedback`,
 * i.e. `CanViewModule('feedback')` — so the form on screen and the fields the
 * server will honour cannot disagree: an editor, who holds an admin role but no
 * feedback access, correctly gets the reporter form.
 *
 * It grants nothing. Every privileged field the operator form sends is
 * re-checked server-side and dropped if the session cannot manage feedback;
 * this only keeps us from showing someone a form whose answers we would throw
 * away. It lives in one place so the launcher and the menu entry that opens it
 * cannot label themselves differently.
 */
export function isFeedbackOperator(profile: Profile | null | undefined): boolean {
  if (!profile?.email?.trim()) return false;
  // A guest profile can hold no admin role today, but an anonymous session on a
  // shared device is the last place to surface an internal triage form.
  if (profile.is_anonymous) return false;
  return profileCanAccessModule(profile, 'feedback');
}
