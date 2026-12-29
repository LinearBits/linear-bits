#!/usr/bin/env node
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  evaluateFileSizeRatchet,
  isExcludedFromFileSizeRatchet,
  measureProductionFileLines,
  runFileSizeGate,
} from '@linearbits/arch-tools/file-size';
import { FILE_SIZE_RATCHET, MAX_PRODUCTION_FILE_LINES } from '../lib/fileSizeRatchet.mjs';

export {
  evaluateFileSizeRatchet,
  isExcludedFromFileSizeRatchet,
  measureProductionFileLines,
  runFileSizeGate,
};

export function workspacePackageSrcDirs(repoRoot) {
  const packagesDir = join(repoRoot, 'packages');
  if (!existsSync(packagesDir)) return [];
  const dirs = [];
  for (const name of readdirSync(packagesDir).sort()) {
    const srcDir = join(packagesDir, name, 'src');
    if (existsSync(srcDir) && statSync(srcDir).isDirectory()) {
      dirs.push({ dir: srcDir, prefix: `packages/${name}/src/` });
    }
  }
  return dirs;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const here = dirname(fileURLToPath(import.meta.url));
  const repoRoot = resolve(here, '../../..');
  const ok = runFileSizeGate({
    srcDir: resolve(here, '../../src'),
    extraDirs: workspacePackageSrcDirs(repoRoot),
    ratchet: FILE_SIZE_RATCHET,
    maxLines: MAX_PRODUCTION_FILE_LINES,
    ratchetFileLabel: 'fileSizeRatchet.mjs',
    argv: process.argv,
  });
  if (!ok) process.exit(1);
}
