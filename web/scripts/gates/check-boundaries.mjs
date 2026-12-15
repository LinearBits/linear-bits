#!/usr/bin/env node
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBoundariesGate } from '@linearbits/arch-tools/boundaries';
import * as layersConfig from '../lib/layers.mjs';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../../src');
const KNOWN_VIOLATIONS = new Set([]);

runBoundariesGate({
  srcDir: SRC,
  layersConfig,
  appEntryImporter: 'shell/routing/pages/AdminEntryRoute.tsx',
  knownViolations: KNOWN_VIOLATIONS,
  argv: process.argv,
});
