#!/usr/bin/env node
import madge from 'madge';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCircularGate } from '@linearbits/arch-tools/circular';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const WORKSPACE_PACKAGES = [
  ...[
    'design',
    'shared',
    'realtime',
    'sdk',
    'block-editor',
    'code-puzzle',
    'draft-editor',
    'recording-tools',
    'rooms-3d',
    'typealong',
  ].map((name) => ['packages', name, `@linearbits/${name}`]),
  ...['animation-hub', 'course-workbench', 'study-journal'].map((name) => [
    'extensions',
    name,
    `@linearbits/ext-${name}`,
  ]),
].map(([group, name, label]) => ({ dir: resolve(ROOT, '..', group, name, 'src'), label }));

const ANIM_PACKAGES = {
  runtime: 'anim-runtime',
  animations: 'anim-animations',
};

await runCircularGate({
  madge,
  rootDir: ROOT,
  maxCycles: 0,
  workspacePackages: WORKSPACE_PACKAGES,
  animPackages: ANIM_PACKAGES,
});
