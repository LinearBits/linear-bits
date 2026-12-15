#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogR2Object, requireCloudflareAccount } from './lib/remote-proof.mjs';

requireCloudflareAccount();
const run = promisify(execFile);
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(repoRoot, 'linear-services/workers/catalog-static');
const r2ConfigDir = process.env.ASSETS_CDN_DIR
  ? path.resolve(process.env.ASSETS_CDN_DIR)
  : path.join(repoRoot, 'linear-services/workers/assets-cdn');
const manifestPath = existsSync(path.resolve(repoRoot, 'packages/shared/src/assets/catalog-manifest.json'))
  ? path.resolve(repoRoot, 'packages/shared/src/assets/catalog-manifest.json')
  : path.join(repoRoot, 'node_modules/@linearbits/shared/dist/assets/catalog-manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const assets = Object.values(manifest.assets);
const seoShells = JSON.parse(
  await readFile(path.join(repoRoot, 'web/public/seo-route-shells.json'), 'utf8'),
);
const manifestKeys = new Set(assets.map(asset => asset.key));
const publishedProblemPlates = [...new Set(
  Object.values(seoShells)
    .map(shell => shell.image)
    .filter(Boolean)
    .map(image => new URL(image, 'https://linearbits.com').pathname)
    .filter(pathname =>
      /^\/catalog\/memory-scenes\/problems\/[^/]+\/[^/]+\/extended\.[a-f0-9]{12}\.webp$/.test(pathname),
    )
    .map(pathname => pathname.slice('/catalog/'.length))
    .filter(key => !manifestKeys.has(key)),
)];
const expected = new Set([...manifestKeys, ...publishedProblemPlates]);
const stageIndex = process.argv.indexOf('--stage');
if (stageIndex >= 0 && !process.argv[stageIndex + 1]) throw new Error('--stage needs a path');
const reused = stageIndex >= 0;
const stage = reused
  ? path.resolve(process.argv[stageIndex + 1])
  : await mkdtemp(path.join(tmpdir(), 'linearbits-catalog-'));
const publicRoot = path.join(stage, 'public');
const catalogRoot = path.join(publicRoot, 'catalog');
await mkdir(catalogRoot, { recursive: true });
await copyFile(path.join(source, 'wrangler.toml'), path.join(stage, 'wrangler.toml'));
await copyFile(path.join(source, 'public/_headers'), path.join(publicRoot, '_headers'));

for (const asset of assets) {
  if (
    !asset.key ||
    asset.key.startsWith('/') ||
    asset.key.includes('\\') ||
    asset.key.split('/').includes('..') ||
    !Number.isSafeInteger(asset.bytes) ||
    !/^[0-9a-f]{64}$/.test(asset.sha256)
  ) throw new Error(`Invalid manifest key: ${asset.key}`);
}

for (const key of publishedProblemPlates) {
  const sourceFile = path.join(repoRoot, 'web/public/catalog', key);
  const bytes = await readFile(sourceFile);
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (!path.basename(key).includes(`.${hash.slice(0, 12)}.`)) {
    throw new Error(`Published problem plate hash differs: ${key}`);
  }
  const target = path.join(catalogRoot, key);
  await mkdir(path.dirname(target), { recursive: true });
  await copyFile(sourceFile, target);
}

const { stdout } = await run('npm', [
  'exec', '--yes', '--package=wrangler@4', '--', 'which', 'wrangler',
], { cwd: source, timeout: 90_000 });
const wrangler = stdout.trim();
if (!wrangler) throw new Error('Wrangler binary was not found');

async function matches(file, asset) {
  try {
    if ((await stat(file)).size !== asset.bytes) return false;
    return createHash('sha256').update(await readFile(file)).digest('hex') === asset.sha256;
  } catch {
    return false;
  }
}

let next = 0;
let checked = 0;
let fetched = 0;
const failures = [];
async function worker() {
  while (next < assets.length) {
    const asset = assets[next++];
    const file = path.join(catalogRoot, asset.key);
    const r2Key = catalogR2Object(asset.key);
    try {
      if (!(await matches(file, asset))) {
        await mkdir(path.dirname(file), { recursive: true });
        const part = `${file}.part`;
        let valid = false;
        for (let attempt = 1; attempt <= 3 && !valid; attempt++) {
          await rm(part, { force: true });
          try {
            await run(wrangler, ['r2', 'object', 'get', r2Key, '--remote', '--file', part], {
              cwd: r2ConfigDir,
              timeout: 90_000,
              maxBuffer: 1_000_000,
            });
            valid = await matches(part, asset);
            if (!valid) throw new Error('hash or byte count differs');
            await rename(part, file);
            fetched++;
          } catch (error) {
            await rm(part, { force: true });
            if (attempt === 3) throw error;
            await new Promise(resolve => setTimeout(resolve, 300 * attempt));
          }
        }
      }
    } catch (error) {
      failures.push(`${asset.key}: ${error.message.slice(0, 150)}`);
    }
    checked++;
    if (checked % 100 === 0 || checked === assets.length) {
      console.log(JSON.stringify({ checked, total: assets.length, fetched, failures: failures.length }));
    }
  }
}
await Promise.all(Array.from({ length: 12 }, worker));
if (failures.length) throw new Error(`Catalog sync failed: ${failures.slice(0, 8).join('; ')}`);

async function listFiles(dir, prefix = '') {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const key = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...await listFiles(path.join(dir, entry.name), key));
    else files.push(key);
  }
  return files;
}
const unexpected = (await listFiles(catalogRoot)).filter(key => !expected.has(key));
if (unexpected.length) throw new Error(`Staged catalog has ${unexpected.length} unlisted files`);

const exitCode = await new Promise((resolve, reject) => {
  const child = spawn(wrangler, ['deploy'], { cwd: stage, stdio: 'inherit' });
  child.once('error', reject);
  child.once('close', resolve);
});
if (exitCode !== 0) throw new Error(`Static catalog deploy failed; stage kept at ${stage}`);
console.log(`Published ${expected.size} verified catalog assets (${publishedProblemPlates.length} published problem plates).`);
if (!reused) await rm(stage, { recursive: true, force: true });
