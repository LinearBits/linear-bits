import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const defaultHere = dirname(fileURLToPath(import.meta.url));
const defaultAppRoot = resolve(defaultHere, '../..');
const defaultHarnessEntry = join(defaultHere, 'judgeHarness.entry.ts');

function sha256Buffer(value) {
  return createHash('sha256').update(value).digest('hex');
}

function assertCompleteHarnessCode(code) {
  if (
    !code.includes('buildRunnableSuiteProgram') ||
    !code.includes('splitSuiteOutcomes') ||
    !code.includes('runnerCaseOutputMatches')
  ) {
    throw new Error('server/judge/generated/judge-harness.mjs is incomplete.');
  }
}

export async function buildHarnessInMemory({
  appRoot = defaultAppRoot,
  harnessEntry = defaultHarnessEntry,
} = {}) {
  const result = await build({
    configFile: false,
    root: appRoot,
    publicDir: false,
    logLevel: 'warn',
    resolve: { alias: { '@': join(appRoot, 'src') } },
    build: {
      ssr: harnessEntry,
      write: false,
      emptyOutDir: false,
      minify: false,
      sourcemap: false,
      rollupOptions: { output: { entryFileNames: 'judge-harness.mjs' } },
    },
  });
  const outputs = Array.isArray(result) ? result : [result];
  let chunk = null;
  for (const item of outputs) {
    if (!item || typeof item !== 'object' || !('output' in item) || !Array.isArray(item.output)) {
      continue;
    }
    const found = item.output.find(
      (entry) => entry.type === 'chunk' && entry.fileName === 'judge-harness.mjs',
    );
    if (found) {
      chunk = found;
      break;
    }
  }
  if (!chunk || typeof chunk.code !== 'string') {
    throw new Error('Failed to build server/judge/generated/judge-harness.mjs in memory.');
  }
  assertCompleteHarnessCode(chunk.code);
  const modulePaths = Object.keys(chunk.modules ?? {})
    .map((id) => id.split('?')[0])
    .filter((id) => !id.startsWith('\0') && existsSync(id))
    .sort();
  return { code: chunk.code, modulePaths };
}

export async function verifyHarnessFreshness({
  harnessPath = join(defaultHere, 'generated', 'judge-harness.mjs'),
  appRoot = defaultAppRoot,
  harnessEntry = defaultHarnessEntry,
} = {}) {
  if (!existsSync(harnessPath)) {
    throw new Error(
      'server/judge/generated/judge-harness.mjs is missing. Run npm run build:judge.',
    );
  }
  const current = readFileSync(harnessPath, 'utf8');
  assertCompleteHarnessCode(current);
  const built = await buildHarnessInMemory({ appRoot, harnessEntry });
  if (current !== built.code) {
    throw new Error('server/judge/generated/judge-harness.mjs is stale. Run npm run build:judge.');
  }
  return { bytes: Buffer.byteLength(current, 'utf8'), modules: built.modulePaths.length };
}

export async function writeHarnessWithCache({
  harnessPath = join(defaultHere, 'generated', 'judge-harness.mjs'),
  cachePath = join(
    defaultAppRoot,
    'node_modules',
    '.cache',
    'linear-learn-gates',
    'judge-harness-v2.json',
  ),
  appRoot = defaultAppRoot,
  harnessEntry = defaultHarnessEntry,
} = {}) {
  if (existsSync(harnessPath) && existsSync(cachePath)) {
    try {
      const cached = JSON.parse(readFileSync(cachePath, 'utf8'));
      const currentOutput = readFileSync(harnessPath, 'utf8');
      assertCompleteHarnessCode(currentOutput);
      if (
        cached?.outputDigest === sha256Buffer(currentOutput) &&
        Array.isArray(cached?.moduleDigests) &&
        cached.moduleDigests.length > 0 &&
        cached.moduleDigests.every(
          ([filePath, digest]) =>
            typeof filePath === 'string' &&
            typeof digest === 'string' &&
            existsSync(filePath) &&
            sha256Buffer(readFileSync(filePath)) === digest,
        )
      ) {
        return;
      }
    } catch {
      // Rebuild on cache mismatch or corrupted metadata.
    }
  }
  const built = await buildHarnessInMemory({ appRoot, harnessEntry });
  mkdirSync(dirname(harnessPath), { recursive: true });
  if (!existsSync(harnessPath) || readFileSync(harnessPath, 'utf8') !== built.code) {
    writeFileSync(harnessPath, built.code, 'utf8');
  }
  try {
    const moduleDigests = built.modulePaths.map((filePath) => [
      filePath,
      sha256Buffer(readFileSync(filePath)),
    ]);
    mkdirSync(dirname(cachePath), { recursive: true });
    writeFileSync(
      cachePath,
      `${JSON.stringify({ moduleDigests, outputDigest: sha256Buffer(built.code) }, null, 2)}\n`,
      'utf8',
    );
  } catch {
    // Ignore cache write errors.
  }
}
