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
  const hostModule = (specifier, from) => {
    const target = ts.resolveModuleName(specifier, from, options, ts.sys, cache).resolvedModule
      ?.resolvedFileName;
    return target?.startsWith(`${resolve(root, 'src')}/`) ? target : null;
  };
  const addConsumer = (target, name) => {
    const names = consumers.get(target) ?? new Set();
    if (names.has(name)) return false;
    names.add(name);
    consumers.set(target, names);
    return true;
  };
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
          const target = hostModule(node.arguments[0].text, path);
          if (target) addConsumer(target, '*');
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
  followReExports(consumers, hostModule, addConsumer);
  return { consumers, dependencies };
}

// A sibling often reads host code through a seam (`src/shell/*Seam.ts`) that only
// passes names along, so what it uses from the seam is used in the file behind it.
function followReExports(consumers, hostModule, addConsumer) {
  const links = new Map();
  const queue = [...consumers].flatMap(([path, names]) => [...names].map((name) => [path, name]));
  while (queue.length) {
    const [path, name] = queue.pop();
    if (!links.has(path)) links.set(path, reExportsOf(path, hostModule));
    for (const link of links.get(path)) {
      if (link.exported !== '*' && name !== '*' && link.exported !== name) continue;
      const source = link.exported === '*' ? name : link.source;
      if (addConsumer(link.target, source)) queue.push([link.target, source]);
    }
  }
}

function reExportsOf(path, hostModule) {
  const source = ts.createSourceFile(
    path,
    readFileSync(path, 'utf8'),
    ts.ScriptTarget.Latest,
    false,
  );
  const imported = new Map();
  const found = [];
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings)) continue;
    const target = hostModule(statement.moduleSpecifier.text, path);
    if (!target) continue;
    for (const { name, propertyName } of bindings.elements)
      imported.set(name.text, { target, source: (propertyName ?? name).text });
  }
  for (const statement of source.statements) {
    if (!ts.isExportDeclaration(statement)) continue;
    const target = statement.moduleSpecifier && hostModule(statement.moduleSpecifier.text, path);
    if (statement.moduleSpecifier && !target) continue;
    const clause = statement.exportClause;
    if (!clause) found.push({ exported: '*', target });
    else if (ts.isNamespaceExport(clause))
      found.push({ exported: clause.name.text, target, source: '*' });
    else
      for (const { name, propertyName } of clause.elements) {
        const local = (propertyName ?? name).text;
        if (target) found.push({ exported: name.text, target, source: local });
        else if (imported.has(local)) found.push({ exported: name.text, ...imported.get(local) });
      }
  }
  return found;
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
