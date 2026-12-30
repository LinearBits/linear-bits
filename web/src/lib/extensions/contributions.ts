import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';
import type {
  ModuleAccess,
  ModuleCommand,
  ModuleHook,
  ModuleNotificationEvent,
  ModulePage,
  ModuleSearchProvider,
  ModuleShortcut,
  ModuleStudioAction,
  PlatformModule,
} from '@linearbits/sdk';
import { inTreePlatformModules, isInstalledPackActive } from './installedPacks';
import type { LoadedExtensionNavItem } from './navStore';
import { productModeForModule } from '@/lib/navigation/productMode';

export interface ExtensionFlagReader {
  isFlagEnabled(key: string): boolean;
}

export type ExtensionComponentLoader = () => Promise<{ default: ComponentType }>;

export type ExtensionStudioSurface = ModuleStudioAction['surfaces'][number];

export interface ExtensionPage {
  id: string;
  path: string;
  title: string;
  access?: ModuleAccess | undefined;
  flag?: string | undefined;
  load: ExtensionComponentLoader;
}

export interface ExtensionNavItem {
  id: string;
  label: string;
  description?: string | undefined;
  icon: LucideIcon;
  path: string;
  order?: number | undefined;
  badge?: string | undefined;
  access?: ModuleAccess | undefined;
  flag?: string | undefined;
}

export interface ExtensionStudioAction {
  id: string;
  label: string;
  title?: string | undefined;
  icon: LucideIcon;
  surfaces: readonly ExtensionStudioSurface[];
  access?: ModuleAccess | undefined;
  flag?: string | undefined;
  load: ExtensionComponentLoader;
}

export interface OwnedPage {
  owner: string;
  page: ExtensionPage;
}

export interface OwnedHook {
  owner: string;
  hook: ModuleHook;
}

export interface OwnedNavItem {
  owner: string;
  navItem: ExtensionNavItem;
}

export interface OwnedCommand {
  owner: string;
  command: ModuleCommand;
}

export interface OwnedSearchProvider {
  owner: string;
  provider: ModuleSearchProvider;
}

export interface OwnedStudioAction {
  owner: string;
  action: ExtensionStudioAction;
}

export interface OwnedShortcut {
  owner: string;
  shortcut: ModuleShortcut;
}

export interface OwnedNotification {
  owner: string;
  moduleTitle: string;
  moduleAccess?: ModuleAccess | undefined;
  notification: ModuleNotificationEvent;
}

export function collectNotifications(modules: readonly PlatformModule[] = []): OwnedNotification[] {
  return modules.flatMap((mod) =>
    (mod.notifications ?? []).map((notification) => ({
      owner: mod.id,
      moduleTitle: mod.title,
      ...(mod.access ? { moduleAccess: mod.access } : {}),
      notification,
    })),
  );
}

type LoadableModulePage = ModulePage & { load: NonNullable<ModulePage['load']> };

export function collectPages(modules: readonly PlatformModule[] = []): OwnedPage[] {
  return modules.flatMap((mod) =>
    (mod.pages ?? [])
      .filter((page): page is LoadableModulePage => Boolean(page.load))
      .map((page) => ({
        owner: mod.id,
        page: {
          id: `ext-${mod.id}-${page.path || 'home'}`,
          path: page.path ? `${mod.id}/${page.path}` : mod.id,
          title: page.title,
          ...(page.featureFlag ? { flag: page.featureFlag } : {}),
          ...(page.access ? { access: page.access } : {}),
          load: page.load,
        },
      })),
  );
}

export function collectHooks(modules: readonly PlatformModule[] = []): OwnedHook[] {
  return modules.flatMap((mod) => (mod.hooks ?? []).map((hook) => ({ owner: mod.id, hook })));
}

