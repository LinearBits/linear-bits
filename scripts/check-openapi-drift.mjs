#!/usr/bin/env node
/**
 * Cross-repo API contract & OpenAPI drift verification.
 * Checks:
 *   1. linear-bits `cmd/gen-api-types --check`
 *   2. linear-bits `routeRequirements.ts --check`
 *   3. linear-erp `backend/docs/{routes.json,openapi-metadata.json,swagger/swagger.json}` validity
 *   4. linear-job `scripts/check-sqlc-unused.mjs` (when sibling checkout exists)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workspaceDir = path.dirname(rootDir);

console.log('1/4 Checking linear-bits generated Go->TS API types...');
execFileSync('go', ['-C', 'backend', 'run', './cmd/gen-api-types', '--check'], {
  cwd: rootDir,
  env: { ...process.env, GOWORK: 'off' },
  stdio: 'inherit',
});

console.log('2/4 Checking linear-bits routeRequirements.ts...');
execFileSync('node', ['scripts/gen-route-requirements.mjs', '--check'], {
  cwd: rootDir,
  stdio: 'inherit',
});

const erpDocs = path.join(workspaceDir, 'linear-erp/backend/docs');
if (fs.existsSync(erpDocs)) {
  console.log('3/4 Checking linear-erp OpenAPI artifacts...');
  for (const rel of ['routes.json', 'openapi-metadata.json', 'swagger/swagger.json']) {
    const filePath = path.join(erpDocs, rel);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Missing ERP OpenAPI artifact: ${filePath}`);
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (rel === 'swagger/swagger.json' && !parsed.paths) {
      throw new Error(`ERP OpenAPI spec missing "paths": ${filePath}`);
    }
  }
} else {
  console.log('3/4 Skipping linear-erp OpenAPI check (sibling not present).');
}

const jobsUnused = path.join(workspaceDir, 'linear-job/scripts/check-sqlc-unused.mjs');
if (fs.existsSync(jobsUnused)) {
  console.log('4/4 Checking linear-job sqlc contract coverage...');
  execFileSync('node', [jobsUnused], {
    cwd: path.join(workspaceDir, 'linear-job'),
    stdio: 'inherit',
  });
} else {
  console.log('4/4 Skipping linear-job check (sibling not present).');
}

console.log('OpenAPI & contract drift checks passed.');
