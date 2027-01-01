import { describe, expect, it } from 'vitest';
import { type Profile } from '@linearbits/shared/api/types';
import { ADMIN_MODULE_CATALOG, ADMIN_ROLE_PRESETS } from '@linearbits/shared/adminModuleCatalog';
import {
  ADMIN_MODULE_IDS,
  adminEmailAllowed,
  hasStaffEntitlements,
  isPlatformOwner,
  normalizeAdminEmailDomains,
  normalizeAdminModuleGrants,
  profileCanAccessModule,
  resolveAdminRole,
  type AdminModuleId,
} from '@linearbits/shared/permissions';
import { adminModules, canOpenAdminModule, visibleAdminModules } from '@admin/shell/adminRegistry';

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

describe('admin module grants', () => {
  it('gives the owner every module without a single grant', () => {
    const owner = profile({ admin_role: 'owner' });
    expect(isPlatformOwner(owner)).toBe(true);
    for (const id of ADMIN_MODULE_IDS) {
      expect(profileCanAccessModule(owner, id, 'manage')).toBe(true);
    }
    expect(visibleAdminModules(owner)).toHaveLength(adminModules.length);
  });

  it('gives a grant-less admin no granted module', () => {
    const staff = profile({ admin_role: 'admin' });
    expect(resolveAdminRole(staff)).toBe('admin');
    for (const id of ADMIN_MODULE_IDS) {
      expect(profileCanAccessModule(staff, id, 'view')).toBe(false);
    }
    expect(visibleAdminModules(staff).map((module) => module.id)).toEqual([]);
  });

  it('separates modules the old resource axis could not tell apart', () => {
    // Database, Site Config, Feature Flags and Templates all map to the
    // `config`/`data` resources, so before the grid they were one permission.
    const staff = profile({ admin_role: 'admin', admin_modules: { flags: 'manage' } });
    expect(profileCanAccessModule(staff, 'flags', 'manage')).toBe(true);
    expect(profileCanAccessModule(staff, 'database', 'view')).toBe(false);
    expect(profileCanAccessModule(staff, 'config', 'view')).toBe(false);
    expect(profileCanAccessModule(staff, 'templates', 'view')).toBe(false);
    expect(visibleAdminModules(staff).map((module) => module.id)).toEqual(['flags']);
  });

  it('opens Jobs operations only with Site Config manage, which every jobhub admin route needs', () => {
    const jobs = adminModules.find((module) => module.id === 'jobs')!;
    const grant = (level: 'view' | 'manage') =>
      profile({ admin_role: 'admin', admin_modules: { config: level } });
    expect(canOpenAdminModule(grant('view'), jobs)).toBe(false);
    expect(canOpenAdminModule(grant('manage'), jobs)).toBe(true);
    expect(canOpenAdminModule(profile({ admin_role: 'support' }), jobs)).toBe(false);
    expect(canOpenAdminModule(profile({ admin_role: 'owner' }), jobs)).toBe(true);
  });

  it('treats view as read-only and manage as read-write', () => {
    const staff = profile({
      admin_modules: { content: 'view', pages: 'manage' },
      admin_role: 'admin',
    });
    expect(profileCanAccessModule(staff, 'content', 'view')).toBe(true);
    expect(profileCanAccessModule(staff, 'content', 'manage')).toBe(false);
    expect(profileCanAccessModule(staff, 'pages', 'view')).toBe(true);
    expect(profileCanAccessModule(staff, 'pages', 'manage')).toBe(true);
  });

  it('never lets a grant open the module that hands out grants', () => {
    const accessModule = adminModules.find((module) => module.id === 'access')!;
    expect(accessModule.ownerOnly).toBe(true);
    const staff = profile({
      admin_role: 'admin',
      // Even a grid blob naming every module — including one that is not
      // grantable — must not open Admin Access.
      admin_modules: Object.fromEntries(ADMIN_MODULE_IDS.map((id) => [id, 'manage'])),
    });
    expect(canOpenAdminModule(staff, accessModule)).toBe(false);
    expect(canOpenAdminModule(profile({ admin_role: 'owner' }), accessModule)).toBe(true);
    // ...while every grantable module IS open to them, so this is about the
    // owner-only modules specifically and not about the grant blob being
    // rejected. Stated as the invariant rather than a count, so adding another
    // owner-only module does not silently need this number bumped.
    expect(
      visibleAdminModules(staff)
        .map((m) => m.id)
        .sort(),
    ).toEqual(
      adminModules
        .filter((m) => !m.ownerOnly)
        .map((m) => m.id)
        .sort(),
    );
    expect(adminModules.some((m) => m.ownerOnly)).toBe(true);
  });

  it('drops unknown module ids and unknown levels instead of trusting the wire', () => {
    expect(normalizeAdminModuleGrants({ database: 'manage', wat: 'manage' })).toEqual({
      database: 'manage',
    });
    expect(normalizeAdminModuleGrants({ users: 'admin' })).toEqual({});
    expect(normalizeAdminModuleGrants(null)).toEqual({});
    expect(normalizeAdminModuleGrants(['database'])).toEqual({});
    const staff = profile({ admin_role: 'admin', admin_modules: { users: 'everything' } });
    expect(profileCanAccessModule(staff, 'users', 'view')).toBe(false);
  });

  it('keeps the legacy roles on their fixed sets rather than an empty grid', () => {
    const support = profile({ admin_role: 'support' });
    expect(profileCanAccessModule(support, 'users', 'view')).toBe(true);
    expect(profileCanAccessModule(support, 'billing', 'view')).toBe(false);
    expect(profileCanAccessModule(support, 'billing', 'manage')).toBe(false);
    expect(profileCanAccessModule(support, 'database', 'view')).toBe(false);

    const editor = profile({ admin_role: 'editor' });
    expect(profileCanAccessModule(editor, 'content', 'manage')).toBe(true);
    expect(profileCanAccessModule(editor, 'users', 'view')).toBe(false);
  });

  it('lets support open Community for view and manage, and keeps editor out (Go parity)', () => {
    // Mirrors backend/internal/platform/identitykit/roles.go: the legacy support role
    // reaches Community through the feedback resource; editor has no row.
    const support = profile({ admin_role: 'support' });
    expect(profileCanAccessModule(support, 'community', 'view')).toBe(true);
    expect(profileCanAccessModule(support, 'community', 'manage')).toBe(true);
    const editor = profile({ admin_role: 'editor' });
    expect(profileCanAccessModule(editor, 'community', 'view')).toBe(false);
    expect(profileCanAccessModule(editor, 'community', 'manage')).toBe(false);
  });

  it('never treats a bare legacy is_admin flag as the unique platform owner', () => {
    const legacy = profile({ is_admin: true });
    expect(resolveAdminRole(legacy)).toBe('admin');
    expect(profileCanAccessModule(legacy, 'database', 'manage')).toBe(false);
  });

  it('reserves financial modules even when old grants still name them', () => {
    const staff = profile({
      admin_role: 'admin',
      admin_modules: { billing: 'manage', 'billing-catalog': 'manage' },
    });
    expect(profileCanAccessModule(staff, 'billing', 'view')).toBe(false);
    expect(profileCanAccessModule(staff, 'billing-catalog', 'manage')).toBe(false);
    expect(visibleAdminModules(staff).map((module) => module.id)).toEqual([]);
  });

  it('registers every console module in the shared catalog', () => {
    const catalogIds = new Set<string>(ADMIN_MODULE_IDS);
    for (const module of adminModules) {
      if (module.ownerOnly || module.viaModule) continue;
      expect(catalogIds.has(module.id), `${module.id} is not in ADMIN_MODULE_CATALOG`).toBe(true);
    }
    // And the reverse: a catalog entry with no module would render a grid row
    // that grants access to a page nobody can open.
    const registered = new Set(adminModules.map((module) => module.id));
    for (const id of ADMIN_MODULE_IDS) {
      expect(registered.has(id), `${id} has a grid row but no console module`).toBe(true);
    }
  });

  it('marks the modules that reach customers, money, or raw tables', () => {
    const restricted = ADMIN_MODULE_CATALOG.filter((module) => module.restricted).map(
      (module) => module.id as AdminModuleId,
    );
    expect(restricted).toEqual([
      'feedback',
      'users',
      'billing',
      'billing-catalog',
      'database',
      'community',
      'analytics',
      'erp-platform',
      'audit',
    ]);
  });

  it('grants staff entitlements to all platform staff roles and keeps view-only modules read-only', () => {
    for (const role of ['owner', 'admin', 'support', 'editor'] as const) {
      expect(hasStaffEntitlements(profile({ admin_role: role }))).toBe(true);
    }
    expect(hasStaffEntitlements(profile({ admin_role: '' }))).toBe(false);

    for (const viewOnlyId of ['audit', 'docs', 'ml'] as const) {
      const staff = profile({ admin_role: 'admin', admin_modules: { [viewOnlyId]: 'manage' } });
      expect(profileCanAccessModule(staff, viewOnlyId, 'view')).toBe(true);
      expect(profileCanAccessModule(staff, viewOnlyId, 'manage')).toBe(false);
    }

    for (const preset of ADMIN_ROLE_PRESETS) {
      for (const [id, level] of Object.entries(preset.grants)) {
        const desc = ADMIN_MODULE_CATALOG.find((m) => m.id === id);
        expect(desc?.ownerOnly).not.toBe(true);
        if (desc?.viewOnly) expect(level).toBe('view');
      }
    }
  });
});

describe('company domain gate', () => {
  it('normalizes what an operator types into the domain box', () => {
    expect(normalizeAdminEmailDomains(['@LinearBits.com ', 'linearbits.com', 'nope', ''])).toEqual([
      'linearbits.com',
    ]);
    expect(normalizeAdminEmailDomains('linearbits.com, partner.dev')).toEqual([
      'linearbits.com',
      'partner.dev',
    ]);
  });

  it('does not let a subdomain inherit the parent domain', () => {
    const domains = ['linearbits.com'];
    expect(adminEmailAllowed('owner@linearbits.com', domains)).toBe(true);
    expect(adminEmailAllowed('Owner@LinearBits.com', domains)).toBe(true);
    expect(adminEmailAllowed('attacker@mail.linearbits.com', domains)).toBe(false);
    expect(adminEmailAllowed('attacker@linearbits.com.evil.io', domains)).toBe(false);
  });

  it('fails closed on an empty or missing list', () => {
    expect(adminEmailAllowed('owner@linearbits.com', [])).toBe(false);
    expect(adminEmailAllowed(null, ['linearbits.com'])).toBe(false);
    expect(adminEmailAllowed('', ['linearbits.com'])).toBe(false);
  });
});