export function collectNavItems(modules: readonly PlatformModule[] = []): OwnedNavItem[] {
  return modules
    .flatMap((mod): OwnedNavItem[] => {
      const landing = (mod.pages ?? []).find(
        (p): p is LoadableModulePage => p.path === '' && p.nav !== false && Boolean(p.load),
      );
      if (!landing) return [];
      const navFlag = landing.featureFlag ?? mod.featureFlag;
      return [
        {
          owner: mod.id,
          navItem: {
            id: `ext-${mod.id}-nav`,
            label: mod.title,
            path: mod.id,
            icon: landing.icon ?? mod.icon,
            ...(navFlag ? { flag: navFlag } : {}),
            ...(landing.access ? { access: landing.access } : {}),
            ...(mod.order !== undefined ? { order: mod.order } : {}),
            description: mod.description,
          },
        },
      ];
    })
    .sort(
      (a, b) =>
        (a.navItem.order ?? 100) - (b.navItem.order ?? 100) ||
        a.navItem.label.localeCompare(b.navItem.label),
    );
}

export function collectCommands(modules: readonly PlatformModule[] = []): OwnedCommand[] {
  return modules.flatMap((mod) =>
    (mod.commands ?? []).map((command) => ({ owner: mod.id, command })),
  );
}

export function collectSearchProviders(
  modules: readonly PlatformModule[] = [],
): OwnedSearchProvider[] {
  return modules.flatMap((mod) =>
    (mod.searchProviders ?? []).map((provider) => ({ owner: mod.id, provider })),
  );
}

export function collectStudioActions(modules: readonly PlatformModule[] = []): OwnedStudioAction[] {
  return modules
    .flatMap((mod) =>
      (mod.studioActions ?? []).map((action) => ({
        owner: mod.id,
        action: {
          id: action.id,
          label: action.label,
          surfaces: action.surfaces,
          icon: action.icon ?? mod.icon,
          ...(action.featureFlag ? { flag: action.featureFlag } : {}),
          ...(action.access ? { access: action.access } : {}),
          load: action.load,
        },
      })),
    )
    .sort((a, b) => a.action.label.localeCompare(b.action.label));
}

export function collectShortcuts(modules: readonly PlatformModule[] = []): OwnedShortcut[] {
  return modules.flatMap((mod) =>
    (mod.shortcuts ?? []).map((shortcut) => ({ owner: mod.id, shortcut })),
  );
}

/**
 * The page whose path is the longest prefix of `rest` (the pathname after
 * `/ext/`), so `acme/stats/42` resolves to the `acme/stats` page and
 * `:param` segments (like `palaces/play/:worldId`) match single segments.
 */
export function matchExtensionPage(pages: readonly OwnedPage[], rest: string): OwnedPage | null {
  const target = rest.replace(/^\/+|\/+$/g, '');
  if (!target) return null;
  const targetParts = target.split('/');
  let best: { entry: OwnedPage; segments: number; staticSegments: number } | null = null;
  for (const entry of pages) {
    const patternParts = entry.page.path.split('/');
    if (targetParts.length < patternParts.length) continue;
    let matched = true;
    let staticSegments = 0;
    for (let i = 0; i < patternParts.length; i += 1) {
      const patternPart = patternParts[i]!;
      const targetPart = targetParts[i]!;
      if (patternPart.startsWith(':') && patternPart.length > 1) {
        if (!targetPart) {
          matched = false;
          break;
        }
      } else if (patternPart === targetPart) {
        staticSegments += 1;
      } else {
        matched = false;
        break;
      }
    }
    if (!matched) continue;
    if (
      !best ||
      patternParts.length > best.segments ||
      (patternParts.length === best.segments && staticSegments > best.staticSegments)
    ) {
      best = { entry, segments: patternParts.length, staticSegments };
    }
  }
  return best?.entry ?? null;
}

