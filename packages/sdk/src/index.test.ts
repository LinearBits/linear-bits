import { describe, expect, it } from 'vitest';
import { BookOpenIcon } from 'lucide-react';
import {
  areBackendCodesEnabled,
  canAccessPermission,
  createRestEntityApi,
  createStateEntityApi,
  defineEntitySurface,
  defineModule,
  ERP_SUITES,
  hueForCategory,
  initialsOf,
  isPersonalReady,
  LINEARBITS_SDK_VERSION,
  moduleBackendCodes,
  moduleHomePath,
  moduleNeedsWorkspace,
  moduleScope,
  normalizeErpSuiteId,
  parseErpSuitesProfile,
  PLATFORM_CATEGORIES,
  RBAC_ACTION_ALIASES,
  RBAC_RESOURCE_ALIASES,
  registerRbacAliases,
  isValidApiScope,
  moduleApiPrefixes,
  validateModule,
} from './index';
import { assertValidModule, createTestPlatformHost } from './testing';

describe('@linearbits/sdk unified module contract', () => {
  it('exposes SDK v3 with all canonical platform categories and suites', () => {
    expect(LINEARBITS_SDK_VERSION).toBe(3);
    expect(PLATFORM_CATEGORIES).toContain('Learning');
    expect(PLATFORM_CATEGORIES).toContain('Career');
    expect(PLATFORM_CATEGORIES).toContain('Finance');
    expect(ERP_SUITES).toContain('kernel');
    expect(normalizeErpSuiteId('crmops')).toBe('crm-ops');
    expect(parseErpSuitesProfile('commerce,supply')).toEqual(
      new Set(['kernel', 'commerce', 'supply']),
    );
  });

  it("accepts what a module adds to another module's records, and names what is wrong", () => {
    const module = {
      id: 'loyalty',
      title: 'Loyalty',
      description: 'Points programs.',
      icon: BookOpenIcon,
      category: 'Customers',
    } as const;
    const load = async () => ({ default: () => null });
    const good = validateModule({
      ...module,
      recordExtensions: [
        { id: 'points', slot: 'panel', entity: 'Customer', title: 'Loyalty', load },
        { id: 'adjust', slot: 'action', entity: 'Customer', title: 'Adjust points', load },
      ],
    });
    expect(good).toEqual({ ok: true, errors: [] });

    const bad = validateModule({
      ...module,
      entities: [
        {
          id: 'accounts',
          entity: 'LoyaltyAccount',
          title: 'Accounts',
          noun: 'Account',
          resource: 'loyalty_accounts',
          fields: [{ key: 'name', label: 'Name', type: 'text' }],
        },
      ],
      recordExtensions: [
        { id: 'points', slot: 'panel', entity: 'Customer', title: ' ', load },
        { id: 'points', slot: 'sidebar' as 'panel', entity: '', title: 'Points', load },
        { id: 'own', slot: 'tab', entity: 'LoyaltyAccount', title: 'Own', load },
      ],
    });
    expect(bad.errors).toEqual([
      'Module "loyalty" record extension "points" needs a title',
      'Module "loyalty" record extension "points" is declared twice',
      'Module "loyalty" record extension "points" names an unknown slot "sidebar"',
      'Module "loyalty" record extension "points" must name an entity',
      'Module "loyalty" record extension "own" extends the module\'s own "LoyaltyAccount"; build it into the page',
    ]);
  });

  it('validates unified modules with pages, entities, or contributions', () => {
    const mod = defineModule({
      id: 'study-notes',
      title: 'Study Notes',
      description: 'Personal notes integrated into the unified shell.',
      icon: BookOpenIcon,
      category: 'Learning',
      scope: 'personal',
      pages: [
        {
          path: '',
          title: 'Notes',
          load: async () => ({ default: () => null }),
        },
      ],
    });
    assertValidModule(mod);
    expect(moduleScope(mod)).toBe('personal');
    expect(isPersonalReady(mod)).toBe(true);
    expect(moduleBackendCodes(mod)).toEqual([]);
    expect(moduleNeedsWorkspace(mod)).toBe(false);
    expect(hueForCategory(mod.category)).toBe('cyan');
    expect(initialsOf('Nile Coffee Co')).toBe('NC');
    expect(initialsOf('🍕 Pizza Co')).toBe('🍕P');
    expect(initialsOf('𝓐lice')).toBe('𝓐L');
  });

  it('defaults workspace ERP modules with entities to workspace scope and [id] backend code', () => {
    const mod = defineModule({
      id: 'tips',
      suite: 'people',
      title: 'Tips',
      description: 'Cashier tips',
      icon: BookOpenIcon,
      category: 'Sales',
      entities: [
        defineEntitySurface({
          id: 'entries',
          entity: 'TipEntry',
          title: 'Tip entries',
          noun: 'Tip entry',
          resource: 'tip_entries',
          fields: [{ key: 'amount', label: 'Amount', type: 'money' }],
        }),
      ],
    });
    expect(moduleScope(mod)).toBe('workspace');
    expect(isPersonalReady(mod)).toBe(false);
    expect(moduleBackendCodes(mod)).toEqual(['tips']);
    expect(moduleNeedsWorkspace(mod)).toBe(true);
    expect(areBackendCodesEnabled(['tips'], new Set(['tips']))).toBe(true);
    expect(areBackendCodesEnabled(['tips'], new Set(['sales']))).toBe(false);
  });

  it('rejects invalid module manifests with descriptive errors', () => {
    const bad = validateModule({
      id: 'Bad_ID',
      title: '',
      description: 'broken',
      icon: BookOpenIcon,
      category: 'Learning',
      pages: [{ path: '', title: 'Missing target' }],
    });
    expect(bad.ok).toBe(false);
    expect(bad.errors.length).toBeGreaterThanOrEqual(3);
  });

  it('evaluates RBAC permissions using registered resource and action aliases', () => {
    registerRbacAliases({
      resources: { tip_entries: 'tipentries', invoices: 'invoice' },
    });
    expect(RBAC_RESOURCE_ALIASES['tip_entries']).toBe('tipentries');
    expect(RBAC_ACTION_ALIASES['update']).toBe('edit');
    const perms = { tipentries: { view: true, edit: true }, invoice: { view: true, edit: false } };
    expect(canAccessPermission(perms, 'tip_entries:view')).toBe(true);
    expect(canAccessPermission(perms, 'tip_entries:update')).toBe(true);
    expect(canAccessPermission(perms, 'invoices:update')).toBe(false);
    expect(canAccessPermission(perms, 'invoices:read')).toBe(true);
  });

  it('provides an in-memory PlatformHost covering entities, functions, events, and state', async () => {
    const harness = createTestPlatformHost({
      moduleId: 'notes',
      permissions: ['tip_entries:view', 'tip_entries:update'],
      activeModules: ['tips'],
      entities: {
        TipEntry: [{ id: 't1', amount: 1200 }],
      },
      functions: {
        payoutTips: ({ batch }) => ({ ok: true, batch }),
      },
      initialState: { filter: 'open' },
    });

    expect(harness.host.can('tip_entries:edit')).toBe(true);
    expect(harness.host.can('invoices:delete')).toBe(false);
    expect(harness.host.isModuleActive('tips')).toBe(true);

    const api = harness.host.entityApi('TipEntry');
    const created = await api.create({ amount: 500 });
    expect((await api.list()).total).toBe(2);
    expect(created.id).toBeTruthy();

    const res = await harness.host.callFunction<{ ok: boolean }>('payoutTips', { batch: 'b1' });
    expect(res.ok).toBe(true);
    expect(harness.calls).toHaveLength(1);

    expect(harness.host.state.getLocal('filter', 'all')).toBe('open');
    await harness.host.state.writeCloud('filter', 'closed');
    expect(await harness.host.state.readCloud('filter')).toBe('closed');

    const seen: string[] = [];
    const off = harness.host.on('problem.solved', ({ problemId }) => seen.push(problemId));
    harness.emit('problem.solved', { problemId: 'two-sum' });
    off();
    harness.emit('problem.solved', { problemId: 'three-sum' });
    expect(seen).toEqual(['two-sum']);
  });

  it('serves stubbed course study kits and the Tech Encyclopedia through host.courseStudy', async () => {
    const glossary = [
      {
        id: 'slice',
        term: 'SLICE',
        summary: 'A view of an array.',
        examples: [],
        lessonId: 'go-slices',
        lessonTitle: 'Slices',
        topicId: 'slices',
        topicTitle: 'Slices',
      },
    ];
    const entry = { id: 'go', name: 'Go', aliases: ['golang'], path: '/learn/tech/go' };
    const { host } = createTestPlatformHost({
      studyKits: [{ id: 'golang-tiny', title: 'Go (Micro)', glossary }],
      encyclopediaEntries: [entry],
    });

    expect(host.courseStudy.kits).toEqual([
      {
        id: 'golang-tiny',
        title: 'Go (Micro)',
        packageName: '@test/course-golang-tiny',
        path: '/learn/map/golang-tiny',
      },
    ]);
    expect(await host.courseStudy.load('golang-tiny', 'glossary')).toBe(glossary);
    await expect(host.courseStudy.load('golang-tiny', 'toolkit')).rejects.toThrow(
      'no toolkit stub',
    );
    await expect(host.courseStudy.load('design', 'glossary')).rejects.toThrow('not installed');
    expect(await host.courseStudy.loadEncyclopediaEntries()).toEqual([entry]);
    expect(await host.courseStudy.loadEncyclopediaDeck()).toEqual([]);
    expect(host.courseStudy.itemPath('two-sum')).toBe('/learn/studio?item=two-sum');
  });

  it('resolves moduleHomePath across explicit href, basePath, personal, and company modes', () => {
    expect(moduleHomePath('study-journal', { workspaceMode: 'personal' })).toBe(
      '/ext/study-journal',
    );
    expect(
      moduleHomePath('study-journal', { workspaceMode: 'company', query: 'item=two-sum' }),
    ).toBe('/erp/study-journal?item=two-sum');

    const withHref = defineModule({
      id: 'learn-editorial',
      title: 'Studios',
      description: 'Editorial studio',
      icon: BookOpenIcon,
      category: 'Learning',
      scope: 'both',
      pages: [{ path: '', title: 'Articles', href: '/learn/articles' }],
    });
    expect(moduleHomePath(withHref, { workspaceMode: 'personal' })).toBe('/learn/articles');

    const withBase = defineModule({
      id: 'career-jobs',
      title: 'Jobs',
      description: 'Jobs suite',
      icon: BookOpenIcon,
      category: 'Career',
      scope: 'both',
      basePath: '/jobs',
      pages: [{ path: 'search', title: 'Search', href: '/jobs/search' }],
    });
    expect(moduleHomePath(withBase)).toBe('/jobs');
    expect(moduleHomePath(withBase, { pagePath: 'search' })).toBe('/jobs/search');

    const personalMod = defineModule({
      id: 'habit-log',
      title: 'Habits',
      description: 'Personal tracker',
      icon: BookOpenIcon,
      category: 'Workspace',
      scope: 'personal',
      pages: [{ path: '', title: 'Home', load: async () => ({ default: () => null }) }],
      notifications: [{ event: 'habit_due', label: 'Habit reminders', defaultEnabled: true }],
    });
    expect(moduleHomePath(personalMod, { workspaceMode: 'personal' })).toBe('/ext/habit-log');
    expect(moduleHomePath(personalMod, { workspaceMode: 'company', pagePath: 'stats' })).toBe(
      '/erp/habit-log/stats',
    );
  });

  it('persists CRUD records through createStateEntityApi and createRestEntityApi', async () => {
    const { host } = createTestPlatformHost({
      viewer: { signedIn: true },
      workspace: { mode: 'personal', tenantId: null },
    });
    const stateApi = createStateEntityApi<{ id: string; title: string; status: string }>(
      host.state,
      'Note',
    );
    const created = await stateApi.create({ title: 'Binary search invariant', status: 'open' });
    expect((await stateApi.list({ filter: { status: 'open' } })).total).toBe(1);
    const updated = await stateApi.update(created.id, { status: 'done' });
    expect(updated.status).toBe('done');
    expect((await stateApi.get(created.id)).title).toBe('Binary search invariant');
    await stateApi.remove(created.id);
    expect((await stateApi.list()).total).toBe(0);

    const requests: string[] = [];
    const restApi = createRestEntityApi(
      async (path, init) => {
        requests.push(`${init?.method ?? 'GET'} ${path}`);
        if (init?.method === 'POST') {
          return new Response(JSON.stringify({ id: 'n-1', title: 'Created' }), { status: 201 });
        }
        return new Response(
          JSON.stringify({
            items: [{ id: 'n-1', title: 'Created' }],
            total: 1,
            page: 1,
            size: 25,
            hasMore: false,
          }),
          { status: 200 },
        );
      },
      'Note',
      '/api/ext/demo/notes',
    );
    await restApi.create({ title: 'Created' });
    const page = await restApi.list({ q: 'Create', page: 1, size: 10 });
    expect(page.total).toBe(1);
    expect(requests).toEqual([
      'POST /api/ext/demo/notes',
      'GET /api/ext/demo/notes?page=1&size=10&q=Create',
    ]);
  });

  it('deduplicates concurrent state hydration and retries after a transient read failure', async () => {
    let calls = 0;
    let shouldFail = true;
    const local = new Map<string, unknown>();
    const cloud = new Map<string, unknown>();
    const flakyStore = {
      available: true,
      getLocal<T>(key: string, fallback: T): T {
        return (local.get(key) as T | undefined) ?? fallback;
      },
      setLocal<T>(key: string, value: T): void {
        local.set(key, value);
      },
      removeLocal(key: string): void {
        local.delete(key);
      },
      async readCloud<T = unknown>(): Promise<T | null> {
        calls += 1;
        await Promise.resolve();
        if (shouldFail) throw new Error('storage unavailable');
        return [{ id: 'c1', title: 'Recovered from cloud' }] as unknown as T;
      },
      async writeCloud(key: string, value: unknown): Promise<boolean> {
        cloud.set(key, value);
        return true;
      },
      async deleteCloud(key: string): Promise<boolean> {
        cloud.delete(key);
        return true;
      },
      scheduleWrite(key: string, value: unknown): void {
        cloud.set(key, value);
      },
      hydrate() {
        return () => {};
      },
      async keys() {
        return [...cloud.keys()];
      },
    };
    const api = createStateEntityApi<{ id: string; title: string }>(flakyStore, 'Note');
    const [first, second] = await Promise.all([api.list(), api.list()]);
    expect(first.total).toBe(0);
    expect(second.total).toBe(0);
    expect(calls).toBe(1);

    shouldFail = false;
    const [a, b] = await Promise.all([api.list(), api.list()]);
    expect(a.items[0]?.title).toBe('Recovered from cloud');
    expect(b.items[0]?.title).toBe('Recovered from cloud');
    expect(calls).toBe(2);

    const third = await api.list();
    expect(third.total).toBe(1);
    expect(calls).toBe(2);
  });
});

