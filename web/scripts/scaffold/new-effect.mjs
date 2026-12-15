#!/usr/bin/env node
// Scaffold a new EffectPlugin and auto-register it in the runtime EFFECTS list.
// Usage:
//   npm run new-effect -- <kebab-id> "Title" [--category time|drill|emphasis] [--dry-run] [--no-register]

import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');
const effectsRoot = resolve(frontendRoot, '../packages/anim-runtime/src/effects');
const args = process.argv.slice(2);
const CATEGORIES = new Set(['time', 'drill', 'emphasis']);

function parseArgs(argv) {
  const positional = [];
  const flags = { dryRun: false, noRegister: false, category: 'time' };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') flags.dryRun = true;
    else if (arg === '--no-register') flags.noRegister = true;
    else if (arg === '--category') flags.category = argv[++i] ?? '';
    else if (arg.startsWith('--')) {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    } else positional.push(arg);
  }
  return { ...flags, id: positional[0], title: positional[1] ?? positional[0] };
}

function tsString(value) {
  return JSON.stringify(String(value));
}

const { dryRun, noRegister, id, title, category } = parseArgs(args);

if (!id || !/^[a-z][a-z0-9-]*$/.test(id)) {
  console.error(
    'Usage: npm run new-effect -- <kebab-id> "Title" [--category time|drill|emphasis] [--dry-run] [--no-register]',
  );
  process.exit(1);
}

if (!CATEGORIES.has(category)) {
  console.error('  --category must be one of time, drill, emphasis.');
  process.exit(1);
}

const Pascal = id.replace(/(^|-)([a-z])/g, (_, __, c) => c.toUpperCase());
const varName = `${id.replace(/-([a-z])/g, (_, c) => c.toUpperCase())}Effect`;

const template = `import { defineEffect } from '../../core/effectTypes';
import type { Frame } from '../../core/types';

export interface ${Pascal}Data {
  amount: number;
}

export const ${varName} = defineEffect<${Pascal}Data>({
  meta: { id: ${tsString(id)}, title: ${tsString(title)}, category: ${tsString(category)} },
  defaultData: { amount: 1 },
  transformFrames: (frames: Frame[], _data) => frames,
  traceSnippet: (data) => \`${id}(\${data.amount})\`,
});
`;

const dir = join(effectsRoot, 'custom');
const file = join(dir, `${id}.ts`);
const registryPath = join(effectsRoot, 'registry.ts');

if (existsSync(file)) {
  console.error(`Already exists: ${file}`);
  process.exit(1);
}

function registerInRegistry() {
  let src = readFileSync(registryPath, 'utf8');
  if (src.includes(varName)) {
    console.log(`ℹ ${varName} already referenced in registry.ts`);
    return;
  }
  const importLine = `import { ${varName} } from './custom/${id}';\n`;
  // Insert import after the defineEffect import block.
  const anchor = "import { defineEffect } from '../core/effectTypes';\n";
  if (!src.includes(anchor)) {
    console.warn('⚠ could not find import anchor in registry.ts — register manually');
    return;
  }
  src = src.replace(anchor, `${anchor}${importLine}`);
  src = src.replace(
    'export const EFFECTS: EffectPlugin<any>[] = [',
    `export const EFFECTS: EffectPlugin<any>[] = [\n  ${varName},`,
  );
  writeFileSync(registryPath, src);
  console.log(`✓ registered ${varName} in effects/registry.ts`);
}

if (dryRun) {
  console.log(template);
  process.exit(0);
}

mkdirSync(dir, { recursive: true });
writeFileSync(file, template);
console.log(`✓ created ${file}`);
if (!noRegister) registerInRegistry();
else console.log(`Register manually: import { ${varName} } from './custom/${id}';`);
