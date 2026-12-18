#!/usr/bin/env node
/**
 * Workspace dependency version catalog guard (npm equivalent of pnpm `catalog:`).
 *
 * Ensures shared dependencies and peerDependencies across workspace manifests
 * declare compatible specs instead of silently drifting (for example,
 * `@radix-ui/react-slot` pinned to `1.4.0` in one package and `^1.5.3` in another).
 *
 * Usage: node scripts/check-workspace-deps.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SECTIONS = ['dependencies', 'devDependencies', 'peerDependencies'];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'coverage']);

// Packages whose peers intentionally use broader ranges than app installs.
const INTENTIONAL_MULTI_SPEC = new Set([
  'react',
  'react-dom',
  'typescript',
  'lucide-react',
  'dompurify',
  '@types/node',
  'vitest',
]);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function normalizeSpec(spec) {
  return spec.trim().replace(/^workspace:/, '');
}

function collectManifestPaths(rootDir) {
  const results = [];
  const rootManifest = path.join(rootDir, 'package.json');
  if (fs.existsSync(rootManifest)) results.push(rootManifest);

  const webManifest = path.join(rootDir, 'web', 'package.json');
  if (fs.existsSync(webManifest)) results.push(webManifest);

  for (const group of ['packages', 'extensions']) {
    const dir = path.join(rootDir, group);
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory() || SKIP_DIRS.has(entry.name)) continue;
      const manifest = path.join(dir, entry.name, 'package.json');
      if (fs.existsSync(manifest)) results.push(manifest);
    }
  }
  return results.sort();
}

export function findWorkspaceDepDrifts(manifests, { ignore = INTENTIONAL_MULTI_SPEC } = {}) {
  const byPkg = new Map();

  for (const { label, pkg } of manifests) {
    for (const section of SECTIONS) {
      const deps = pkg[section];
      if (!deps || typeof deps !== 'object') continue;
      for (const [name, rawSpec] of Object.entries(deps)) {
        if (typeof rawSpec !== 'string') continue;
        if (rawSpec === '*' || rawSpec.startsWith('file:') || rawSpec.startsWith('link:')) continue;
        if (section === 'peerDependencies' && (rawSpec.includes('||') || rawSpec.startsWith('>='))) {
          continue;
        }
        if (ignore.has(name)) continue;
        if (!byPkg.has(name)) byPkg.set(name, new Map());
        const spec = normalizeSpec(rawSpec);
        if (!byPkg.get(name).has(spec)) byPkg.get(name).set(spec, []);
        byPkg.get(name).get(spec).push(`${label} (${section})`);
      }
    }
  }

  const drifts = [];
  for (const [name, specsMap] of [...byPkg.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (specsMap.size <= 1) continue;
    drifts.push({
      name,
      specs: Object.fromEntries([...specsMap.entries()].sort(([a], [b]) => a.localeCompare(b))),
    });
  }
  return drifts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const manifests = collectManifestPaths(rootDir).map((filePath) => ({
    label: path.relative(rootDir, filePath),
    pkg: readJson(filePath),
  }));
  const drifts = findWorkspaceDepDrifts(manifests);
  if (drifts.length > 0) {
    console.error('Workspace dependency version drift detected:');
    for (const drift of drifts) {
      console.error(`  ${drift.name}:`);
      for (const [spec, locations] of Object.entries(drift.specs)) {
        console.error(`    ${spec} -> ${locations.join(', ')}`);
      }
    }
    process.exit(1);
  }
  console.log(`Checked ${manifests.length} workspace manifests: no dependency version drift.`);
}
