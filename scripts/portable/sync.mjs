import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const projects = ['linear-courses', 'linear-encyclopedia', 'linear-browser-extension'];
const modules = {
  'pinned-source.mjs': projects,
  'sdk-build.mjs': ['linear-courses', 'linear-encyclopedia'],
  'release-pins.mjs': ['linear-private/linear-bits'],
  'catalog-inventory.mjs': ['linear-private/linear-bits'],
};
const root = resolve(import.meta.dirname, '../../..');
sync(join(import.meta.dirname, '../../packages/arch-tools/src/lib'), 'moduleSpecifiers.mjs', [
  'linear-browser-extension',
  'linear-encyclopedia',
  'linear-mcp',
  'linear-private',
  'linear-runtime',
  'linear-video',
]);
sync(join(import.meta.dirname, '../../packages/sdk/src/plugin'), 'languageCurriculum.ts', [
  'linear-courses',
]);
const courses = join(root, 'linear-courses');
if (existsSync(courses)) {
  sync(join(courses, 'scripts/lib'), 'course-inventory.mjs', ['linear-encyclopedia']);
}
for (const [file, consumers] of Object.entries(modules)) sync(import.meta.dirname, file, consumers);

function sync(source, file, consumers) {
  const canonical = readFileSync(join(source, file), 'utf8');
  for (const repo of consumers) {
    if (!existsSync(join(root, repo))) {
      if (process.argv.includes('--strict')) throw new Error(`Missing checkout: ${repo}`);
      continue;
    }
    const directory = join(root, repo, 'scripts', 'vendor');
    const target = join(directory, file);
    if (existsSync(target) && readFileSync(target, 'utf8') === canonical) continue;
    if (!process.argv.includes('--write'))
      throw new Error(`Stale bootstrap module in ${repo}: ${file}`);
    if (!existsSync(join(root, repo, 'scripts'))) throw new Error(`Missing checkout: ${repo}`);
    mkdirSync(directory, { recursive: true });
    writeFileSync(target, canonical);
  }
}
