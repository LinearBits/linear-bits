import { modulesOf, type PlatformModule } from '@linearbits/sdk';
import { DISCOVERED_EXTENSION_PACKS } from '@/lib/_generated/discoveredExtensionPacks';

/** A platform module contributed by an installed npm extension package. */
export interface InstalledPlatformModule {
  readonly source: string;
  readonly module: PlatformModule;
}

export function normalizePackModules(
  modules: Readonly<Record<string, { default: unknown }>>,
): InstalledPlatformModule[] {
  return Object.entries(modules).flatMap(([path, entry]) => {
    const folder = path.split('/').at(-2) ?? '';
    if (folder.startsWith('_')) return [];
    const source = path.replace(/^(?:\.\.\/)+/, 'src/');
    const value = entry.default as { id?: unknown } | undefined;
    if (value && typeof value.id === 'string' && value.id !== folder) {
      throw new Error(
        `${source}: module id "${String(value.id)}" must match its folder "${folder}"`,
      );
    }
    return modulesOf(entry.default, source).map((module) => ({ source, module }));
  });
}

export const installedExtensionModules: readonly InstalledPlatformModule[] = [
  ...DISCOVERED_EXTENSION_PACKS.flatMap(({ source, modules }) =>
    modules.map((module) => ({ source, module })),
  ),
];
