#!/usr/bin/env node
/**
 * Scaffold a standalone `@linearbits/sdk/addon` add-on pack targeting an owning
 * platform module without registering standalone routes or side effects.
 *
 * Usage:
 *   npm --prefix web run new-addon -- <addon-id> ["Display Title"] --target <module-id> [--kind <templates|locale|industry-preset>] [--out <dir>] [--dry-run]
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = join(frontendRoot, '..');
const ADDON_KINDS = new Set(['templates', 'locale', 'industry-preset']);
const USAGE =
  'Usage: npm --prefix web run new-addon -- <addon-id> ["Display Title"] --target <module-id> [--kind <templates|locale|industry-preset>] [--out <dir>] [--dry-run]';

function usageError(message) {
  console.error(`${message}\n${USAGE}`);
  process.exit(1);
}

function parseCliArgs(argv) {
  let dryRun = false;
  let kind = 'templates';
  let targetModule = '';
  let outDir = '';
  const positional = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--target' || arg.startsWith('--target=')) {
      const value = arg.includes('=') ? arg.split('=', 2)[1] : argv[++i];
      if (!value || value.startsWith('--')) usageError('Missing value for --target');
      targetModule = value.trim();
    } else if (arg === '--kind' || arg.startsWith('--kind=')) {
      const value = arg.includes('=') ? arg.split('=', 2)[1] : argv[++i];
      if (!value || !ADDON_KINDS.has(value)) {
        usageError(
          `Invalid --kind "${value ?? ''}" (expected: templates, locale, industry-preset)`,
        );
      }
      kind = value;
    } else if (arg === '--out' || arg.startsWith('--out=')) {
      const value = arg.includes('=') ? arg.split('=', 2)[1] : argv[++i];
      if (!value || value.startsWith('--')) usageError('Missing value for --out');
      outDir = value.trim();
    } else if (arg.startsWith('-')) {
      usageError(`Unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  if (positional.length > 2) usageError(`Unexpected argument: ${positional[2]}`);
  const id = positional[0] ?? '';
  const title =
    positional[1]?.trim() ||
    id
      .split('-')
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ''))
      .join(' ');
  return { id, title, targetModule, kind, outDir, dryRun };
}

export function planAddonPack(id, title, { targetModule, kind = 'templates', inMonorepo = true }) {
  const pkg = {
    name: `@linearbits/${id}`,
    version: '0.1.0',
    description: `${title} add-on for LinearBits (${targetModule}).`,
    license: 'AGPL-3.0-or-later',
    homepage: `https://github.com/LinearBits/linear-bits-oss/tree/main/addons/${id}#readme`,
    repository: {
      type: 'git',
      url: 'git+https://github.com/LinearBits/linear-bits-oss.git',
      directory: `addons/${id}`,
    },
    bugs: {
      url: 'https://github.com/LinearBits/linear-bits-oss/issues',
    },
    type: 'module',
    engines: {
      node: '>=24.19.0',
    },
    publishConfig: {
      access: 'public',
    },
    sideEffects: false,
    linearbits: {
      kind: 'addon',
      targetModule,
    },
    files: ['dist'],
    exports: {
      '.': {
        types: './dist/index.d.ts',
        default: './dist/index.js',
      },
      './addon': {
        types: './dist/addon.d.ts',
        import: './dist/addon.js',
      },
    },
    peerDependencies: {
      '@linearbits/sdk': '>=1.0.0',
    },
    scripts: {
      clean: "node -e \"require('node:fs').rmSync('dist', { recursive: true, force: true })\"",
      typecheck: 'tsc --noEmit -p tsconfig.json',
      build: 'npm run clean && tsc -p tsconfig.json',
      test: 'npm run build && node --test test/*.test.mjs',
      prepack: 'npm run build',
    },
    ...(inMonorepo
      ? {}
      : {
          devDependencies: {
            typescript: '5.9.3',
          },
        }),
  };

  const tsconfig = inMonorepo
    ? {
        extends: '../tsconfig.base.json',
        compilerOptions: {
          rootDir: 'src',
          outDir: 'dist',
        },
        include: ['src/**/*.ts'],
      }
    : {
        compilerOptions: {
          target: 'ES2023',
          lib: ['ES2023'],
          module: 'NodeNext',
          moduleResolution: 'NodeNext',
          rootDir: 'src',
          outDir: 'dist',
          declaration: true,
          noEmitOnError: true,
          strict: true,
          skipLibCheck: true,
        },
        include: ['src/**/*.ts'],
      };

  return {
    'package.json': `${JSON.stringify(pkg, null, 2)}\n`,
    'tsconfig.json': `${JSON.stringify(tsconfig, null, 2)}\n`,
    'README.md': `# ${title} (\`@linearbits/${id}\`)

Pure-data LinearBits \`@linearbits/sdk/addon\` pack augmenting module \`${targetModule}\` (\`kind: "${kind}"\`).
`,
    'src/index.ts': `export { addon, default } from './addon.js';\n`,
    'src/addon.ts': `import { defineAddon } from '@linearbits/sdk/addon';

export const addon = defineAddon({
  id: '${id}',
  kind: '${kind}',
  targetModule: '${targetModule}',
  version: '0.1.0',
  title: ${JSON.stringify(title)},
  description: ${JSON.stringify(`${title} add-on for ${targetModule}.`)},
  payload: {
    entries: [],
  },
});

export default addon;
`,
    'test/addon.test.mjs': `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateAddon } from '@linearbits/sdk/addon';
import { addon } from '../dist/index.js';

test('@linearbits/${id} satisfies the @linearbits/sdk/addon manifest contract', () => {
  assert.deepEqual(validateAddon(addon), { ok: true, errors: [] });
  assert.equal(addon.targetModule, '${targetModule}');
});
`,
  };
}

function main() {
  const { id, title, targetModule, kind, outDir, dryRun } = parseCliArgs(process.argv.slice(2));
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    usageError('Add-on id must be kebab-case (e.g. retail-receipts)');
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(targetModule)) {
    usageError('--target must be a non-empty kebab-case module id (e.g. price-tags, finance, erp)');
  }

  const addonsRoot = resolve(repoRoot, 'addons');
  const targetDir = outDir ? resolve(process.cwd(), outDir) : join(addonsRoot, id);
  const inMonorepo = targetDir.startsWith(`${addonsRoot}/`);
  const files = planAddonPack(id, title, { targetModule, kind, inMonorepo });
  files.LICENSE = readFileSync(join(repoRoot, 'LICENSE-AGPL'), 'utf8');
  const labelDir = outDir || relative(repoRoot, targetDir) || targetDir;

  if (dryRun) {
    for (const [name, content] of Object.entries(files)) {
      console.log(`# (dry run) would write ${labelDir}/${name}\n${content}`);
    }
    return;
  }

  if (existsSync(targetDir)) {
    console.error(`✗ ${targetDir} already exists — aborting.`);
    process.exit(1);
  }
  for (const [name, content] of Object.entries(files)) {
    const filePath = join(targetDir, name);
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, content, 'utf8');
  }
  console.log(`✓ created add-on pack at ${labelDir} (target: ${targetModule}, kind: ${kind})`);
  if (inMonorepo) {
    console.log(`\nNext steps for @linearbits/${id} inside ${labelDir}:
  1. npm install && npm test -w @linearbits/${id}
  2. npm --prefix web run check:generated-wiring`);
  }
}

if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  main();
}
