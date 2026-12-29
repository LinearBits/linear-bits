// @vitest-environment happy-dom
import { Suspense, createElement } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Profile } from '@linearbits/shared/api/types';
import { getPanelConfig } from '@/core/panelRegistry';
import { getExtendedFeatureFlags, isExtendedFeatureFlagEnabled } from '@/lib/featureFlags';
import {
  canOpenAdminModule,
  getAdminModule,
  ADMIN_MODULE_GROUPS,
} from '@admin/shell/adminRegistry';
import { getSettingsTabExtensions } from '@/surfaces/account/settings/extensions';
import { PANEL_EXTENSION_BODIES } from '@/surfaces/learning/panels/extensions';
import { resolveLanguageMeta } from '@/lib/editor/languageCatalog';
import { getInstalledLanguageAdapter } from '@/lib/extensions/installedLanguages';

vi.hoisted(() => vi.resetModules());

vi.mock('@/lib/extensions/installedPackContent', async () => {
  const { buildPluginRegistry, definePluginPack } = await import('@linearbits/sdk/plugin');
  const fixture = definePluginPack({
    id: 'zig-demo',
    apiVersion: 1,
    version: '0.1.0',
    languages: [{ id: 'zig', label: 'Zig', aliases: ['ziglang'], fileExtension: '.zig' }],
  });
  const registry = buildPluginRegistry([{ source: 'zig-demo.ts', pack: fixture }]);
  return { installedPluginPacks: registry.packs, isRegisteredPackActive: registry.isPackActive };
});

vi.mock('@/lib/extensions/installedPacks', async () => {
  const { createElement } = await import('react');
  const { defineModule } = await import('@linearbits/sdk');
  const { Puzzle } = await import('lucide-react');
  const { isRegisteredPackActive } = await import('@/lib/extensions/installedPackContent');
  const tools = defineModule({
    id: 'zig-tools',
    title: 'Zig Tools',
    description: 'Zig practice tools.',
    icon: Puzzle,
    category: 'Learning',
    scope: 'personal',
    backendModules: [],
    panels: [
      {
        id: 'ext-zig-demo-trace',
        title: 'Zig Trace',
        icon: Puzzle,
        category: 'Practice',
        modes: ['learn'],
        tier: 'wide',
        size: { w: 480, estH: 320 },
        loadBody: async () => ({ default: () => createElement('div', null, 'Pack trace loaded') }),
      },
    ],
    settingsTabs: [
      {
        id: 'ext-zig-demo-prefs',
        label: 'Zig',
        load: async () => ({ default: () => createElement('div', null, 'Pack settings loaded') }),
      },
    ],
    featureFlags: [
      {
        key: 'ext_zig_demo_flag',
        label: 'Zig',
        description: 'Show the Zig practice tools.',
        defaultOn: true,
      },
    ],
    adminModules: [
      {
        id: 'ext-zig-demo-tools',
        title: 'Zig Tools',
        eyebrow: 'Community',
        description: 'Manage the Zig practice pack.',
        capabilities: ['Pack status'],
        group: 'Platform',
        path: 'ext-zig-demo-tools',
        icon: Puzzle,
        accent: '#f59e0b',
        load: async () => ({ default: () => 'Pack admin loaded' }),
      },
    ],
  });
  return {
    inTreePlatformModules: [tools],
    installedPlatformModule: (id: string) => (id === tools.id ? tools : undefined),
    isInstalledPackActive: (id: string, isOn: (key: string) => boolean) =>
      id === 'zig-tools' || isRegisteredPackActive(id, isOn),
  };
});

vi.mock('@/lib/_generated/packLanguages', async () => {
  const { installedPluginPacks, isRegisteredPackActive } =
    await import('@/lib/extensions/installedPackContent');
  const { moduleActivationFlags } = await import('../../scripts/lib/moduleActivation.mts');
  return {
    PACK_LANGUAGES: installedPluginPacks.flatMap((pack) =>
      pack.languages?.length
        ? [
            {
              packId: pack.id,
              activation: moduleActivationFlags(pack.id, isRegisteredPackActive),
              languages: pack.languages,
            },
          ]
        : [],
    ),
  };
});

vi.mock('@/lib/_generated/catalogBoot', async (importOriginal) => {
  const catalog = await importOriginal<typeof import('@/lib/_generated/catalogBoot')>();
  const { inTreePlatformModules } = await import('@/lib/extensions/installedPacks');
  return {
    ...catalog,
    PACK_FEATURE_FLAGS: inTreePlatformModules.flatMap(({ featureFlags }) => featureFlags ?? []),
  };
});

describe('startup extension consumers', () => {
  it('loads the installed panel and settings bodies lazily from their host registries', async () => {
    expect(getPanelConfig('ext-zig-demo-trace')).toMatchObject({
      title: 'Zig Trace',
      optional: true,
    });
    expect(getPanelConfig('problem')).toBeDefined();
    const Panel = PANEL_EXTENSION_BODIES['ext-zig-demo-trace']!;
    const Tab = getSettingsTabExtensions().find(
      (tab) => tab.id === 'ext-zig-demo-prefs',
    )!.Component;
    render(createElement(Suspense, { fallback: null }, createElement(Panel), createElement(Tab)));
    expect(await screen.findByText('Pack trace loaded')).toBeTruthy();
    expect(await screen.findByText('Pack settings loaded')).toBeTruthy();
  });

  it('places the module in the navigation group and protects its route for the owner', () => {
    const module = getAdminModule('ext-zig-demo-tools')!;
    const owner = {
      admin_role: 'owner',
      email: 'owner@local.example',
      admin_email_domain: 'local.example',
    } as Profile;
    expect(ADMIN_MODULE_GROUPS.find((group) => group.label === 'Platform')?.moduleIds).toContain(
      module.id,
    );
    expect(canOpenAdminModule(owner, module)).toBe(true);
    expect(canOpenAdminModule({ ...owner, admin_role: 'admin' }, module)).toBe(false);
    expect(canOpenAdminModule(null, module)).toBe(false);
  });

  it('resolves public client flags and editor metadata from installed modules and packs', () => {
    expect(getExtendedFeatureFlags().map((flag) => flag.key)).toContain('ext_zig_demo_flag');
    expect(isExtendedFeatureFlagEnabled({ featureFlags: {} }, 'ext_zig_demo_flag')).toBe(true);
    expect(isExtendedFeatureFlagEnabled({ featureFlags: {} }, 'unknown')).toBe(false);
    expect(getInstalledLanguageAdapter('ziglang')?.id).toBe('zig');
    expect(resolveLanguageMeta('ziglang')).toMatchObject({
      id: 'zig',
      title: 'Zig',
      subtitle: 'Plugin adapter',
    });
    expect(resolveLanguageMeta('py')).toMatchObject({ id: 'python', title: 'Python' });
  });
});
