import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultRepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Resolves the sibling `linear-courses-oss` checkout (`../linear-courses-oss`, or
 * `/linear-courses` inside the root Dockerfile stage), overridable via
 * `LINEARBITS_COURSES_DIR`.
 */
export function resolveSiblingCoursesDir(repoRoot = defaultRepoRoot, env = process.env) {
  if (env.LINEARBITS_COURSES_DIR?.trim()) {
    const configured = resolve(env.LINEARBITS_COURSES_DIR.trim());
    return existsSync(join(configured, 'courses')) ? configured : null;
  }
  for (const candidate of [
    resolve(repoRoot, '..', 'linear-courses-oss'),
    '/linear-courses-oss',
    '/linear-courses',
  ]) {
    if (existsSync(join(candidate, 'courses'))) return candidate;
  }
  return null;
}

/**
 * Resolves the sibling `linear-encyclopedia-oss` checkout (`../linear-encyclopedia-oss`,
 * or `/linear-encyclopedia` inside the root Dockerfile stage), overridable via
 * `LINEARBITS_ENCYCLOPEDIA_DIR`.
 */
export function resolveSiblingEncyclopediaDir(repoRoot = defaultRepoRoot, env = process.env) {
  if (env.LINEARBITS_ENCYCLOPEDIA_DIR?.trim()) {
    const configured = resolve(env.LINEARBITS_ENCYCLOPEDIA_DIR.trim());
    return existsSync(join(configured, 'package.json')) ? configured : null;
  }
  for (const candidate of [
    resolve(repoRoot, '..', 'linear-encyclopedia-oss'),
    '/linear-encyclopedia-oss',
    '/linear-encyclopedia',
  ]) {
    if (existsSync(join(candidate, 'package.json'))) return candidate;
  }
  return null;
}

/**
 * Discovers every `@linearbits/course-*` package inside the sibling
 * `linear-courses-oss` checkout.
 */
export function discoverSiblingCoursePacks(repoRoot = defaultRepoRoot, env = process.env) {
  const coursesRepo = resolveSiblingCoursesDir(repoRoot, env);
  if (!coursesRepo) return [];
  const coursesDir = join(coursesRepo, 'courses');
  return readdirSync(coursesDir, { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_'),
    )
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, 'en'))
    .flatMap((slug) => {
      const dir = join(coursesDir, slug);
      const pkgPath = join(dir, 'package.json');
      if (!existsSync(pkgPath)) return [];
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
      return [
        {
          slug,
          dir,
          relDir: `courses/${slug}`,
          packageName: pkg.name,
          pkg,
        },
      ];
    });
}
