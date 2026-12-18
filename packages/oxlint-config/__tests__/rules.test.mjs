import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const plugin = require('../plugin.cjs');

test('plugin exposes all four LinearBits domain rules', () => {
  assert.deepEqual(Object.keys(plugin.rules).sort(), [
    'lucide-icon-imports',
    'no-await-before-copy-to-clipboard',
    'no-re-export-all',
    'require-explicit-tabindex',
  ]);
});

test('no-re-export-all reports value export * but ignores export type *', () => {
  const reports = [];
  const visitor = plugin.rules['no-re-export-all'].create({
    report: (info) => reports.push(info.messageId),
  });
  visitor.ExportAllDeclaration({ exportKind: 'type' });
  visitor.ExportAllDeclaration({ exportKind: 'value' });
  assert.deepEqual(reports, ['avoidReExportAll']);
});

test('lucide-icon-imports accepts *Icon and flags bare icon names', () => {
  const reports = [];
  const visitor = plugin.rules['lucide-icon-imports'].create({
    report: (info) => reports.push(info.node.imported.name),
  });
  visitor.ImportDeclaration({
    source: { value: 'lucide-react' },
    importKind: 'value',
    specifiers: [
      { type: 'ImportSpecifier', importKind: 'value', imported: { name: 'CheckIcon' } },
      { type: 'ImportSpecifier', importKind: 'value', imported: { name: 'Check' } },
      { type: 'ImportSpecifier', importKind: 'value', imported: { name: 'createLucideIcon' } },
    ],
  });
  assert.deepEqual(reports, ['Check']);
});

test('require-explicit-tabindex flags raw button without tabIndex', () => {
  const reports = [];
  const visitor = plugin.rules['require-explicit-tabindex'].create({
    report: () => reports.push('missing'),
  });
  visitor.JSXOpeningElement({
    name: { type: 'JSXIdentifier', name: 'button' },
    attributes: [],
  });
  visitor.JSXOpeningElement({
    name: { type: 'JSXIdentifier', name: 'button' },
    attributes: [{ type: 'JSXAttribute', name: { type: 'JSXIdentifier', name: 'tabIndex' } }],
  });
  assert.equal(reports.length, 1);
});

test('no-await-before-copy-to-clipboard flags clipboard writes after await', () => {
  const reports = [];
  const visitor = plugin.rules['no-await-before-copy-to-clipboard'].create({
    report: (info) => reports.push(info.messageId),
  });
  const fnNode = { type: 'ArrowFunctionExpression', async: true, parent: null };
  const awaitNode = { type: 'AwaitExpression', range: [10, 20], parent: fnNode };
  const callNode = {
    type: 'CallExpression',
    callee: { type: 'Identifier', name: 'copyToClipboard' },
    range: [25, 45],
    parent: fnNode,
  };
  visitor.ArrowFunctionExpression(fnNode);
  visitor.AwaitExpression(awaitNode);
  visitor['CallExpression:exit'](callNode);
  assert.deepEqual(reports, ['noAwaitBeforeCopy']);
});
