/**
 * A detached build resolves `@memory/*` and `@memory-platform/*` to the stubs
 * in `unavailableMemoryLanguage/`. Nothing builds that profile on every change,
 * so this keeps the stubs honest: every module Learn imports from the suite has
 * a stub, and every suite export Learn names is exported by its stub too.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const WEB = resolve(__dirname, '../../..');
const STUBS = join(WEB, 'src/lib/memory/unavailableMemoryLanguage');
const SUITE = resolve(WEB, '../../linear-memory-language-oss/web');
const MOUNTS: Record<string, string> = {
  '@memory': join(SUITE, 'apps/memory-language'),
  '@memory-platform': join(SUITE, 'memoryPlatform'),
};
const EXTENSIONS = ['.tsx', '.ts'];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

function withExtension(base: string): string | undefined {
  return EXTENSIONS.map((extension) => `${base}${extension}`).find((file) => existsSync(file));
}

function exportedNames(source: string): Set<string> {
  const names = new Set<string>();
  const declaration =
    /^export\s+(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|type|interface|enum)\s+([A-Za-z_$][\w$]*)/gm;
  for (const match of source.matchAll(declaration)) names.add(match[1]!);
  for (const match of source.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm)) {
    for (const part of match[1]!.split(',')) {
      const name = part
        .trim()
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)
        .pop()
        ?.trim();
      if (name) names.add(name);
    }
  }
  return names;
}

const hostSources = files(join(WEB, 'src'))
  .filter((file) => /\.tsx?$/.test(file) && !file.startsWith(STUBS))
  .filter((file) => !/\.test\.tsx?$/.test(file))
  .map((file) => readFileSync(file, 'utf8'));
const hostText = hostSources.join('\n');
const specifiers = [
  ...new Set(
    [...hostText.matchAll(/['"](@memory(?:-platform)?)\/([^'"]+)['"]/g)].map(
      (match) => `${match[1]}/${match[2]}`,
    ),
  ),
].sort();

describe('the detached Memory Language stubs', () => {
  it('stub every suite module Learn imports', () => {
    expect(specifiers.length).toBeGreaterThan(0);
    const missing = specifiers.filter(
      (specifier) => !withExtension(join(STUBS, specifier.replace(/^@memory(?:-platform)?\//, ''))),
    );
    expect(missing).toEqual([]);
  });

  it.skipIf(!existsSync(SUITE))(
    'export every suite name Learn uses, and nothing the suite lacks',
    () => {
      const drift: string[] = [];
      for (const specifier of specifiers) {
        const [alias, ...rest] = specifier.split('/');
        const path = rest.join('/');
        const suiteFile = withExtension(join(MOUNTS[alias!]!, path));
        const stubFile = withExtension(join(STUBS, path))!;
        if (!suiteFile) {
          drift.push(`${specifier}: the suite has no such module`);
          continue;
        }
        const suite = exportedNames(readFileSync(suiteFile, 'utf8'));
        const stub = exportedNames(readFileSync(stubFile, 'utf8'));
        const label = relative(WEB, stubFile);
        for (const name of suite) {
          if (!stub.has(name) && new RegExp(`\\b${name}\\b`).test(hostText)) {
            drift.push(`${label}: Learn uses ${name}, which the stub does not export`);
          }
        }
        for (const name of stub) {
          if (!suite.has(name)) drift.push(`${label}: exports ${name}, which the suite does not`);
        }
      }
      expect(drift).toEqual([]);
    },
  );
});
