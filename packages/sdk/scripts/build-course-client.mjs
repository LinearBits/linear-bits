import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sdkRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const partsDir = join(sdkRoot, 'course', 'client');
const outFile = join(sdkRoot, 'course', 'course-review-client.js');

export function assembleCourseReviewClient() {
  const files = readdirSync(partsDir)
    .filter((name) => name.endsWith('.js'))
    .sort((a, b) => a.localeCompare(b, 'en'));

  const chunks = files.map((file) => {
    const body = readFileSync(join(partsDir, file), 'utf8').replace(/\r\n/g, '\n').trimEnd();
    return `  // === ${file} ===\n${body
      .split('\n')
      .map((line) => (line ? `  ${line}` : ''))
      .join('\n')}`;
  });

  return [
    '// GENERATED FROM course/client/*.js — run `npm run build:client` after editing modules.',
    '(() => {',
    "  'use strict';",
    '',
    chunks.join('\n\n'),
    '})();',
    '',
  ].join('\n');
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const next = assembleCourseReviewClient();
  if (process.argv.includes('--check')) {
    const current = readFileSync(outFile, 'utf8');
    if (current !== next) {
      console.error(
        'course/course-review-client.js is out of sync with course/client/*.js. Run npm run build:client.',
      );
      process.exit(1);
    }
    console.log('✓ course/course-review-client.js matches course/client/*.js');
  } else {
    writeFileSync(outFile, next, 'utf8');
    console.log('✓ built course/course-review-client.js');
  }
}
