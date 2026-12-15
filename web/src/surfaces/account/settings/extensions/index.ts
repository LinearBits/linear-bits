import { createElement, useMemo } from 'react';
import { useExtensionViewerAccess } from '@/hooks/useExtensionViewerAccess';
import { canAccessExtension } from '@/lib/extensions/access';
import { getExtensionModuleAccess, isExtensionEnabled } from '@/lib/extensions/contributions';
import { inTreePlatformModules } from '@/lib/extensions/installedPacks';
import { ExtensionsCatalogView, framedExtensionComponent } from '@/shell/extensions';
import { BUILT_IN_SETTINGS_SECTIONS } from '../settingsSections';

const seen = new Set<string>(BUILT_IN_SETTINGS_SECTIONS.map(({ id }) => id));

const rawTabs = inTreePlatformModules.flatMap((mod) =>
  (mod.settingsTabs ?? []).map((entry) => ({
    id: entry.id,
    label: entry.label,
    flag: entry.featureFlag,
    load: entry.load,
    owner: mod.id,
  })),
);

const settingsTabs = rawTabs
  .map((entry) => {
    if (seen.has(entry.id)) throw new Error(`Duplicate settings tab "${entry.id}"`);
    seen.add(entry.id);
    return {
      ...entry,
      Component: framedExtensionComponent(entry.load, entry.owner, entry.label, entry.flag),
    };
  })
  .sort((a, b) => a.label.localeCompare(b.label));

export function getSettingsTabExtensions() {
  return settingsTabs;
}

export function useSettingsTabExtensions() {
  const extensionAccess = useExtensionViewerAccess();
  return useMemo(() => {
    return settingsTabs.filter(
      (ext) =>
        isExtensionEnabled(ext.owner, ext.flag, extensionAccess) &&
        canAccessExtension(getExtensionModuleAccess(ext.owner), extensionAccess.viewer),
    );
  }, [extensionAccess]);
}

export function InstalledExtensionsSettingsSection({ onNavigate }: { onNavigate?: () => void }) {
  return createElement(ExtensionsCatalogView, {
    mode: 'settings',
    ...(onNavigate ? { onNavigate } : {}),
  });
}
