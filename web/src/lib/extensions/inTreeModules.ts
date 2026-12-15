import { validateModule, type PlatformModule } from '@linearbits/sdk';
import { installedExtensionModules } from './extensionPacks';

type ModuleManifest = {
  default: PlatformModule;
};

/**
 * In-tree `@linearbits/sdk` platform modules under `src/modules/<domain>/<id>/module.ts`,
 * plus externally installed `@linearbits/sdk` extension packs discovered via
 * `DISCOVERED_EXTENSION_PACKS`.
 */
const manifests = import.meta.glob<ModuleManifest>(
  ['../../modules/*/*/module.ts', '!../../modules/*/_*/module.ts'],
  { eager: true },
);

export function inTreePlatformModuleEntries(
  modules: Readonly<Record<string, ModuleManifest>>,
): readonly PlatformModule[] {
  return Object.entries(modules).flatMap(([source, mod]) => {
    const folder = source.split('/').at(-2) ?? '';
    if (folder.startsWith('_')) return [];
    const label = source.replace(/^(?:\.\.\/)+/, 'src/');
    if (!mod?.default) {
      throw new Error(`${label}: default-export defineModule(...)`);
    }
    if (mod.default.id !== folder) {
      throw new Error(`${label}: module id "${mod.default.id}" must match its folder "${folder}"`);
    }
    const { ok, errors } = validateModule(mod.default);
    if (!ok) {
      throw new Error(`${label}: invalid module manifest:\n- ${errors.join('\n- ')}`);
    }
    return [mod.default];
  });
}

export const inTreeNativeModules: readonly PlatformModule[] =
  inTreePlatformModuleEntries(manifests);
const inTreeIds = new Set(inTreeNativeModules.map((mod) => mod.id));

export const inTreePlatformModules: readonly PlatformModule[] = [
  ...inTreeNativeModules,
  ...installedExtensionModules
    .filter(({ module }) => !inTreeIds.has(module.id))
    .map(({ module }) => module),
];
