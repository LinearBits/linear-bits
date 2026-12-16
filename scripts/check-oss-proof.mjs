#!/usr/bin/env node
/**
 * Verify open-source readiness invariants on either the live checkout or a
 * history-free `make source-export` extraction (`--source-export`).
 */
import { existsSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
// A fresh source export runs this check before npm links the workspaces.
import {
  checkOssProof as baseCheckOssProof,
  EXCLUDED_EXPORT_PATHS,
  REQUIRED_OSS_FILES as baseRequiredFiles,
  runOssProofCli,
} from '../packages/arch-tools/src/oss/check-oss-proof.mjs';
import { assertPublicReportMigrations, REQUIRED_SOURCE_TERMS } from './prepare-source-export.mjs';

const defaultRoot = resolve(fileURLToPath(import.meta.url), '../..');
const SOURCE_CODE_ROOTS = [
  'web/src',
  'packages/sdk/src',
  'packages/anim-runtime/src',
  'packages/anim-animations/src',
  'backend/cmd',
  'backend/internal',
  'linear-services/hocuspocus',
];

export { EXCLUDED_EXPORT_PATHS };
export const REQUIRED_OSS_FILES = [...new Set([...baseRequiredFiles, ...REQUIRED_SOURCE_TERMS])];

export function checkOssProof(root, { sourceExport = false } = {}) {
  return baseCheckOssProof(root, {
    sourceExport,
    assertPublicReportMigrations,
    requiredFiles: REQUIRED_OSS_FILES,
    excludedPaths: EXCLUDED_EXPORT_PATHS,
    sourceRoots: SOURCE_CODE_ROOTS,
  });
}

if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  runOssProofCli({
    defaultRoot,
    assertPublicReportMigrations,
    requiredFiles: REQUIRED_OSS_FILES,
    excludedPaths: EXCLUDED_EXPORT_PATHS,
    sourceRoots: SOURCE_CODE_ROOTS,
  });
}