describe('module apiScopes', () => {
  it('accepts /api/<area>/ prefixes and rejects the dangerously broad or malformed', () => {
    for (const ok of ['/api/learning/', '/api/ext/study-journal/', '/api/billing/portal/']) {
      expect(isValidApiScope(ok)).toBe(true);
    }
    for (const bad of [
      '/api/',
      '/api/ext/',
      '/api',
      'api/learning/',
      '/api/learning',
      '/api/../x/',
      '/API/x/',
      '/api//x/',
    ]) {
      expect(isValidApiScope(bad)).toBe(false);
    }
  });

  it('derives the reachable prefixes from the manifest', () => {
    expect(moduleApiPrefixes({ id: 'crm' })).toEqual(['/api/ext/crm/']);
    expect(
      moduleApiPrefixes({
        id: 'crm',
        backendApiModule: 'contacts',
        apiScopes: ['/api/learning/', '/api/', '/api/learning/'],
      }),
    ).toEqual(['/api/ext/contacts/', '/api/learning/']);
  });

  it('fails validateModule on a malformed scope or backendApiModule', () => {
    const result = validateModule({
      id: 'crm',
      title: 'CRM',
      category: 'Sales',
      pages: [{ path: 'home', title: 'Home', load: async () => ({ default: () => null }) }],
      apiScopes: ['/api/'],
      backendApiModule: '../admin',
    } as never);
    expect(result.ok).toBe(false);
    expect(result.errors.join('\n')).toContain('apiScopes entry "/api/"');
    expect(result.errors.join('\n')).toContain('backendApiModule "../admin"');
    expect(moduleApiPrefixes({ id: 'crm', backendApiModule: '../admin' })).toEqual([]);
  });
});
