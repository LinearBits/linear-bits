#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  measureSliceEdgeFileCounts,
  runSliceCyclesGate,
} from '@linearbits/arch-tools/slice-cycles';
import * as layersConfig from '../lib/layers.mjs';

export { measureSliceEdgeFileCounts, runSliceCyclesGate };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ok = runSliceCyclesGate({
    srcDir: resolve(dirname(fileURLToPath(import.meta.url)), '../../src'),
    layersConfig,
    layersHint: 'layers.mjs',
    argv: process.argv,
  });
  if (!ok) process.exit(1);
}
