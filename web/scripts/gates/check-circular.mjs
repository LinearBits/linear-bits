#!/usr/bin/env node
import madge from 'madge';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCircularGate } from '@linearbits/arch-tools/circular';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const WORKSPACE_PACKAGES = [
  {
    dir: resolve(ROOT, '..', 'packages', 'design', 'src'),
    label: '@linearbits/design',
  },
  {
    dir: resolve(ROOT, '..', 'packages', 'shared', 'src'),
    label: '@linearbits/shared',
  },
  {
    dir: resolve(ROOT, '..', 'packages', 'realtime', 'src'),
    label: '@linearbits/realtime',
  },
  {
    dir: resolve(ROOT, '..', 'packages', 'sdk', 'src'),
    label: '@linearbits/sdk',
  },
];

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
