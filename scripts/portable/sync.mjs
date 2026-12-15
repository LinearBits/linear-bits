import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const projects = ['linear-courses', 'linear-encyclopedia', 'linear-browser-extension'];
const modules = { 'pinned-source.mjs': projects, 'catalog-inventory.mjs': ['linear-private/linear-bits'] };
const root = resolve(import.meta.dirname, '../../..');
for (const [file, consumers] of Object.entries(modules)) {
  const canonical = readFileSync(join(import.meta.dirname, file), 'utf8');
  for (const repo of consumers) {
    const directory = join(root, repo, 'scripts', 'vendor');
    const target = join(directory, file);
    if (existsSync(target) && readFileSync(target, 'utf8') === canonical) continue;
    if (!process.argv.includes('--write')) throw new Error(`Stale bootstrap module in ${repo}: ${file}`);
    if (!existsSync(join(root, repo, 'scripts'))) throw new Error(`Missing checkout: ${repo}`);
    mkdirSync(directory, { recursive: true });
    writeFileSync(target, canonical);
  }
}
