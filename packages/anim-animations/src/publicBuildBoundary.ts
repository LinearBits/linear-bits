import ts from 'typescript';
import type { Plugin } from 'vite';

const PLUGIN_FIELDS = new Set([
  'code',
  'extraCode',
  'runnerCases',
  'quiz',
  'codePieces',
  'tabs',
  'wires',
]);
const SIMULATOR_FIELDS = new Set(['practice', 'runnerCases']);
/**
 * These sources are consumed from the in-repo package
 * (`packages/anim-animations/src/...`) and from a node_modules install
 * (`node_modules/@linear-anim/animations/src/...`). Matching only one layout
 * turns this boundary off and paid plugin fields reach the browser bundle.
 */
const ANIMATION_SOURCE = /\/(?:anim-animations|@linear-anim\/animations|packages\/animations)\/src\//;

function propertyName(node: ts.ObjectLiteralElementLike): string | null {
  if (!('name' in node) || !node.name) return null;
  if (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) return node.name.text;
  return null;
}

function callName(node: ts.CallExpression): string | null {
  const expression = node.expression;
  if (ts.isIdentifier(expression)) return expression.text;
  return ts.isPropertyAccessExpression(expression) ? expression.name.text : null;
}

function stripObject(
  factory: ts.NodeFactory,
  source: ts.SourceFile,
  node: ts.ObjectLiteralExpression,
  fields: ReadonlySet<string>,
): ts.ObjectLiteralExpression {
  return factory.updateObjectLiteralExpression(
    node,
    node.properties.filter((property) => {
      const name = propertyName(property);
      if (name && fields.has(name)) return false;
      if (!ts.isSpreadAssignment(property)) return true;
      const spread = property.expression.getText(source);
      return !Array.from(fields).some((field) => new RegExp(`\\b${field}\\b`).test(spread));
    }),
  );
}

/**
 * Production-only compiler boundary for browser animation modules.
 *
 * Authoring modules intentionally retain their complete solutions and runner
 * fixtures for generators and certification. Public builds erase those fields
 * before Rollup sees the graph, so dead source constants and practice imports
 * cannot land in emitted JavaScript.
 */
export function publicAnimationContentBoundary(): Plugin {
  return {
    name: 'linear-animation-public-content-boundary',
    enforce: 'pre',
    apply: 'build',
    transform(code, rawId) {
      const id = rawId.split('?', 1)[0]?.replace(/\\/g, '/') ?? '';
      if (!ANIMATION_SOURCE.test(id) || !/\.[cm]?[jt]sx?$/.test(id)) return null;
      if (id.endsWith('/publicBuildBoundary.ts')) return null;

      const kind = id.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
      const source = ts.createSourceFile(id, code, ts.ScriptTarget.Latest, true, kind);
      const result = ts.transform(source, [
        (context) => {
          const { factory } = context;
          const visit: ts.Visitor = (node) => {
            if (ts.isCallExpression(node) && callName(node) === 'wireTeachingStack') {
              return factory.createObjectLiteralExpression();
            }

            if (ts.isCallExpression(node) && callName(node) === 'definePlugin') {
              const args = node.arguments.map((argument, index) =>
                index === 0 && ts.isObjectLiteralExpression(argument)
                  ? stripObject(factory, source, argument, PLUGIN_FIELDS)
                  : argument,
              );
              return ts.visitEachChild(factory.updateCallExpression(
                node,
                node.expression,
                node.typeArguments,
                args,
              ), visit, context);
            }

            if (
              ts.isVariableDeclaration(node) &&
              ts.isIdentifier(node.name) &&
              node.name.text === 'simulator' &&
              node.initializer &&
              ts.isObjectLiteralExpression(node.initializer)
            ) {
              return ts.visitEachChild(
                factory.updateVariableDeclaration(
                  node,
                  node.name,
                  node.exclamationToken,
                  node.type,
                  stripObject(factory, source, node.initializer, SIMULATOR_FIELDS),
                ),
                visit,
                context,
              );
            }

            return ts.visitEachChild(node, visit, context);
          };
          return (node) => ts.visitNode(node, visit) as ts.SourceFile;
        },
      ]);
      const output = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed }).printFile(
        result.transformed[0] as ts.SourceFile,
      );
      result.dispose();
      return { code: output, map: null };
    },
  };
}
