import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { curatedPlugins } from '..';
import { importedPlugins } from '.';
import { ALTERNATIVE_APPROACHES } from './alternativeApproaches';
import { prepPlugins } from './prep';

const allProblemPlugins = [...curatedPlugins, ...importedPlugins, ...prepPlugins];
const javac = [
  'javac',
  ...(process.env.JAVA_HOME ? [join(process.env.JAVA_HOME, 'bin', 'javac')] : []),
  '/opt/homebrew/opt/openjdk/bin/javac',
].find((command) => {
  try {
    execFileSync(command, ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
});

describe('supported language ports', () => {
  it('preserves multiple distinct alternatives for a problem', () => {
    expect(Object.values(ALTERNATIVE_APPROACHES).some((approaches) => approaches.length > 1)).toBe(
      true,
    );
  });

  it('gives every catalog problem at least one named alternate method', () => {
    const missing = allProblemPlugins
      .filter((plugin) => !ALTERNATIVE_APPROACHES[plugin.meta.id]?.length)
      .map((plugin) => plugin.meta.id);
    expect(missing).toEqual([]);
  });

  it('gives every problem Go, Java, and Python code', () => {
    const missing = allProblemPlugins.flatMap((plugin) => {
      const languages = new Set([
        plugin.code?.lang?.toLowerCase(),
        ...(plugin.extraCode ?? []).map((file) => file.lang?.toLowerCase()),
      ]);
      return languages.has('go') && languages.has('python') && languages.has('java')
        ? []
        : [plugin.meta.id];
    });
    expect(missing).toEqual([]);
  });

  it('marks runnable methods explicitly and keeps support files out of the picker', () => {
    const invalid = allProblemPlugins.flatMap((plugin) => {
      const variants = [plugin.code, ...(plugin.extraCode ?? [])].filter(Boolean);
      const primary = variants.filter((variant) => variant?.role === 'primary');
      const malformedAlternatives = variants.filter(
        (variant) =>
          variant?.role === 'alternative' && (!variant.approachId || !variant.approachLabel),
      );
      const visibleSupport = variants.filter(
        (variant) => variant?.role === 'support' && variant.approachId,
      );
      return primary.length > 0 && malformedAlternatives.length === 0 && visibleSupport.length === 0
        ? []
        : [plugin.meta.id];
    });
    expect(invalid).toEqual([]);
  });

  it('exposes every fully ported alternate method in Go, Python, and Java', () => {
    const pluginById = new Map(allProblemPlugins.map((plugin) => [plugin.meta.id, plugin]));
    const incomplete = Object.entries(ALTERNATIVE_APPROACHES).flatMap(([problemId, approaches]) =>
      approaches.flatMap((approach) => {
        const languages = new Set(
          [pluginById.get(problemId)?.code, ...(pluginById.get(problemId)?.extraCode ?? [])]
            .filter((variant) => variant?.approachId === approach.id)
            .map((variant) => variant?.lang?.toLowerCase()),
        );
        return languages.has('go') && languages.has('python') && languages.has('java')
          ? []
          : [`${problemId}:${approach.id}`];
      }),
    );
    expect(incomplete).toEqual([]);
  });

  it('keeps each named alternate distinct from its primary implementation', () => {
    const pluginById = new Map(allProblemPlugins.map((plugin) => [plugin.meta.id, plugin]));
    const duplicates = Object.entries(ALTERNATIVE_APPROACHES).flatMap(([problemId, approaches]) => {
      const variants = [
        pluginById.get(problemId)?.code,
        ...(pluginById.get(problemId)?.extraCode ?? []),
      ].filter(Boolean);
      return approaches.flatMap((approach) =>
        variants
          .filter((variant) => variant?.approachId === approach.id)
          .flatMap((variant) => {
            const primary = variants.find(
              (candidate) =>
                candidate?.role === 'primary' &&
                candidate.lang?.toLowerCase() === variant?.lang?.toLowerCase(),
            );
            return primary?.text.trim() === variant?.text.trim()
              ? [`${problemId}:${approach.id}:${variant?.lang}`]
              : [];
          }),
      );
    });
    expect(duplicates).toEqual([]);
  });

  it('registers every curated Go alternate as a named cross-language method', () => {
    const pluginById = new Map(allProblemPlugins.map((plugin) => [plugin.meta.id, plugin]));
    const missing = Object.entries(ALTERNATIVE_APPROACHES).flatMap(([problemId, approaches]) =>
      approaches.flatMap((approach) => {
        const goVariant = [
          pluginById.get(problemId)?.code,
          ...(pluginById.get(problemId)?.extraCode ?? []),
        ].some(
          (variant) =>
            variant?.lang?.toLowerCase() === 'go' &&
            variant.file === `variants/${approach.goFile}` &&
            variant.approachId === approach.id,
        );
        return goVariant ? [] : [`${problemId}:${approach.id}`];
      }),
    );
    expect(missing).toEqual([]);
  });

  it('uses authored Go source for matching stable manifest files', () => {
    const pluginById = new Map(allProblemPlugins.map((plugin) => [plugin.meta.id, plugin]));
    const stale = Object.entries(ALTERNATIVE_APPROACHES).flatMap(([problemId, approaches]) =>
      approaches.flatMap((approach) => {
        if (!approach.go) return [];
        const exposed = pluginById
          .get(problemId)
          ?.extraCode?.find(
            (variant) =>
              variant.lang?.toLowerCase() === 'go' &&
              variant.file === `variants/${approach.goFile}` &&
              variant.approachId === approach.id,
          );
        return exposed?.text === approach.go ? [] : [`${problemId}:${approach.id}`];
      }),
    );
    expect(stale).toEqual([]);
  });

  it('parses every Go source with gofmt', () => {
    const directory = mkdtempSync(join(tmpdir(), 'linear-go-language-ports-'));
    try {
      const goFiles: string[] = [];
      allProblemPlugins.forEach((plugin, pluginIndex) => {
        [plugin.code, ...(plugin.extraCode ?? [])].forEach((variant, variantIndex) => {
          if (variant?.lang?.toLowerCase() !== 'go') return;
          const source = /^\s*package\s+\w+/m.test(variant.text)
            ? variant.text
            : `package main\n\n${variant.text}`;
          const goFile = join(directory, `${pluginIndex}-${variantIndex}.go`);
          writeFileSync(goFile, source);
          goFiles.push(goFile);
        });
      });
      execFileSync('gofmt', ['-w', ...goFiles], { stdio: 'ignore' });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('compiles every Python source', () => {
    const directory = mkdtempSync(join(tmpdir(), 'linear-language-ports-'));
    try {
      const pythonFiles: string[] = [];
      allProblemPlugins.forEach((plugin, pluginIndex) => {
        [plugin.code, ...(plugin.extraCode ?? [])].forEach((variant, variantIndex) => {
          if (variant?.lang?.toLowerCase() !== 'python') return;
          const folder = join(directory, `p${pluginIndex}-${variantIndex}`);
          mkdirSync(folder);
          const pythonFile = join(folder, 'solution.py');
          writeFileSync(pythonFile, `${variant.text}\n`);
          pythonFiles.push(pythonFile);
        });
      });
      expect(
        allProblemPlugins.filter((plugin) =>
          [plugin.code, ...(plugin.extraCode ?? [])].some(
            (variant) => variant?.lang?.toLowerCase() === 'python' && variant.role === 'primary',
          ),
        ),
      ).toHaveLength(allProblemPlugins.length);
      execFileSync('python3', ['-m', 'py_compile', ...pythonFiles], { stdio: 'pipe' });
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }, 30_000);

  it.skipIf(!javac)(
    'compiles every Java source',
    () => {
      const directory = mkdtempSync(join(tmpdir(), 'linear-java-language-ports-'));
      try {
        const javaFiles: string[] = [];
        const compactJavaVariants: string[] = [];
        allProblemPlugins.forEach((plugin, pluginIndex) => {
          [plugin.code, ...(plugin.extraCode ?? [])].forEach((variant, variantIndex) => {
            if (variant?.lang?.toLowerCase() !== 'java') return;
            const folder = join(directory, `p${pluginIndex}-${variantIndex}`);
            mkdirSync(folder);
            const hasDeclaredType = /\b(?:class|interface|record|enum)\s+[A-Za-z_$][\w$]*/.test(
              variant.text,
            );
            const source =
              /^\s*package\s+[\w.]+\s*;/m.test(variant.text) || !hasDeclaredType
                ? variant.text
                : `package port${pluginIndex}_${variantIndex};\n\n${variant.text}`;
            const javaFile = join(folder, 'Solution.java');
            writeFileSync(javaFile, `${source}\n`);
            if (hasDeclaredType) javaFiles.push(javaFile);
            else compactJavaVariants.push(`${plugin.meta.id}:${variant.file ?? variantIndex}`);
          });
        });
        expect(compactJavaVariants).toEqual([]);
        expect(
          allProblemPlugins.filter((plugin) =>
            [plugin.code, ...(plugin.extraCode ?? [])].some(
              (variant) => variant?.lang?.toLowerCase() === 'java' && variant.role === 'primary',
            ),
          ),
        ).toHaveLength(allProblemPlugins.length);
        execFileSync(javac!, ['-d', directory, ...javaFiles], { stdio: 'pipe', timeout: 60_000 });
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    },
    90_000,
  );
});
