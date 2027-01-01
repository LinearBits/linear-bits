import { describe, expect, it } from 'vitest';
import { type Profile } from '@linearbits/shared/api/types';
import { ADMIN_MODULE_CATALOG } from '@linearbits/shared/adminModuleCatalog';
import { type AdminModuleId } from '@linearbits/shared/permissions';
import {
  ADMIN_MODULE_GROUPS,
  adminModules,
  getAdminModule,
  getAdminRouteModule,
  visibleAdminModules,
} from './adminRegistry';

describe('adminRegistry', () => {
  it('organizes every module once across the six navigation groups', () => {
    expect(ADMIN_MODULE_GROUPS.map((group) => group.label)).toEqual([
      'Content',
      'Operations',
      'Customers',
      'Insights',
      'Settings',
      'Platform',
    ]);

    const groupedIds = ADMIN_MODULE_GROUPS.flatMap((group) => group.moduleIds);
    expect(groupedIds).toHaveLength(new Set(groupedIds).size);
    expect(new Set(groupedIds)).toEqual(new Set(adminModules.map((module) => module.id)));

    for (const group of ADMIN_MODULE_GROUPS) {
      for (const moduleId of group.moduleIds) {
        expect(adminModules.find((module) => module.id === moduleId)?.group).toBe(group.label);
      }
    }
  });

  it('registers every group in intentional order', () => {
    expect(ADMIN_MODULE_GROUPS).toEqual([
      { label: 'Content', moduleIds: ['content', 'pages'] },
      { label: 'Operations', moduleIds: ['interview', 'jobs', 'feedback', 'community'] },
      {
        label: 'Customers',
        moduleIds: [
          'users',
          'people',
          'billing',
          'billing-catalog',
          'companies',
          'comps',
          'growth',
        ],
      },
      { label: 'Insights', moduleIds: ['analytics', 'ml'] },
      { label: 'Settings', moduleIds: ['config', 'flags', 'templates', 'access'] },
      {
        label: 'Platform',
        moduleIds: [
          'system',
          'extensions',
          'database',
          'audit',
          'errors',
          'docs',
          'erp-platform',
          'ext-study-journal-admin',
        ],
      },
    ]);
  });

  it('keeps the content studio at its canonical route', () => {
    const content = adminModules.find((module) => module.id === 'content');
    expect(content).toMatchObject({
      title: 'Content Studio',
      group: 'Content',
      resource: 'content',
      path: 'content',
    });
    expect(getAdminModule('/content')).toBe(content);
    expect(getAdminModule('/content/')).toBe(content);
  });

  it('guards the memory-room grid pages as Content Studio pages', () => {
    const content = adminModules.find((module) => module.id === 'content');
    expect(getAdminRouteModule('/memory-rooms/grid')).toBe(content);
    expect(getAdminRouteModule('/memory-rooms/grid/arrays')).toBe(content);
    expect(getAdminRouteModule('/memory-rooms/gridlock')).toBeUndefined();
    expect(getAdminRouteModule('/users')).toBe(getAdminModule('/users'));
    expect(getAdminRouteModule('/overview')).toBeUndefined();
  });

  it('uses the exact workbench headings for customer and system module labels', () => {
    expect(
      Object.fromEntries(adminModules.map((module) => [module.id, module.title])),
    ).toMatchObject({
      users: 'Accounts',
      billing: 'Revenue',
      config: 'Site Config',
    });
  });

  it('carries no module for a product this app does not own', () => {
    const ids = adminModules.map((module) => module.id);
    expect(ids).not.toContain('news');
    expect(ids).not.toContain('jobs-sources');
    expect(adminModules.every((module) => module.resource !== 'news')).toBe(true);
  });

  it('opens Jobs operations on Site Config manage, the grant every jobhub admin route checks', () => {
    const jobs = adminModules.find((module) => module.id === 'jobs');
    expect(jobs).toMatchObject({
      title: 'Jobs',
      group: 'Operations',
      resource: 'jobs',
      viaModule: 'config',
      viaLevel: 'manage',
      path: 'jobs',
    });
    expect(jobs?.ownerOnly).toBeFalsy();
    expect(getAdminRouteModule('/jobs')).toBe(jobs);
    // Rides Site Config's grid row instead of carrying one of its own.
    expect(ADMIN_MODULE_CATALOG.some((module) => (module.id as string) === 'jobs')).toBe(false);
    const viewer = {
      admin_role: 'admin',
      email: 'ops@linearbits.com',
      admin_modules: { config: 'view' },
    } as unknown as Profile;
    const manager = { ...viewer, admin_modules: { config: 'manage' } } as unknown as Profile;
    expect(visibleAdminModules(viewer).some((module) => module.id === 'jobs')).toBe(false);
    expect(visibleAdminModules(manager).some((module) => module.id === 'jobs')).toBe(true);
  });

  it('opens People on the Accounts grant, the one /api/admin/people checks', () => {
    const people = adminModules.find((module) => module.id === 'people');
    expect(people).toMatchObject({
      title: 'People',
      group: 'Customers',
      resource: 'users',
      viaModule: 'users',
      path: 'people',
    });
    expect(people?.ownerOnly).toBeFalsy();
    expect(people?.viaLevel).toBeUndefined();
    expect(getAdminRouteModule('/people')).toBe(people);
    expect(ADMIN_MODULE_CATALOG.some((module) => (module.id as string) === 'people')).toBe(false);
    const staff = {
      admin_role: 'admin',
      email: 'ops@linearbits.com',
      admin_modules: { users: 'view' },
    } as unknown as Profile;
    const other = { ...staff, admin_modules: { content: 'manage' } } as unknown as Profile;
    expect(visibleAdminModules(staff).some((module) => module.id === 'people')).toBe(true);
    expect(visibleAdminModules(other).some((module) => module.id === 'people')).toBe(false);
  });

  it('lists modules in the order the sidebar groups them', () => {
    expect(adminModules.map((module) => module.id)).toEqual(
      ADMIN_MODULE_GROUPS.flatMap((group) => group.moduleIds),
    );
  });

  it('provides card copy and capabilities for every module', () => {
    for (const module of adminModules) {
      expect(module.eyebrow.trim()).not.toBe('');
      expect(module.capabilities.length).toBeGreaterThan(0);
      expect(module.capabilities.every((capability) => capability.trim().length > 0)).toBe(true);
    }
  });

  it('registers Growth as an owner-only customer module', () => {
    const growth = adminModules.find((module) => module.id === 'growth');
    expect(growth).toMatchObject({
      title: 'Growth',
      group: 'Customers',
      resource: 'billing',
      ownerOnly: true,
      path: 'growth',
    });
    expect(getAdminModule('/growth')).toBe(growth);
  });

  it('registers ML Lab as a delegable view-only insights module', () => {
    const ml = adminModules.find((module) => module.id === 'ml');
    expect(ml).toMatchObject({
      title: 'ML Lab',
      group: 'Insights',
      path: 'ml',
    });
    expect(ml?.ownerOnly).toBeUndefined();
    expect(getAdminModule('/ml')).toBe(ml);
    expect(getAdminRouteModule('/ml')).toBe(ml);
    expect(ADMIN_MODULE_CATALOG.find((module) => module.id === 'ml')).toMatchObject({
      viewOnly: true,
    });
    const ungrantedAdmin = {
      admin_role: 'admin',
      email: 'ops@linearbits.com',
      admin_modules: { analytics: 'manage', feedback: 'manage' },
    } as unknown as Profile;
    expect(visibleAdminModules(ungrantedAdmin).some((module) => module.id === 'ml')).toBe(false);
    const grantedAdmin = {
      admin_role: 'admin',
      email: 'ops@linearbits.com',
      admin_modules: { ml: 'view' },
    } as unknown as Profile;
    expect(visibleAdminModules(grantedAdmin).some((module) => module.id === 'ml')).toBe(true);
  });

  it('keeps Extensions owner-only and makes Docs/Audit view-only delegable', () => {
    const docs = adminModules.find((module) => module.id === 'docs');
    expect(docs).toMatchObject({ title: 'Docs', group: 'Platform', path: 'docs' });
    expect(docs?.ownerOnly).toBeUndefined();
    expect(getAdminRouteModule('/docs')).toBe(docs);
    expect(ADMIN_MODULE_CATALOG.find((module) => module.id === 'docs')).toMatchObject({
      viewOnly: true,
    });

    const audit = adminModules.find((module) => module.id === 'audit');
    expect(audit).toMatchObject({ title: 'Audit log', group: 'Platform', path: 'audit' });
    expect(audit?.ownerOnly).toBeUndefined();
    expect(ADMIN_MODULE_CATALOG.find((module) => module.id === 'audit')).toMatchObject({
      viewOnly: true,
    });

    const extensions = adminModules.find((module) => module.id === 'extensions');
    expect(extensions).toMatchObject({
      title: 'Modules',
      group: 'Platform',
      ownerOnly: true,
      path: 'extensions',
    });
    expect(getAdminRouteModule('/extensions')).toBe(extensions);
    expect(ADMIN_MODULE_CATALOG.some((module) => (module.id as string) === 'extensions')).toBe(
      false,
    );

    const journalOps = adminModules.find((module) => module.id === 'ext-study-journal-admin');
    expect(journalOps).toMatchObject({
      title: 'Study Journal Ops',
      group: 'Platform',
      ownerOnly: true,
      path: 'ext-study-journal-ops',
    });
    expect(getAdminRouteModule('/ext-study-journal-ops')).toBe(journalOps);

    const scopedAdmin = {
      admin_role: 'admin',
      email: 'ops@linearbits.com',
      admin_modules: { pages: 'manage' },
    } as unknown as Profile;
    expect(visibleAdminModules(scopedAdmin).some((module) => module.id === 'docs')).toBe(false);
    expect(visibleAdminModules(scopedAdmin).some((module) => module.id === 'extensions')).toBe(
      false,
    );
    expect(
      visibleAdminModules(scopedAdmin).some((module) => module.id === 'ext-study-journal-admin'),
    ).toBe(false);
  });

  it('keeps YouTube Studio out of the console and access grid', () => {
    expect(getAdminModule('/youtube')).toBeUndefined();
    expect(ADMIN_MODULE_CATALOG.some((module) => (module.id as string) === 'youtube')).toBe(false);
  });

  it('looks up modules by path, which can differ from the catalog id', () => {
    const database = adminModules.find((module) => module.id === 'database');
    expect(database?.path).toBe('data');
    expect(getAdminModule('/data')).toBe(database);
    expect(getAdminModule('/database')).toBeUndefined();
  });

  it('keeps grantable module resources aligned with the shared catalog', () => {
    const byId = new Map(ADMIN_MODULE_CATALOG.map((module) => [module.id, module]));
    for (const module of adminModules) {
      if (module.ownerOnly || module.viaModule) continue;
      const id = module.id as AdminModuleId;
      expect(byId.get(id)?.resource, id).toBe(module.resource);
    }
  });

  it('allows launcher titles to differ from access-grid labels', () => {
    const labels = Object.fromEntries(
      ADMIN_MODULE_CATALOG.map((module) => [module.id, module.label]),
    );
    expect(adminModules.find((module) => module.id === 'users')?.title).toBe('Accounts');
    expect(labels.users).toBe('Users');
    expect(adminModules.find((module) => module.id === 'billing')?.title).toBe('Revenue');
    // AccessWorkbench hardcodes its heading so the lazy chunk never imports
    // this registry (a runtime cycle); keep the two spellings identical.
    expect(adminModules.find((module) => module.id === 'access')?.title).toBe('Admin Access');
    expect(labels.billing).toBe('Subscriptions & Revenue');
  });

  it('opens every module to the owner the API names, whatever the configured address', () => {
    // Production's PLATFORM_ADMIN_EMAIL is not admin@linearbits.com; the API
    // only ever sends `owner` for the configured account.
    const owner = { admin_role: 'owner', email: 'maintainer@linearbits.com' } as Profile;
    expect(visibleAdminModules(owner)).toEqual(adminModules);
    const offDomain = { admin_role: 'owner', email: 'owner@example.com' } as Profile;
    expect(visibleAdminModules(offDomain)).toEqual([]);
  });
});
