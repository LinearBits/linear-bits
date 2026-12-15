import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createSourceFile,
  isExportDeclaration,
  isImportDeclaration,
  isStringLiteral,
  ScriptTarget,
} from 'typescript';
import { describe, expect, it } from 'vitest';

const srcRoot = fileURLToPath(new URL('../../', import.meta.url));

function resolveSourceImport(fromFile: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith('@/')) base = resolve(srcRoot, specifier.slice(2));
  else if (specifier.startsWith('.')) base = resolve(dirname(fromFile), specifier);
  else return null;

  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    resolve(base, 'index.ts'),
    resolve(base, 'index.tsx'),
  ]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

function staticSourceImports(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  const parsed = createSourceFile(file, source, ScriptTarget.Latest, true);
  const specifiers: string[] = [];
  for (const statement of parsed.statements) {
    if (isImportDeclaration(statement)) {
      if (statement.importClause?.isTypeOnly || !isStringLiteral(statement.moduleSpecifier))
        continue;
      specifiers.push(statement.moduleSpecifier.text);
    } else if (
      isExportDeclaration(statement) &&
      !statement.isTypeOnly &&
      statement.moduleSpecifier &&
      isStringLiteral(statement.moduleSpecifier)
    ) {
      specifiers.push(statement.moduleSpecifier.text);
    }
  }
  return specifiers;
}

function staticSourceClosure(entries: readonly string[]): Set<string> {
  const closure = new Set<string>();
  const pending = [...entries];
  while (pending.length) {
    const file = pending.pop();
    if (!file || closure.has(file)) continue;
    closure.add(file);
    for (const specifier of staticSourceImports(file)) {
      const imported = resolveSourceImport(file, specifier);
      if (imported && !closure.has(imported)) pending.push(imported);
    }
  }
  return closure;
}

describe('generic Dojo progress isolation', () => {
  it('keeps the problem dialog static bundle graph free of Vim runtime modules', () => {
    const closure = staticSourceClosure([
      resolve(srcRoot, 'surfaces/learning/dojo/problem-arcade/ProblemArcadeDojoPage.tsx'),
      resolve(srcRoot, 'surfaces/learning/dojo/ui/DojoDialogHost.tsx'),
    ]);
    const vimRuntimeModules = [...closure]
      .filter(
        (file) =>
          file.includes('/lib/vim/') ||
          file.includes('/surfaces/learning/dojo/games/vim/') ||
          file.includes('/store/vim/'),
      )
      .map((file) => file.slice(srcRoot.length))
      .sort();

    expect(vimRuntimeModules).toEqual([]);
  });

  it('keeps per-problem arcade boards, levels and engines out of the global routing graph', () => {
    const closure = staticSourceClosure([
      resolve(srcRoot, 'surfaces/learning/dojo/dojoGamePages.ts'),
      resolve(srcRoot, 'surfaces/learning/dojo/ui/DojoDialogHost.tsx'),
      resolve(srcRoot, 'content/dojo/dojoLevelIds.ts'),
      resolve(srcRoot, 'store/dojo/dojoProgressSync.ts'),
    ]);
    // Routing may know WHICH game a problem plays (a constant map) but must never
    // pull a game engine, a level generator, or the arcade page itself.
    const eagerArcadePayloads = [...closure]
      .filter(
        (file) =>
          file.includes('/surfaces/learning/dojo/problem-arcade/instances/') ||
          file.includes('/surfaces/learning/dojo/problem-arcade/levels/') ||
          file.includes('/surfaces/learning/dojo/problem-arcade/ProblemArcadeDojoPage'),
      )
      .map((file) => file.slice(srcRoot.length))
      .sort();

    expect(eagerArcadePayloads).toEqual([]);
  });
});
