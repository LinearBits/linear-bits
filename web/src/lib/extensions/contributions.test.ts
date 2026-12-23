/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { CompassIcon } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';
import { canAccessExtension } from './access';
import { collectHooks, collectPages, matchExtensionPage } from './contributions';
import { emitPlatformEvent, subscribePlatformEvent } from './events';
import { inTreePlatformModuleEntries } from './installedPacks';

const load = async () => ({ default: () => null });

describe('extension page matching', () => {
  const pages = collectPages([
    defineModule({
      id: 'acme',
      title: 'Acme',
      description: 'Test module',
      icon: CompassIcon,
      category: 'Workspace',
      scope: 'personal',
      backendModules: [],
      pages: [
        { path: '', title: 'Acme', load },
        { path: 'stats', title: 'Stats', load },
        { path: 'items/:itemId', title: 'Item detail', load },
      ],
    }),
  ]);

  it('owns each page by its module and prefers the longest matching path', () => {
    expect(pages.map(({ owner }) => owner)).toEqual(['acme', 'acme', 'acme']);
    expect(matchExtensionPage(pages, 'acme')?.page.id).toBe('ext-acme-home');
    expect(matchExtensionPage(pages, 'acme/stats/42/')?.page.id).toBe('ext-acme-stats');
    expect(matchExtensionPage(pages, 'acme/items/two-sum')?.page.id).toBe('ext-acme-items/:itemId');
    expect(matchExtensionPage(pages, 'acme/other')?.page.id).toBe('ext-acme-home');
  });

  it('never matches a sibling that only shares a prefix', () => {
    expect(matchExtensionPage(pages, 'acmes')).toBeNull();
    expect(matchExtensionPage(pages, '')).toBeNull();
  });
});

describe('in-tree platform module discovery', () => {
  const mod = defineModule({
    id: 'acme',
    title: 'Acme',
    description: 'Test module',
    icon: CompassIcon,
    category: 'Workspace',
    scope: 'personal',
    backendModules: [],
    pages: [{ path: '', title: 'Acme', load }],
  });

  it('skips underscore fixtures and accepts valid module manifests', () => {
    expect(
      inTreePlatformModuleEntries({
        '../../modules/workspace/acme/module.ts': { default: mod },
        '../../modules/workspace/_starter/module.ts': { default: { ...mod, id: 'starter' } },
      }),
    ).toEqual([mod]);
  });

  it('requires the module ID to match its folder', () => {
    expect(() =>
      inTreePlatformModuleEntries({ '../../modules/workspace/other/module.ts': { default: mod } }),
    ).toThrow(/module id "acme" must match its folder "other"/);
  });

  it('collects hooks with their owning module', () => {
    const hook = { id: 'ext-acme-hook', on: { 'problem.solved': () => undefined } };
    expect(collectHooks([{ ...mod, hooks: [hook] }])).toEqual([{ owner: 'acme', hook }]);
  });
});

describe('extension event bus', () => {
  it('delivers after the emitting code finishes and isolates throwing listeners', async () => {
    const order: string[] = [];
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const stopBad = subscribePlatformEvent('problem.solved', () => {
      throw new Error('extension bug');
    });
    const stopGood = subscribePlatformEvent('problem.solved', ({ problemId }) => {
      order.push(`listener:${problemId}`);
    });

    emitPlatformEvent('problem.solved', { problemId: 'two-sum' });
    order.push('core continued');
    await Promise.resolve();
    await Promise.resolve();

    expect(order).toEqual(['core continued', 'listener:two-sum']);
    expect(error).toHaveBeenCalledTimes(1);
    stopBad();
    stopGood();
    error.mockRestore();
  });

  it('freezes payloads so one listener cannot change what another sees', async () => {
    let seen: object | null = null;
    const stop = subscribePlatformEvent('viewer.changed', (payload) => {
      seen = payload;
    });
    emitPlatformEvent('viewer.changed', { signedIn: true });
    await Promise.resolve();
    expect(Object.isFrozen(seen)).toBe(true);
    stop();
  });
});

describe('module access gates', () => {
  it('preserves full ModuleAccess values on platform module pages', () => {
    const mod = defineModule({
      id: 'ops-mod',
      title: 'Ops',
      description: 'Operator workspace',
      icon: CompassIcon,
      category: 'Operations',
      scope: 'personal',
      backendModules: [],
      access: 'admin',
      pages: [
        { path: '', title: 'Ops Home', load },
        { path: 'review', title: 'Review', access: 'adminTier', load },
      ],
    });
    const owned = collectPages([mod]);
    expect(owned.map((entry) => entry.page.access)).toEqual([undefined, 'adminTier']);
  });

  it('enforces single and chained ModuleAccess checks uniformly', () => {
    const anon = { signedIn: false, staff: false, adminTier: false, jobs: false };
    const member = { signedIn: true, staff: false, adminTier: false, jobs: false };
    const staff = { signedIn: true, staff: true, adminTier: false, jobs: false };
    const adminTier = { signedIn: true, staff: true, adminTier: true, jobs: true };

    expect(canAccessExtension(undefined, anon)).toBe(true);
    expect(canAccessExtension('signed-in', anon)).toBe(false);
    expect(canAccessExtension('signed-in', member)).toBe(true);
    expect(canAccessExtension('admin', member)).toBe(false);
    expect(canAccessExtension('admin', staff)).toBe(true);
    expect(canAccessExtension('adminTier', staff)).toBe(false);
    expect(canAccessExtension('adminTier', adminTier)).toBe(true);
    expect(canAccessExtension('jobs', member)).toBe(false);
    expect(canAccessExtension('jobs', adminTier)).toBe(true);
    expect(canAccessExtension(['signed-in', 'adminTier'], staff)).toBe(false);
    expect(canAccessExtension(['signed-in', 'admin'], staff)).toBe(true);
  });
});
