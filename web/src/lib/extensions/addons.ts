import { buildAddonRegistry, type AddonKind, type AddonManifest } from '@linearbits/sdk/addon';
import { DISCOVERED_ADDON_PACKS } from '@/lib/_generated/discoveredAddonPacks';

export const installedAddonRegistry = buildAddonRegistry(
  DISCOVERED_ADDON_PACKS.map(({ source, addon }) => ({ source, addon })),
);

export const installedAddonPacks = DISCOVERED_ADDON_PACKS;
export const installedAddons: readonly AddonManifest[] = installedAddonRegistry.addons;

export function addonsForModule<TPayload = unknown>(
  targetModule: string,
): readonly AddonManifest<TPayload>[] {
  return installedAddonRegistry.forModule(targetModule) as readonly AddonManifest<TPayload>[];
}

export function addonsByKind<TPayload = unknown>(
  kind: AddonKind,
): readonly AddonManifest<TPayload>[] {
  return installedAddonRegistry.byKind(kind) as readonly AddonManifest<TPayload>[];
}
