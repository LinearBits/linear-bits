import {
  buildModuleRegistry,
  type CoursePackNavigation,
  type LinearPadPluginPack,
} from '@linearbits/sdk/plugin';
import { LANGUAGE_ALIASES } from '@/lib/editor/languageAliases';
import { BUILTIN_EDITOR_LANGUAGES } from '@/lib/editor/languageCatalogIds';
import { DISCOVERED_NPM_PACKS } from '@/lib/_generated/discoveredPacks';
import { CORE_HOST_MODULES } from './coreModules';
import { installedTrackId } from './languageCoursePacks';

/**
 * The validated registry of installed course packs, with every problem's
 * statement, samples and traces. It is the largest data the extension layer
 * holds, so import it only from a screen or loader that shows pack content.
 * Shell code asks `installedPacks` whether a pack is on, and reads a pack
 * problem's links from `packProblemLinks`.
 */
const registry = buildModuleRegistry(
  DISCOVERED_NPM_PACKS.map(({ source, pack }) => ({ source, pack })),
  {
    reservedLanguages: [...BUILTIN_EDITOR_LANGUAGES, ...Object.keys(LANGUAGE_ALIASES)],
    hostModules: CORE_HOST_MODULES,
  },
);

export const installedPluginPacks: readonly LinearPadPluginPack[] = registry.packs;

/** What `build-plugin-meta` records as each pack's activation flags. */
export const isRegisteredPackActive = registry.isPackActive;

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
