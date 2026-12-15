import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { PREP_DATA } from '@linear-anim/animations/src/imported/prepManifest';

it('preserves every published prep quiz during ordinary generation', () => {
  const script = fileURLToPath(
    new URL('../../scripts/generators/generate-prep-practice-quiz.mjs', import.meta.url),
  );
  const output = execFileSync(process.execPath, [script, '--dry-run'], { encoding: 'utf8' });
  expect(output).toContain(`0 file(s) (dry-run), ${PREP_DATA.length} preserved`);
});

it('preserves imported quizzes and non-overridden curated quizzes', () => {
  const script = fileURLToPath(
    new URL('../../scripts/generators/generate-all-problem-quizzes.mjs', import.meta.url),
  );
  const imported = execFileSync(process.execPath, [script, '--dry-run', '--only', 'imported'], {
    encoding: 'utf8',
  });
  expect(imported).toContain('0 file(s) (dry-run), 91 preserved');

  const curated = execFileSync(process.execPath, [script, '--dry-run', '--only', 'curated'], {
    encoding: 'utf8',
  });
  expect(curated).toContain('11 file(s) (dry-run), 8 preserved');
});
