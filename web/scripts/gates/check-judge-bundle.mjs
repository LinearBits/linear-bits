import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HIDDEN_BUNDLE_KIND,
  hiddenBundlePath,
  readHiddenBundle,
} from '../production-server/judgeArtifacts.mjs';

const appRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));

function filesUnder(root) {
  const files = [];
  for (const name of readdirSync(root)) {
    const path = join(root, name);
    if (statSync(path).isDirectory()) files.push(...filesUnder(path));
    else files.push(path);
  }
  return files;
}

export function assertJudgeSecretsAbsentFromBrowser({
  distDir = join(appRoot, 'dist'),
  bundlePath = join(appRoot, 'server/judge/generated/judge-bundle.json'),
  hiddenPath = hiddenBundlePath(join(appRoot, 'server/judge/generated'), process.env),
} = {}) {
  const bundle = JSON.parse(readFileSync(bundlePath, 'utf8'));
  for (const problem of Object.values(bundle.problems ?? {})) {
    if ((problem.cases ?? []).some((testCase) => testCase.visibility !== 'public')) {
      throw new Error(`Public judge bundle carries a non-public case (${problem.problem_id}).`);
    }
  }
  // The hidden suite's secret is its inputs, so those are the sentinels: a
  // deterministic sample of the distinctive ones, plus the bundle's kind marker.
  const hidden = readHiddenBundle(bundle, hiddenPath);
  const sentinels = [HIDDEN_BUNDLE_KIND];
  if (hidden.status === 'ok') {
    const distinctive = Object.values(hidden.problems)
      .flat()
      .map((testCase) => JSON.stringify(testCase.input))
      .filter((text) => text.length >= 48)
      .sort();
    const step = Math.max(1, Math.floor(distinctive.length / 64));
    for (let index = 0; index < distinctive.length; index += step) {
      sentinels.push(distinctive[index].slice(0, 160));
    }
  }

  const browserFiles = filesUnder(distDir);
  const forbiddenPaths = browserFiles.filter((path) =>
    /judge-(?:bundle|harness|hidden)|runner-support|hiddenCases\.generated|hidden-cases\.json/i.test(
      relative(distDir, path),
    ),
  );
  if (forbiddenPaths.length > 0) {
    throw new Error(`Server judge artifacts leaked into dist: ${forbiddenPaths.join(', ')}`);
  }
  const textFiles = browserFiles.filter((path) =>
    /\.(?:css|html|js|json|map|txt|xml)$/i.test(path),
  );
  for (const path of textFiles) {
    const text = readFileSync(path, 'utf8');
    if (text.includes('HIDDEN_JUDGE_CASES')) {
      throw new Error(`Hidden judge metadata leaked into ${relative(distDir, path)}.`);
    }
    for (const sentinel of sentinels) {
      if (text.includes(sentinel)) {
        throw new Error(`Hidden judge case input leaked into ${relative(distDir, path)}.`);
      }
    }
  }
  return {
    files: browserFiles.length,
    hiddenStatus: hidden.status,
    hiddenSentinels: sentinels.length - 1,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = assertJudgeSecretsAbsentFromBrowser();
  console.log(
    `browser judge secrecy verified (hidden suite ${result.hiddenStatus}): ${result.hiddenSentinels} hidden-input sentinels absent from ${result.files} dist files`,
  );
}
