#!/usr/bin/env node
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runDeadCssGate } from '@linearbits/arch-tools/dead-css';
import { resolveSiblingSuites } from '../lib/siblingSuites.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

const VENDOR_PREFIXES = [
  'cm-',
  'react-flow__',
  'xy',
  'ProseMirror',
  'DraftEditor-',
  'tc-',
  'embed-tool__',
  'viz-rail',
  'viz-stat',
  'viz-subsection',
  'viz-tree',
  'viz-value-flash',
  'team-',
  'lucide-',
  'cdx-',
  'ce-',
  'dfx-',
  'pro-lock-',
  'reassemble-',
  'assembled-',
  'tray-',
  'draggable-tray-piece',
  'asm-confetti',
  'hud-chip',
  'hint-line',
  'cheat-row',
  'mistakes-pill',
  'placed-enter',
  'progress-count',
  'shake-wrong',
];

const DEAD_CLASS_BASELINE = {};

runDeadCssGate({
  rootDir: ROOT,
  srcDir: join(ROOT, 'src'),
  packagesDir: join(ROOT, '../packages'),
  externalSourceGroups: [
    ['../packages/design/src', '../node_modules/@linearbits/design/dist'],
    ['../packages/shared/src', '../node_modules/@linearbits/shared/dist'],
    ['../packages/sdk/src', '../node_modules/@linearbits/sdk/dist'],
    ...resolveSiblingSuites(ROOT).flatMap((suite) =>
      suite.graphDirs.map((directory) => [relative(ROOT, directory)]),
    ),
  ],
  vendorPrefixes: VENDOR_PREFIXES,
  deadClassBaseline: DEAD_CLASS_BASELINE,
  argv: process.argv,
});
