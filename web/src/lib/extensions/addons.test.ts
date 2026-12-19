import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateAddon } from '@linearbits/sdk/addon';
import { DISCOVERED_ADDON_PACKS } from '@/lib/_generated/discoveredAddonPacks';
import { DISCOVERED_ERP_PACKS } from '@/lib/_generated/discoveredErpPacks';
import { DISCOVERED_EXTENSION_PACKS } from '@/lib/_generated/discoveredExtensionPacks';
import {
  addonsByKind,
  addonsForModule,
  installedAddonPacks,
  installedAddonRegistry,
  installedAddons,
} from './addons';

interface PackageMetadata {
  version: string;
  dependencies?: Record<string, string>;
  linearbits?: { kind?: string; targetModule?: string };
}

const webPackage = JSON.parse(
  readFileSync(resolve(__dirname, '../../../package.json'), 'utf8'),
) as PackageMetadata;
const declaredAddons = Object.keys(webPackage.dependencies ?? {}).flatMap((source) => {
  const localFile = resolve(__dirname, '../../../node_modules', source, 'package.json');
  const rootFile = resolve(__dirname, '../../../../node_modules', source, 'package.json');
  const file = existsSync(localFile) ? localFile : rootFile;
  if (!existsSync(file)) throw new Error(`Installed dependency is missing: ${source}`);
  const metadata = JSON.parse(readFileSync(file, 'utf8')) as PackageMetadata;
  return metadata.linearbits?.kind === 'addon' ? [{ source, metadata }] : [];
});

describe('installed data addon inventory', () => {
  it('registers every declared addon with its package version and owning module', () => {
    expect(DISCOVERED_ADDON_PACKS.map(({ source }) => source).sort()).toEqual(
      declaredAddons.map(({ source }) => source).sort(),
    );
    expect(installedAddons).toHaveLength(declaredAddons.length);
    for (const { source, addon } of DISCOVERED_ADDON_PACKS) {
      const metadata = declaredAddons.find((entry) => entry.source === source)!.metadata;
      expect(validateAddon(addon), source).toEqual({ ok: true, errors: [] });
      expect(addon.version, source).toBe(metadata.version);
      expect(addon.targetModule, source).toBe(metadata.linearbits!.targetModule);
      expect(Object.keys(addon.payload as object).length, source).toBeGreaterThan(0);
      expect(installedAddonRegistry.get(addon.id)).toBe(addon);
      expect(addonsForModule(addon.targetModule)).toContain(addon);
      expect(addonsByKind(addon.kind)).toContain(addon);
      expect(installedAddonPacks).toHaveLength(declaredAddons.length);
    }
  });

  it('preserves the legacy ERP discovery alias as the same extension inventory', () => {
    expect(DISCOVERED_ERP_PACKS).toBe(DISCOVERED_EXTENSION_PACKS);
  });
});
