import {
  adminModuleGrantsOf,
  canAccessModule,
  isPlatformOwner,
  profileCanPerformAdminAction,
  resolveAdminRole,
  type AdminAction,
  type AdminGrantLevel,
  type AdminModuleId,
} from '@linearbits/shared/permissions';
import { useAuth } from './adminAuth';

/**
 * Client RBAC helper — hide create/edit/delete controls the operator cannot
 * perform. It mirrors the Go predicate rather than replacing it: the server
 * refuses regardless, and this only keeps the console from offering a button
 * that always 403s.
 */
export function useAdminPermission(moduleId: AdminModuleId, action: AdminAction = 'list'): boolean {
  const { profile } = useAuth();
  return profileCanPerformAdminAction(profile, moduleId, action);
}

/**
 * The module-level question, which is the one the access grid actually answers.
 * Use this for view/manage gates that do not distinguish create, edit, and delete.
 */
export function useAdminModulePermission(
  moduleId: AdminModuleId,
  level: AdminGrantLevel = 'view',
): boolean {
  const { profile } = useAuth();
  return canAccessModule(resolveAdminRole(profile), adminModuleGrantsOf(profile), moduleId, level);
}

export function useAdminRole() {
  const { profile } = useAuth();
  return resolveAdminRole(profile);
}

/** True only for the platform owner — the tier that administers admin access. */
export function useIsPlatformOwner(): boolean {
  const { profile } = useAuth();
  return isPlatformOwner(profile);
}
