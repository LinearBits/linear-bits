import {
  buildModuleRegistry,
  type CoursePackNavigation,
  type LinearPadPluginPack,
} from '@linearbits/sdk/plugin';
import type { PlatformModule } from '@linearbits/sdk';
import { LANGUAGE_ALIASES } from '@/lib/editor/languageAliases';
import { BUILTIN_EDITOR_LANGUAGES } from '@/lib/editor/languageCatalogIds';
import { DISCOVERED_NPM_PACKS } from '@/lib/_generated/discoveredPacks';
import { CORE_HOST_MODULES } from './coreModules';
import { inTreePlatformModules } from './inTreeModules';
import { installedTrackId } from './languageCoursePacks';

export { inTreePlatformModules, inTreePlatformModuleEntries } from './inTreeModules';

const registry = buildModuleRegistry(
  DISCOVERED_NPM_PACKS.map(({ source, pack }) => ({ source, pack })),
  {
    reservedLanguages: [...BUILTIN_EDITOR_LANGUAGES, ...Object.keys(LANGUAGE_ALIASES)],
    hostModules: CORE_HOST_MODULES,
  },
);

const platformModulesById = new Map<string, PlatformModule>(
  inTreePlatformModules.map((mod) => [mod.id, mod]),
);

export const installedPluginPacks: readonly LinearPadPluginPack[] = registry.packs;

/**
 * True when a core host module, installed npm course pack, or in-tree
 * `@linearbits/sdk` platform module is active (its own feature flag and
 * every transitive `requires` dependency are on).
 */
export function isInstalledPackActive(
  id: string,
  isFlagEnabled: (key: string) => boolean,
  visiting: Set<string> = new Set(),
): boolean {
  const mod = platformModulesById.get(id);
  if (!mod) return registry.isPackActive(id, isFlagEnabled);
  if (visiting.has(id)) return false;
  if (mod.featureFlag && !isFlagEnabled(mod.featureFlag)) return false;
  visiting.add(id);
  try {
    for (const req of mod.requires ?? []) {
      if (!isInstalledPackActive(req, isFlagEnabled, visiting)) return false;
    }
    return true;
  } finally {
    visiting.delete(id);
  }
}

export const packCourseNavigation: ReadonlyMap<string, CoursePackNavigation> = new Map(
  DISCOVERED_NPM_PACKS.flatMap(({ pack, navigation }) => {
    if (!navigation) return [];
    if (
      navigation.courseId !== installedTrackId(pack.id) &&
      !navigation.courseId.startsWith(`ext-${pack.id}-`)
    ) {
      throw new Error(`Course navigation does not belong to ${pack.id}`);
    }
    return [[navigation.courseId, navigation]];
  }),
);

/** Pack ID → the primary course navigation contributed by that pack. */
export const packCoursesByPackId: ReadonlyMap<string, CoursePackNavigation> = new Map(
  DISCOVERED_NPM_PACKS.flatMap(({ pack, navigation }) =>
    navigation ? [[pack.id, navigation] as const] : [],
  ),
);
