#!/usr/bin/env node
/**
 * Keeps drop-in platform modules under `src/modules/<domain>/<id>/` isolated from
 * sibling modules, and keeps pure `@linearbits/sdk` modules decoupled from app internals.
 */
import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALLOWED_TEST_PACKAGES,
  extensionImportViolations as baseExtensionImportViolations,
  importSpecifiers,
  runExtensionIsolationGate,
} from '@linearbits/arch-tools/extension-isolation';

const frontendRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const MODULES_DIR = join(frontendRoot, 'src', 'modules');
export const EXTENSIONS_DIR = MODULES_DIR;

export const ALLOWED_PACKAGES = ['@linearbits/sdk', 'react', 'lucide-react'];
export { ALLOWED_TEST_PACKAGES, importSpecifiers };

export function extensionImportViolations(root = MODULES_DIR) {
  const scanningUnifiedModules = resolve(root) === resolve(MODULES_DIR);
  return baseExtensionImportViolations(root, {
    allowedPackages: ALLOWED_PACKAGES,
    allowedTestPackages: ALLOWED_TEST_PACKAGES,
    excludedModules: [],
    checkPureSdk: scanningUnifiedModules,
  });
}

if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  runExtensionIsolationGate({
    root: MODULES_DIR,
    allowedPackages: ALLOWED_PACKAGES,
    allowedTestPackages: ALLOWED_TEST_PACKAGES,
    excludedModules: [],
    checkPureSdk: true,
  });
}
