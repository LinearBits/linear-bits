import { describe, expect, it } from 'vitest';
import { type Profile } from '@linearbits/shared/api/types';
import {
  ADMIN_PERMISSIONS,
  canAccessResource,
  resolveAdminRole,
  type AdminResource,
} from '@linearbits/shared/permissions';

const resources: AdminResource[] = [
  'content',
  'users',
  'billing',
  'config',
  'pages',
  'data',
  'feedback',
];

function profile(overrides: Partial<Profile>): Profile {
  return {
    id: '1',
    email: 'admin@linearbits.com',
    display_name: 'Operator',
    avatar_seed: 'operator',
    is_admin: false,
    is_anonymous: false,
    xp: 0,
    level: 1,
    created_at: '',
    updated_at: '',
    ...overrides,
  };
}

describe('admin permissions', () => {
  it('limits support navigation to accounts and feedback triage', () => {
    const role = resolveAdminRole(profile({ admin_role: 'support' }));
    expect(role).toBe('support');
    expect(resources.filter((resource) => canAccessResource(role, resource, 'list'))).toEqual([
      'users',
      'feedback',
    ]);
    expect(canAccessResource(role, 'users', 'show')).toBe(true);
    expect(canAccessResource(role, 'users', 'edit')).toBe(true);
    expect(canAccessResource(role, 'users', 'create')).toBe(false);
    expect(canAccessResource(role, 'users', 'delete')).toBe(false);
    expect(canAccessResource(role, 'feedback', 'edit')).toBe(true);
    expect(canAccessResource(role, 'feedback', 'delete')).toBe(false);
  });

  it('keeps billing access platform-admin only', () => {
    for (const action of ['list', 'show', 'create', 'edit', 'delete'] as const) {
      expect(canAccessResource('editor', 'billing', action), action).toBe(false);
      expect(canAccessResource('admin', 'billing', action), action).toBe(false);
      expect(canAccessResource('support', 'billing', action), action).toBe(false);
      expect(canAccessResource('owner', 'billing', action), action).toBe(true);
    }
    expect(canAccessResource('support', 'users', 'list')).toBe(true);
    expect(canAccessResource('support', 'config', 'list')).toBe(false);
  });

  it('limits editors to content and pages and lets them create both', () => {
    const role = resolveAdminRole(profile({ admin_role: 'editor' }));
    expect(resources.filter((resource) => canAccessResource(role, resource, 'list'))).toEqual([
      'content',
      'pages',
    ]);
    expect(canAccessResource(role, 'content', 'create')).toBe(true);
    expect(canAccessResource(role, 'content', 'edit')).toBe(true);
    expect(canAccessResource(role, 'content', 'delete')).toBe(false);
    expect(canAccessResource(role, 'pages', 'create')).toBe(true);
    expect(canAccessResource(role, 'pages', 'edit')).toBe(true);
    expect(canAccessResource(role, 'data', 'list')).toBe(false);
  });

  it('grants scoped admins nonfinancial resource actions', () => {
    for (const resource of resources) {
      for (const action of ['list', 'show', 'create', 'edit', 'delete'] as const) {
        if (resource === 'billing') {
          expect(canAccessResource('admin', resource, action), `${resource}:${action}`).toBe(false);
          continue;
        }
        if (resource === 'feedback' && action === 'create') {
          expect(canAccessResource('admin', resource, action), `${resource}:${action}`).toBe(false);
          continue;
        }
        expect(canAccessResource('admin', resource, action), `${resource}:${action}`).toBe(true);
      }
    }
  });

  it('resolves explicit roles, falls back for legacy admins, and rejects unknown roles', () => {
    expect(resolveAdminRole(profile({ admin_role: ' support ' }))).toBe('support');
    expect(resolveAdminRole(profile({ admin_role: '', is_admin: true }))).toBe('admin');
    expect(resolveAdminRole(profile({ admin_role: 'owner', is_admin: false }))).toBe('owner');
    expect(resolveAdminRole(null)).toBeNull();
    expect(canAccessResource(null, 'users')).toBe(false);
    expect(Object.keys(ADMIN_PERMISSIONS)).toEqual(['owner', 'admin', 'support', 'editor']);
  });
});