const PAGES = collectPages(inTreePlatformModules);
const HOOKS = collectHooks(inTreePlatformModules);
const NAV_ITEMS = collectNavItems(inTreePlatformModules);
const MODULE_PRODUCTS = new Map(
  inTreePlatformModules.map((mod) => [mod.id, productModeForModule(mod)]),
);
const COMMANDS = collectCommands(inTreePlatformModules);
const SEARCH_PROVIDERS = collectSearchProviders(inTreePlatformModules);
const STUDIO_ACTIONS = collectStudioActions(inTreePlatformModules);
const SHORTCUTS = collectShortcuts(inTreePlatformModules);
const NOTIFICATIONS = collectNotifications(inTreePlatformModules);
const MODULE_BASE_PATHS = new Map(
  inTreePlatformModules.flatMap((mod) => (mod.basePath ? [[mod.id, mod.basePath]] : [])),
);
const MODULE_ACCESS = new Map(
  inTreePlatformModules.flatMap((mod) => (mod.access ? [[mod.id, mod.access]] : [])),
);

export function getExtensionHooks(): readonly OwnedHook[] {
  return HOOKS;
}

export function getExtensionNavItems(): readonly OwnedNavItem[] {
  return NAV_ITEMS;
}

export function getExtensionCommands(): readonly OwnedCommand[] {
  return COMMANDS;
}

export function getExtensionSearchProviders(): readonly OwnedSearchProvider[] {
  return SEARCH_PROVIDERS;
}

export function getExtensionStudioActions(
  surface?: ExtensionStudioSurface,
): readonly OwnedStudioAction[] {
  if (!surface) return STUDIO_ACTIONS;
  return STUDIO_ACTIONS.filter((entry) => entry.action.surfaces.includes(surface));
}

export function getExtensionShortcuts(): readonly OwnedShortcut[] {
  return SHORTCUTS;
}

export function getExtensionNotifications(): readonly OwnedNotification[] {
  return NOTIFICATIONS;
}

export function getGatedExtensionNotifications(): readonly (OwnedNotification & {
  isEnabled: (flags: ExtensionFlagReader) => boolean;
})[] {
  return NOTIFICATIONS.map((entry) => ({
    ...entry,
    isEnabled: (flags) => isExtensionEnabled(entry.owner, entry.notification.featureFlag, flags),
  }));
}

export function getPlatformModuleBasePath(owner: string): string | undefined {
  return MODULE_BASE_PATHS.get(owner);
}

export function getExtensionModuleAccess(owner: string): ModuleAccess | undefined {
  return MODULE_ACCESS.get(owner);
}

/** Platform module definition that owns `owner`, if installed. */
export function getExtensionModule(owner: string): PlatformModule | undefined {
  return inTreePlatformModules.find((mod) => mod.id === owner);
}

export function resolveExtensionPage(rest: string): OwnedPage | null {
  return matchExtensionPage(PAGES, rest);
}

/**
 * The one gate every extension & platform module surface uses: the
 * contribution's own `flag` (if any) is on and its owning pack/module is active
 * (module switch on, every required dependency active). Contributions without
 * an installed owner use only their own flag.
 */
export function isExtensionEnabled(
  owner: string | null | undefined,
  flag: string | undefined,
  flags: ExtensionFlagReader,
): boolean {
  if (flag && !flags.isFlagEnabled(flag)) return false;
  const known = owner && inTreePlatformModules.some((mod) => mod.id === owner);
  if (!known) return true;
  return isInstalledPackActive(owner, (key) => flags.isFlagEnabled(key));
}

/** Nav items carrying their module-aware gate, for the boot-safe nav store. */
export function getGatedExtensionNavItems(): LoadedExtensionNavItem[] {
  return NAV_ITEMS.map((entry) => {
    const moduleAccess = MODULE_ACCESS.get(entry.owner);
    return {
      ...entry,
      productMode: MODULE_PRODUCTS.get(entry.owner) ?? null,
      ...(moduleAccess ? { moduleAccess } : {}),
      isEnabled: (flags) => isExtensionEnabled(entry.owner, entry.navItem.flag, flags),
    };
  });
}

/** Platform module ID that declared a panel, settings tab, or admin module, if any. */
export function packOwnerOf(
  kind: 'panels' | 'settingsTabs' | 'adminModules',
  id: string,
): string | null {
  for (const mod of inTreePlatformModules) {
    if ((mod[kind] ?? []).some((entry) => entry.id === id)) return mod.id;
  }
  return null;
}
