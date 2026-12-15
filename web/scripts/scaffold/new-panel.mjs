#!/usr/bin/env node
// Scaffold a self-contained, zero-conflict canvas panel as an isolated @linearbits/sdk platform module.
// Usage:
//   npm --prefix web run new-panel -- <kebab-id> "Title" [--category Practice] [--dry-run]

import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');
const modulesDir = join(frontendRoot, 'src/modules');
const CATEGORIES = new Set([
  'Visualize',
  'Practice',
  'Progress',
  'Reference',
  'Code',
  'Workspace',
  'Problem',
  'Effects',
  'Other',
]);

const USAGE =
  'Usage: npm --prefix web run new-panel -- <kebab-id> "Title" [--category Practice] [--dry-run]';
let values;
let positionals;
try {
  ({ values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      category: { type: 'string', default: 'Practice' },
      'dry-run': { type: 'boolean', default: false },
    },
  }));
} catch (error) {
  console.error(error.message);
  console.error(USAGE);
  process.exit(1);
}

const id = positionals[0];
const title = positionals[1] ?? id;
const category = values.category;
const dryRun = values['dry-run'];

if (positionals.length > 2 || !id || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id)) {
  console.error(USAGE);
  process.exit(1);
}
if (!CATEGORIES.has(category)) {
  console.error(`--category must be one of: ${[...CATEGORIES].join(', ')}`);
  process.exit(1);
}

const camel = id.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const Pascal = camel.charAt(0).toUpperCase() + camel.slice(1);
const domain = 'learning';
const moduleDir = join(modulesDir, domain, id);
const takenIn = existsSync(modulesDir)
  ? readdirSync(modulesDir).find((name) => existsSync(join(modulesDir, name, id)))
  : undefined;
const bodyFile = join(moduleDir, `${Pascal}PanelBody.tsx`);
const entryFile = join(moduleDir, 'module.ts');

const bodySource = `import { Card } from '@linearbits/sdk/ui';

export default function ${Pascal}PanelBody() {
  return (
    <div className="p-3">
      <Card title={${JSON.stringify(title)}}>
        <p className="text-xs text-ink2">
          Replace this stub in src/modules/${domain}/${id}/${Pascal}PanelBody.tsx.
        </p>
      </Card>
    </div>
  );
}
`;

const entrySource = `import { Puzzle } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

export default defineModule({
  id: ${JSON.stringify(id)},
  suite: 'kernel',
  title: ${JSON.stringify(title)},
  description: ${JSON.stringify(`${title} canvas panel module.`)},
  icon: Puzzle,
  category: 'Learning',
  scope: 'both',
  backendModules: [],
  panels: [
    {
      id: ${JSON.stringify(`ext-${id}-panel`)},
      title: ${JSON.stringify(title)},
      category: ${JSON.stringify(category)},
      modes: ['learn', 'visualize'],
      icon: Puzzle,
      size: { w: 420, estH: 340 },
      tier: 'standard',
      accent: 'var(--accent)',
      loadBody: () => import('./${Pascal}PanelBody'),
    },
  ],
});
`;

if (dryRun) {
  console.log(`# (dry run) would write src/modules/${domain}/${id}/module.ts`);
  console.log(entrySource);
  console.log(`# (dry run) would write src/modules/${domain}/${id}/${Pascal}PanelBody.tsx`);
  console.log(bodySource);
  process.exit(0);
}

if (takenIn) {
  console.error(`Platform module src/modules/${takenIn}/${id} already exists.`);
  process.exit(1);
}

mkdirSync(dirname(bodyFile), { recursive: true });
writeFileSync(bodyFile, bodySource);
writeFileSync(entryFile, entrySource);
console.log(`✓ created web/src/modules/${domain}/${id}/module.ts`);
console.log(`✓ created web/src/modules/${domain}/${id}/${Pascal}PanelBody.tsx`);
