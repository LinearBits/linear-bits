import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadEnv } from 'vite';

const webRoot = fileURLToPath(new URL('../', import.meta.url));
const repoRoot = resolve(webRoot, '..');
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

async function canRebuildCreators(browserExtRoot, creatorsDir) {
  if (
    !existsSync(join(browserExtRoot, 'package.json')) ||
    !existsSync(join(browserExtRoot, 'node_modules'))
  ) {
    return false;
  }
  const manifest = JSON.parse(await readFile(join(creatorsDir, 'package.json'), 'utf8'));
  return (
    Boolean(manifest.scripts?.build) &&
    Object.keys({ ...manifest.dependencies, ...manifest.devDependencies }).every((name) =>
      [creatorsDir, browserExtRoot].some((dir) =>
        existsSync(join(dir, 'node_modules', name, 'package.json')),
      ),
    )
  );
}

export function resolveBrowserExtensionRoot(env = process.env, { root = repoRoot } = {}) {
  const candidates = env.LINEARBITS_BROWSER_EXTENSION_ROOT?.trim()
    ? [resolve(env.LINEARBITS_BROWSER_EXTENSION_ROOT.trim())]
    : [
        resolve(root, '../linear-browser-extension-oss'),
        '/linear-browser-extension-oss',
        '/linear-browser-extension',
      ];

  for (const dir of candidates) {
    if (existsSync(join(dir, 'extensions/creators/package.json'))) {
      return dir;
    }
  }
  return null;
}

export async function syncCaptureExtension({
  env: rawEnv = process.env,
  webDir = webRoot,
  repoDir = repoRoot,
} = {}) {
  const outputPath = join(webDir, 'public/downloads/linearbits-capture-extension.zip');
  const env = {
    ...loadEnv('production', webDir, ['VITE_PUBLIC_APP_URL', 'CAPTURE_TRUSTED_ORIGINS']),
    ...rawEnv,
  };
  const browserExtRoot = resolveBrowserExtensionRoot(env, { root: repoDir });
  const required = env.LINEARBITS_REQUIRE_BROWSER_EXTENSION_SOURCE === '1';

  if (!browserExtRoot) {
    if (required) {
      throw new Error(
        'LINEARBITS_REQUIRE_BROWSER_EXTENSION_SOURCE=1 requires the sibling ../linear-browser-extension-oss checkout (or /linear-browser-extension-oss in Docker).',
      );
    }
    process.stdout.write(
      'Skipping Creators extension ZIP sync (../linear-browser-extension-oss checkout not present).\n',
    );
    return { skipped: true, outputPath };
  }

  const creatorsDir = join(browserExtRoot, 'extensions/creators');
  const sourceZip = join(creatorsDir, 'dist/linearbits-capture-extension.zip');
  const customizeModulePath = join(creatorsDir, 'scripts/customize-zip.mjs');

  function buildCreators() {
    execFileSync(npmBin, ['run', 'build', '-w', '@linearbits/extension-creators'], {
      cwd: browserExtRoot,
      stdio: 'inherit',
      env: { ...env, LINEAR_BITS_ROOT: repoDir },
    });
  }

  const prebuilt = existsSync(sourceZip);
  if (!prebuilt) {
    if (!existsSync(join(browserExtRoot, 'node_modules'))) {
      if (required) {
        throw new Error(
          `Creators extension ZIP is not built at ${sourceZip} and ${browserExtRoot}/node_modules is missing. Run \`npm install\` in ../linear-browser-extension-oss first.`,
        );
      }
      process.stdout.write(
        'Skipping Creators extension ZIP sync (../linear-browser-extension-oss dependencies not installed).\n',
      );
      return { skipped: true, outputPath };
    }
    buildCreators();
  }

  const trustedOrigins = env.CAPTURE_TRUSTED_ORIGINS?.trim();
  const publicAppUrl = env.VITE_PUBLIC_APP_URL?.trim();

  async function syncZip() {
    if (trustedOrigins || publicAppUrl) {
      const { customizeCreatorsZip } = await import(pathToFileURL(customizeModulePath).href);
      return customizeCreatorsZip({ sourceZip, outputPath, trustedOrigins, publicAppUrl });
    }
    const noticesPath = join(browserExtRoot, 'scripts/extension-notices.mjs');
    const { verifyCreatorsPackage } = await import(pathToFileURL(noticesPath).href);
    const bytes = await readFile(sourceZip);
    const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
    await verifyCreatorsPackage((name) => zip.file(name)?.async('nodebuffer'));
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, bytes);
  }

  try {
    await syncZip();
  } catch (error) {
    if (
      !prebuilt ||
      !(error instanceof Error) ||
      !/^Outdated \S+ in Creators ZIP\. Rebuild the extension\.$/.test(error.message) ||
      !(await canRebuildCreators(browserExtRoot, creatorsDir))
    ) {
      throw error;
    }
    buildCreators();
    await syncZip();
  }

  process.stdout.write(`Synced Creators extension ZIP to ${outputPath}\n`);
  return { skipped: false, outputPath, browserExtRoot, sourceZip };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  await syncCaptureExtension();
}
