import { buildModuleRegistry, definePluginPack } from '@linearbits/sdk/plugin';
import type { SiteConfig } from '@linearbits/shared/api/usersApi';
import { describe, expect, it } from 'vitest';
import {
  isExtendedFeatureFlagEnabled,
  type FeatureFlagEvaluationOptions,
} from '@/lib/featureFlags';
import { CORE_HOST_MODULES } from './coreModules';

// No mocks: the real core module catalog and the real flag reader.
const registry = buildModuleRegistry(
  [
    {
      source: 'invoices.ts',
      pack: definePluginPack({
        id: 'invoices',
        apiVersion: 1,
        version: '1.0.0',
        requires: ['billing'],
      }),
    },
    {
      source: 'tech-notes.ts',
      pack: definePluginPack({
        id: 'tech-notes',
        apiVersion: 1,
        version: '1.0.0',
        requires: ['tech'],
      }),
    },
  ],
  { hostModules: CORE_HOST_MODULES },
);

function active(
  id: string,
  featureFlags: Record<string, boolean>,
  options: FeatureFlagEvaluationOptions = {},
): boolean {
  const config = { featureFlags } as Pick<SiteConfig, 'featureFlags'>;
  return registry.isPackActive(id, (key) => isExtendedFeatureFlagEnabled(config, key, options));
}

describe('packs requiring a core module', () => {
  it('follow the core switch', () => {
    expect(active('invoices', { billing: true })).toBe(true);
    expect(active('invoices', { billing: false })).toBe(false);
  });

  it('turn off when the core module is blocked by its own dependencies', () => {
    expect(active('tech-notes', { learn: true, tech: true })).toBe(true);
    expect(active('tech-notes', { learn: false, tech: true })).toBe(false);
  });

  it('fail closed with a fail-closed core module when the site config is untrusted', () => {
    expect(active('invoices', { billing: true }, { configTrusted: false })).toBe(false);
    expect(active('invoices', { billing: true }, { configTrusted: true })).toBe(true);
  });
});
