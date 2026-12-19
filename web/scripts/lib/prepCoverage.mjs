import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

function evalLiteralNode(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (node.kind === ts.SyntaxKind.NullKeyword) return null;
  if (
    ts.isPrefixUnaryExpression(node) &&
    node.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(node.operand)
  ) {
    return -Number(node.operand.text);
  }
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(evalLiteralNode);
  if (ts.isObjectLiteralExpression(node)) {
    const out = {};
    for (const prop of node.properties) {
      if (!ts.isPropertyAssignment(prop)) {
        throw new Error(`Unsupported property kind in prep manifest: ${prop.getText()}`);
      }
      const key = ts.isIdentifier(prop.name)
        ? prop.name.text
        : ts.isStringLiteral(prop.name) || ts.isNumericLiteral(prop.name)
          ? prop.name.text
          : (() => {
              throw new Error(`Unsupported property name in prep manifest: ${prop.name.getText()}`);
            })();
      out[key] = evalLiteralNode(prop.initializer);
    }
    return out;
  }
  throw new Error(`Unsupported literal node in prep manifest: ${ts.SyntaxKind[node.kind]}`);
}

export function readPrepManifestEntries(manifestPath) {
  const raw = readFileSync(manifestPath, 'utf8');
  const sourceFile = ts.createSourceFile(manifestPath, raw, ts.ScriptTarget.Latest, true);
  for (const stmt of sourceFile.statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const decl of stmt.declarationList.declarations) {
      if (ts.isIdentifier(decl.name) && decl.name.text === 'PREP_DATA' && decl.initializer) {
        const parsed = evalLiteralNode(decl.initializer);
        if (!Array.isArray(parsed))
          throw new Error(`Prep manifest is not an array: ${manifestPath}`);
        return parsed;
      }
    }
  }
  throw new Error(`Could not parse ${manifestPath}`);
}

export function readPrepManifestIds(manifestPath) {
  const parsed = readPrepManifestEntries(manifestPath);

  const seen = new Set();
  const ids = [];
  for (const entry of parsed) {
    const id = typeof entry?.id === 'string' ? entry.id.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

export function readPrepSimulatorSources(simDir) {
  return readdirSync(simDir)
    .sort()
    .filter((name) => name.endsWith('.tsx'))
    .map((name) => ({
      name,
      source: readFileSync(join(simDir, name), 'utf8'),
    }));
}

export function simulatorManifestId(source) {
  const match = source.match(/manifestId\s*=\s*['"]([^'"]+)['"]/);
  return match?.[1]?.trim() || null;
}

export function prepPracticeQuizSource(source) {
  const wired = /practice:\s*\{\s*quiz:\s*practiceQuiz(?:\s+as\s+QuizQuestion\[\])?\s*\}/;
  if (!wired.test(source)) return null;
  if (
    /import\s+practiceQuiz\s+from\s+['"]@linearbits\/course-[^/'"]+\/problem-quizzes\/[^'"]+['"]/.test(
      source,
    )
  ) {
    return 'course-pack';
  }
  return /const practiceQuiz\s*:/.test(source) ? 'inline' : null;
}

export function collectPrepSimulatorIds(simDir, predicate = () => true) {
  const ids = new Set();
  for (const { name, source } of readPrepSimulatorSources(simDir)) {
    const id = simulatorManifestId(source);
    if (id && predicate(source, id, name)) ids.add(id);
  }
  return ids;
}

export function missingPrepIds(ids, coveredIds) {
  return ids.filter((id) => !coveredIds.has(id));
}
