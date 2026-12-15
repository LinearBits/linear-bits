import type { LucideIcon } from 'lucide-react';
import { inTreePlatformModules } from '@/lib/extensions/installedPacks';
import { isPanelAlias } from './panelAliases';
import type {
  PanelConfigEntry,
  PanelExtensionDef,
  PanelExtensionNodeTier,
} from './panelExtensionTypes';
import type { PanelNodeChrome } from './panelNodeChrome';

export const PANEL_EXTENSIONS: readonly PanelExtensionDef[] = inTreePlatformModules.flatMap((mod) =>
  (mod.panels ?? []).map((panel): PanelExtensionDef => ({
    id: panel.id,
    title: panel.title,
    category: panel.category as PanelExtensionDef['category'],
    modes: [...panel.modes],
    icon: panel.icon,
    size: panel.size,
    tier: panel.tier ?? 'standard',
    ...(panel.accent ? { accent: panel.accent } : {}),
    ...(panel.featureFlag ? { flag: panel.featureFlag } : {}),
    loadBody: panel.loadBody,
  })),
);

export function buildPanelExtensionMetadata(extensions: readonly PanelExtensionDef[]) {
  const configs: PanelConfigEntry[] = [];
  const icons: Record<string, LucideIcon> = {};
  const sizes: Record<string, { w: number; estH: number; cap?: number }> = {};
  const tiers: Record<string, PanelExtensionNodeTier> = {};
  const accents: Record<string, string> = {};
  const chrome: Partial<Record<string, PanelNodeChrome>> = {};
  const ids: string[] = [];
  const seen = new Set<string>();

  for (const ext of extensions) {
    const id = ext.id.trim();
    if (!id || isPanelAlias(id) || seen.has(id)) {
      throw new Error(`Invalid or duplicate extension panel ID "${id}"`);
    }
    seen.add(id);
    configs.push({
      id,
      title: ext.title,
      category: ext.category,
      modes: [...ext.modes],
      ...(ext.builtin ? { builtin: true } : {}),
      ...(ext.optional !== false && !ext.builtin && !ext.sidebarOnly ? { optional: true } : {}),
      ...(ext.modeFlags ? { modeFlags: ext.modeFlags } : {}),
      ...(ext.sidebarOnly ? { sidebarOnly: true } : {}),
      ...(ext.flag ? { flag: ext.flag } : {}),
    });
    icons[id] = ext.icon;
    sizes[id] = ext.size;
    tiers[id] = ext.tier;
    accents[id] = ext.accent ?? 'var(--accent)';
    if (ext.chrome) chrome[id] = ext.chrome;
    ids.push(id);
  }

  return { configs, icons, sizes, tiers, accents, chrome, ids };
}

export const {
  configs: PANEL_EXTENSION_CONFIGS,
  icons: PANEL_EXTENSION_ICONS,
  sizes: PANEL_EXTENSION_SIZES,
  tiers: PANEL_EXTENSION_TIERS,
  accents: PANEL_EXTENSION_ACCENTS,
  chrome: PANEL_EXTENSION_CHROME,
  ids: PANEL_EXTENSION_IDS,
} = buildPanelExtensionMetadata(PANEL_EXTENSIONS);
