import {
  adminEmailAllowedForProfile,
  isAdminTier,
  isPlatformOwner,
  profileCanAccessModule,
} from '@linearbits/shared/permissions';
import { useAuthOptional } from '@/platform/session/authContext';

export type OperatorAccess = Readonly<{
  /** May see staff-only state on learner pages (content: view). */
  canView: boolean;
  /** May change it (content: manage). */
  canManage: boolean;
  /** The platform owner, the only tier that edits Free/Pro access. */
  isOwner: boolean;
}>;

const NONE: OperatorAccess = { canView: false, canManage: false, isOwner: false };

/**
 * Who sees the in-page staff controls: the platform owner and admins with the
 * Content Studio grant, never a legacy editor or support role. Mirrors the
 * server gates (admin tier plus contentViewer / CanEditContent); the server
 * still decides every request. An impersonated session never shows them, so
 * staff never act as the learner they view.
 */
export function useOperatorAccess(): OperatorAccess {
  const auth = useAuthOptional();
  const profile = auth?.profile ?? null;
  if (!profile || auth?.loading || auth?.impersonating) return NONE;
  if (!adminEmailAllowedForProfile(profile) || !isAdminTier(profile)) return NONE;
  const canView = profileCanAccessModule(profile, 'content');
  if (!canView) return NONE;
  return {
    canView,
    canManage: profileCanAccessModule(profile, 'content', 'manage'),
    isOwner: isPlatformOwner(profile),
  };
}
