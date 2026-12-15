import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { walkFiles } from '@linearbits/arch-tools/walkFiles';

// Knip does not analyze files outside its package workspace. Resolve the real
// extracted-source imports with the same aliases as the application compiler.
export function collectExternalImportInventory({ root, sourceRoots, configPath }) {
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error)
    throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));
  const { options, errors } = ts.convertCompilerOptionsFromJson(
    config.config.compilerOptions,
    root,
  );
  if (errors.length)
    throw new Error(
      errors.map((error) => ts.flattenDiagnosticMessageText(error.messageText, '\n')).join('\n'),
    );
  const consumers = new Map();
  const dependencies = new Set();
  const addDependency = (specifier) => {
    if (
      !specifier.startsWith('.') &&
      !specifier.startsWith('/') &&
      !specifier.startsWith('node:')
    ) {
      dependencies.add(
        specifier
          .split('/')
          .slice(0, specifier.startsWith('@') ? 2 : 1)
          .join('/'),
      );
    }
  };
  const cache = ts.createModuleResolutionCache(root, (path) => path, options);
  for (const sourceRoot of sourceRoots) {
    if (!existsSync(sourceRoot)) continue;
    for (const path of walkFiles(sourceRoot, (_, name) => /\.(?:[cm]?[jt]sx?|css)$/.test(name))) {
      const text = readFileSync(path, 'utf8');
      if (path.endsWith('.css')) {
        for (const match of text.matchAll(/(?:url\(\s*|@import\s*)['"]([^'"]+)['"]/g))
          addDependency(match[1]);
        continue;
      }
      const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
      const references = new Set();
      function collectReferences(node) {
        if (ts.isImportDeclaration(node)) return;
        if (
          ts.isCallExpression(node) &&
          (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
            (ts.isIdentifier(node.expression) && node.expression.text === 'require')) &&
          node.arguments[0] &&
          ts.isStringLiteral(node.arguments[0])
        ) {
          addDependency(node.arguments[0].text);
        }
        if (
          ts.isExportDeclaration(node) &&
          node.moduleSpecifier &&
          ts.isStringLiteral(node.moduleSpecifier)
        ) {
          addDependency(node.moduleSpecifier.text);
        }
        if (ts.isIdentifier(node)) references.add(node.text);
        ts.forEachChild(node, collectReferences);
      }
      collectReferences(source);
      for (const statement of source.statements) {
        if (
          ts.isExportDeclaration(statement) &&
          statement.moduleSpecifier &&
          ts.isStringLiteral(statement.moduleSpecifier)
        ) {
          addDependency(statement.moduleSpecifier.text);
          const target = ts.resolveModuleName(
            statement.moduleSpecifier.text,
            path,
            options,
            ts.sys,
            cache,
          ).resolvedModule?.resolvedFileName;
          if (!target?.startsWith(`${resolve(root, 'src')}/`)) continue;
          const names = consumers.get(target) ?? new Set();
          if (!statement.exportClause) {
            names.add('*');
          } else if (ts.isNamedExports(statement.exportClause)) {
            for (const element of statement.exportClause.elements) {
              names.add((element.propertyName ?? element.name).text);
            }
          }
          if (names.size) consumers.set(target, names);
          continue;
        }
        if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
          continue;
        addDependency(statement.moduleSpecifier.text);
        const clause = statement.importClause;
        if (!clause) continue;
        const target = ts.resolveModuleName(
          statement.moduleSpecifier.text,
          path,
          options,
          ts.sys,
          cache,
        ).resolvedModule?.resolvedFileName;
        if (!target?.startsWith(`${resolve(root, 'src')}/`)) continue;
        const names = consumers.get(target) ?? new Set();
        if (clause.name && references.has(clause.name.text)) names.add('default');
        if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) {
          if (references.has(clause.namedBindings.name.text)) names.add('*');
        }
        if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
          for (const binding of clause.namedBindings.elements) {
            if (references.has(binding.name.text))
              names.add((binding.propertyName ?? binding.name).text);
          }
        }
        if (names.size) consumers.set(target, names);
      }
    }
  }
  return { consumers, dependencies };
}

export function collectExternalExportConsumers(options) {
  return collectExternalImportInventory(options).consumers;
}

export function countUnusedExports(issues, consumers, root) {
  const counts = { exports: 0, types: 0 };
  for (const issue of issues) {
    const imported = consumers.get(resolve(root, issue.file));
    for (const kind of ['exports', 'types']) {
      counts[kind] += (issue[kind] ?? []).filter(
        (symbol) => !imported?.has(symbol.name) && !imported?.has('*'),
      ).length;
    }
  }
  return counts;
}
