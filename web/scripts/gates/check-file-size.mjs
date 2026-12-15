#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ok = runFileSizeGate({
    srcDir: resolve(dirname(fileURLToPath(import.meta.url)), '../../src'),
    ratchet: FILE_SIZE_RATCHET,
    maxLines: MAX_PRODUCTION_FILE_LINES,
    ratchetFileLabel: 'fileSizeRatchet.mjs',
    argv: process.argv,
  });
  if (!ok) process.exit(1);
}
