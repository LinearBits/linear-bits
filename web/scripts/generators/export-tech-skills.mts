import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit, parseArgs } from '../lib/generated.mjs';
import { nativeLearnAppRoot, nativeLearnAppTargets } from '../lib/nativeLearnApp.mjs';
import { assertSiblingsPinned } from '../../../scripts/lib/siblingPins.mjs';
import { resolveSiblingEncyclopediaDir } from '../../../scripts/lib/siblingCourses.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const backendRoot = process.env.LINEAR_PAD_BACKEND_ROOT?.trim() || join(root, 'backend');
const require = createRequire(import.meta.url);
const { check } = parseArgs(process.argv.slice(2), ['--check']);
const mobileCatalog = 'src/lib/techEncyclopedia.catalog.json';
assertSiblingsPinned('export-tech-skills', [
  { repo: 'linear-encyclopedia-oss', dir: resolveSiblingEncyclopediaDir(root) },
  { repo: 'linear-mobile-oss', dir: nativeLearnAppRoot(root), paths: [mobileCatalog] },
]);
const nativeTargets = nativeLearnAppTargets(root, [
  [mobileCatalog, readFileSync(require.resolve('@linearbits/encyclopedia/mobile.json'), 'utf8')],
]);

emit(
  [
    [
      join(backendRoot, 'internal/domains/learning/techskills/tech_skills.json'),
      readFileSync(require.resolve('@linearbits/encyclopedia/catalog.json'), 'utf8'),
    ],
    ...nativeTargets,
  ],
  {
    check,
    staleMessage: (path: string) =>
      `${path} is stale. Run \`npm run export-tech-skills\` and commit the result.`,
    summary: check
      ? 'Encyclopedia catalog artifacts are up to date.'
      : nativeTargets.length
        ? 'Updated the API and mobile encyclopedia catalogs.'
        : 'Updated the API encyclopedia catalog.',
  },
);
