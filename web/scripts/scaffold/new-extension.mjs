#!/usr/bin/env node
// Scaffold an in-tree platform module (`src/modules/<domain>/<id>/module.ts` on `@linearbits/sdk`)
// with zero core edits.
// `--erp <suite>` scopes the module to an ERP domain suite inside the same unified `module.ts`.
// `--backend` also scaffolds the paired Go module (`backend/internal/domains/<group>/ext_<id>/`),
// so one command creates a full-stack module behind one `ext_<id>_enabled` switch.
// Usage:
//   npm --prefix web run new-extension -- <module-id> ["Display Name"] [--category <label>] [--requires <module-id,...>] [--backend [--privacy]] [--entity] [--erp <suite>] [--panel] [--settings] [--admin] [--nav] [--command] [--search] [--studio-action] [--shortcut] [--language] [--test] [--dry-run]

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = join(frontendRoot, '..');
const modulesDir = join(frontendRoot, 'src/modules');
const USAGE =
  'Usage: npm --prefix web run new-extension -- <module-id> ["Display Name"] [--category <label>] [--requires <module-id,...>] [--backend [--privacy]] [--entity] [--erp <suite>] [--panel] [--settings] [--admin] [--nav] [--command] [--search] [--studio-action] [--shortcut] [--language] [--test] [--dry-run]';

/** Canonical sidebar categories from `@linearbits/sdk` `PLATFORM_CATEGORIES`. */
const PLATFORM_CATEGORIES = new Set([
  'Overview',
  'Learning',
  'Career',
  'Sales',
  'Customers',
  'Finance',
  'People',
  'Operations',
  'Automation',
  'Workspace',
]);

/** ERP domain suites (`@linearbits/sdk` ERP_SUITES) and the sidebar category each opens in. */
const ERP_SUITE_CATEGORY = {
  kernel: 'Workspace',
  commerce: 'Sales',
  supply: 'Operations',
  finance: 'Finance',
  people: 'People',
  'crm-ops': 'Customers',
  analytics: 'Overview',
  automation: 'Automation',
};
const ERP_SUITE_ALIASES = { crmops: 'crm-ops', crm_ops: 'crm-ops' };

/** The sidebar category an in-tree module opens in: `--category`, else its suite's, else Workspace. */
function inTreeModuleCategory(category, erp) {
  const erpSuite = ERP_SUITE_ALIASES[erp] ?? erp;
  return category.trim() || (erpSuite ? ERP_SUITE_CATEGORY[erpSuite] : 'Workspace');
}

/** `src/modules/<domain>/<id>`: the domain folder is the category in lower case. */
function findModuleDir(id) {
  if (!existsSync(modulesDir)) return undefined;
  return readdirSync(modulesDir)
    .map((domain) => join(modulesDir, domain, id))
    .find((dir) => existsSync(dir));
}

function planInTreeModule(
  id,
  name,
  flag,
  {
    panel,
    settings,
    admin,
    nav,
    command,
    search,
    studioAction,
    shortcut,
    language,
    test,
    category,
    requires,
    backend,
    entity,
    erpSuite,
  },
) {
  const json = (value) => JSON.stringify(value);
  const resolvedCategory = inTreeModuleCategory(category, erpSuite);
  if (!PLATFORM_CATEGORIES.has(resolvedCategory)) {
    throw new Error(`--category must be one of: ${[...PLATFORM_CATEGORIES].join(', ')}`);
  }
  const suite = erpSuite || 'kernel';
  const scope = erpSuite ? 'workspace' : 'both';

  const icons = [
    nav ? 'Compass' : 'Blocks',
    ...(panel ? ['PanelRight'] : []),
    ...(admin ? ['Shield'] : []),
    ...(command || studioAction ? ['Sparkles'] : []),
  ];
  const iconImport = `import { ${[...new Set(icons)].sort().join(', ')} } from 'lucide-react';\n`;
  const primaryIcon = nav ? 'Compass' : 'Blocks';

  const metadataFields = [
    `  id: ${json(id)},`,
    `  suite: ${json(suite)},`,
    `  title: ${json(name)},`,
    `  description: ${json(erpSuite ? `${name} inside the ERP workspace.` : `${name} platform module.`)},`,
    `  icon: ${primaryIcon},`,
    `  category: ${json(resolvedCategory)},`,
    `  scope: ${json(scope)},`,
    `  backendModules: [],`,
    ...(backend ? [`  backendApiModule: ${json(id)},`] : []),
    ...(requires.length ? [`  requires: ${json(requires)},`] : []),
    `  featureFlag: ${json(flag)},`,
  ];

  const sections = [
    `  featureFlags: [
    {
      key: ${json(flag)},
      label: ${json(name)},
      description: ${json(`Enable the ${name} platform module.`)},
      defaultOn: true,
      group: 'external',
    },
  ],`,
    `  pages: [
    {
      path: '',
      title: ${json(name)},
      icon: ${primaryIcon},
      featureFlag: ${json(flag)},${nav ? '' : '\n      nav: false,'}
      load: () => import('./HomePage'),
    },
  ],`,
    `  hooks: [
    {
      id: ${json(`ext-${id}-solved`)},
      featureFlag: ${json(flag)},
      on: {
        'problem.solved': ({ problemId }, host) => {
          const solved = host.state.getLocal<number>('solved', 0) + 1;
          host.state.setLocal('solved', solved);
          host.state.setLocal('lastSolved', problemId);
        },
      },
    },
  ],`,
  ];

  if (command) {
    sections.push(`  commands: [
    {
      id: ${json(`ext-${id}-open`)},
      title: ${json(`Open ${name}`)},
      subtitle: 'Platform module',
      icon: Sparkles,
      featureFlag: ${json(flag)},
      run: (host) => host.navigate(moduleHomePath(${json(id)}, { workspaceMode: host.workspace.mode })),
    },
  ],`);
  }

  if (search) {
    sections.push(`  searchProviders: [
    {
      id: ${json(`ext-${id}-search`)},
      label: ${json(name)},
      featureFlag: ${json(flag)},
      search: (query, host) => {
        const needle = query.trim().toLowerCase();
        if (!needle || !${json(name.toLowerCase())}.includes(needle)) return [];
        return [
          {
            id: ${json(`ext-${id}-hit-home`)},
            title: ${json(name)},
            subtitle: 'Platform module',
            path: moduleHomePath(${json(id)}, { workspaceMode: host.workspace.mode }),
          },
        ];
      },
    },
  ],`);
  }

  if (studioAction) {
    sections.push(`  studioActions: [
    {
      id: ${json(`ext-${id}-studio`)},
      label: ${json(name)},
      surfaces: ['problem', 'lesson'],
      icon: Sparkles,
      featureFlag: ${json(flag)},
      load: () => import('./StudioDrawer'),
    },
  ],`);
  }

  if (shortcut) {
    sections.push(`  shortcuts: [
    {
      id: ${json(`ext-${id}-shortcut`)},
      keys: 'Alt+Shift+E',
      description: ${json(`Open ${name}`)},
      featureFlag: ${json(flag)},
      run: (host) => host.navigate(moduleHomePath(${json(id)}, { workspaceMode: host.workspace.mode })),
    },
  ],`);
  }

  if (language) {
    sections.push(`  languages: [
    {
      id: ${json(`${id}-lang`)},
      label: ${json(`${name} Scratch`)},
      extensions: ['.scratch'],
      featureFlag: ${json(flag)},
      loadLanguageSupport: async () => null,
      executeScratch: async (source) => {
        const lines = source
          .split('\\n')
          .map((line) => line.trim())
          .filter((line) => line.length > 0 && !line.startsWith('#'));
        return {
          ok: true,
          stdout: \`\${lines.join('\\n')}\\n\`,
          stderr: '',
        };
      },
    },
  ],`);
  }

  if (panel) {
    sections.push(`  panels: [
    {
      id: ${json(`ext-${id}-panel`)},
      title: ${json(name)},
      category: 'Practice',
      modes: ['learn'],
      icon: PanelRight,
      size: { w: 420, estH: 280 },
      tier: 'standard',
      featureFlag: ${json(flag)},
      loadBody: () => import('./Panel'),
    },
  ],`);
  }

  if (settings) {
    sections.push(`  settingsTabs: [
    {
      id: ${json(`ext-${id}-settings`)},
      label: ${json(name)},
      featureFlag: ${json(flag)},
      load: () => import('./SettingsTab'),
    },
  ],`);
  }

  if (admin) {
    sections.push(`  adminModules: [
    {
      id: ${json(`ext-${id}-admin`)},
      title: ${json(`${name} Ops`)},
      eyebrow: 'Platform module',
      description: ${json(`Operator diagnostics for ${name}.`)},
      capabilities: ['Diagnostics'],
      group: 'Platform',
      path: ${json(`ext-${id}-ops`)},
      icon: Shield,
      accent: '#38bdf8',
      load: () => import('./AdminPanel'),
    },
  ],`);
  }

  const needModuleHomePath = command || search || shortcut;
  const sdkImports = needModuleHomePath ? 'defineModule, moduleHomePath' : 'defineModule';
  const entityName = id
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  const homePageSource = entity
    ? `import { useMemo } from 'react';
import { ${backend ? 'createRestEntityApi' : 'createStateEntityApi'}, defineEntitySurface, usePlatformHost } from '@linearbits/sdk';
import { EntityTablePage } from '@linearbits/sdk/ui';

const surface = defineEntitySurface({
  id: ${json(`${id}-items`)},
  entity: ${json(entityName)},
  title: ${json(name)},
  description: ${json(`Manage ${name.toLowerCase()} records.`)},
  noun: 'Item',
  resource: ${json(id.replace(/-/g, '_'))},
  titleField: 'title',
  statusField: 'status',
  statusTabs: ['open', 'done'],
  initialStatus: 'open',
  fields: [
    { key: 'title', label: 'Title', type: 'text', required: true },
    {
      key: 'status',
      label: 'Status',
      type: 'enum',
      required: true,
      options: [
        { value: 'open', label: 'Open', tone: 'accent' },
        { value: 'done', label: 'Done', tone: 'good' },
      ],
    },
    { key: 'notes', label: 'Notes', type: 'longtext' },
  ],
});

export default function HomePage() {
  const host = usePlatformHost();
  const api = useMemo(
    () => ${
      backend
        ? `createRestEntityApi(host.fetch, ${json(entityName)}, ${json(`/api/ext/${id}/items`)})`
        : `createStateEntityApi(host.state, ${json(entityName)})`
    },
    [host],
  );
  return <EntityTablePage surface={surface} api={api} />;
}
`
    : erpSuite
      ? `import { usePlatformHost } from '@linearbits/sdk';
import { Btn, chromeText, EmptyState } from '@linearbits/sdk/ui';

export default function HomePage() {
  const host = usePlatformHost();
  return (
    <section className="flex flex-col gap-3 p-4">
      <h1 className={chromeText.title}>{${json(name)}}</h1>
      <EmptyState
        title="Nothing here yet"
        hint={\`Workspace \${host.workspace.tenantId ?? 'personal'}, signed in as \${host.workspace.role ?? 'member'}.\`}
        action={
          <Btn variant="primary" onClick={() => host.notify(${json(`Hello from ${name}`)}, 'good')}>
            Say hello
          </Btn>
        }
      />
    </section>
  );
}
`
      : `import { usePlatformHost } from '@linearbits/sdk';
import { Btn, Card } from '@linearbits/sdk/ui';

export default function HomePage() {
  const host = usePlatformHost();
  const solved = host.state.getLocal<number>('solved', 0);
  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-3 p-6">
      <h1 className="text-2xl font-bold text-ink">{${json(name)}}</h1>
      <Card>
        <p className="text-ink3">
          {host.viewer.signedIn ? \`Welcome back, \${host.viewer.displayName || 'member'}.\` : 'Welcome.'}{' '}
          Problems solved since this module was enabled: {solved}.
        </p>
      </Card>
      <div>
        <Btn variant="primary" onClick={() => host.navigate('/learn')}>
          Back to Learn
        </Btn>
      </div>
    </section>
  );
}
`;

  const files = {
    'module.ts': `${iconImport}import { ${sdkImports} } from '@linearbits/sdk';

export default defineModule({
${metadataFields.join('\n')}
${sections.join('\n')}
});
`,
    'HomePage.tsx': homePageSource,
  };

  if (studioAction) {
    files['StudioDrawer.tsx'] = `import { usePlatformContext } from '@linearbits/sdk';
import { Badge, Card } from '@linearbits/sdk/ui';

export default function StudioDrawer() {
  const context = usePlatformContext();
  return (
    <Card
      title={${json(name)}}
      actions={context.language ? <Badge>{context.language}</Badge> : null}
    >
      <p className="text-xs text-ink2">
        Active item: {context.problemId ?? context.lessonId ?? 'none'}
      </p>
    </Card>
  );
}
`;
  }

  if (panel) {
    files['Panel.tsx'] = `import { useEffect, useState } from 'react';
import { usePlatformHost } from '@linearbits/sdk';

export default function Panel() {
  const host = usePlatformHost();
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => host.on('problem.solved', ({ problemId }) => setLast(problemId)), [host]);
  return (
    <div className="p-3 text-sm text-ink3">
      {last ? \`Last solved: \${last}\` : 'Solve a problem to see it here.'}
    </div>
  );
}
`;
  }

  if (settings) {
    files['SettingsTab.tsx'] = `import { useEffect, useState } from 'react';
import { usePlatformHost } from '@linearbits/sdk';

export default function SettingsTab() {
  const host = usePlatformHost();
  const [enabled, setEnabled] = useState(() => host.state.getLocal<boolean>('enabled', true));

  useEffect(() => {
    if (!host.state.available) return undefined;
    let active = true;
    host.state
      .readCloud<boolean>('enabled')
      .then((saved) => {
        if (active && typeof saved === 'boolean') setEnabled(saved);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [host]);

  return (
    <label className="flex items-center gap-2 p-4 text-sm text-ink">
      <input
        type="checkbox"
        checked={enabled}
        onChange={(event) => {
          const next = event.target.checked;
          setEnabled(next);
          host.state.setLocal('enabled', next);
          if (host.state.available) {
            host.state.writeCloud('enabled', next).catch(() => {
              host.notify('Could not save this setting to your account.', 'error');
            });
          }
        }}
      />
      {${json(`Enable ${name}`)}}
    </label>
  );
}
`;
  }

  if (admin) {
    files['AdminPanel.tsx'] =
      `import { LINEARBITS_SDK_VERSION, usePlatformHost } from '@linearbits/sdk';
import { Badge, Card } from '@linearbits/sdk/ui';

export default function AdminPanel() {
  const host = usePlatformHost();
  return (
    <div className="p-6">
      <Card
        eyebrow="Platform Module Admin"
        title={${json(`${name} Operations`)}}
        actions={<Badge tone="accent">SDK v{LINEARBITS_SDK_VERSION}</Badge>}
      >
        <p className="text-xs text-ink3">
          Operator diagnostics for {host.moduleId}.
        </p>
      </Card>
    </div>
  );
}
`;
  }

  if (test) {
    files['module.test.tsx'] = `// @vitest-environment happy-dom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  assertValidModule,
  createPlatformTestWrapper,
  createTestPlatformHost,
} from '@linearbits/sdk/testing';
import mod from './module';
import HomePage from './HomePage';

describe(${json(id)}, () => {
  it('validates against the PlatformModule contract and renders its home view', () => {
    assertValidModule(mod);
    const { host } = createTestPlatformHost({ moduleId: ${json(id)} });
    render(<HomePage />, { wrapper: createPlatformTestWrapper(host) });
    expect(screen.getByRole('heading', { name: ${json(name)} })).toBeTruthy();
  });
});
`;
  }

  return files;
}

export function planExtension(
  id,
  displayName,
  {
    panel = false,
    settings = false,
    admin = false,
    nav = false,
    command = false,
    search = false,
    studioAction = false,
    shortcut = false,
    language = false,
    test = false,
    category = '',
    requires = [],
    backend = false,
    entity = false,
    erp = '',
  } = {},
) {
  const packId = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
  if (!id || !packId.test(id)) throw new Error(USAGE);
  if (category && (!category.trim() || category.length > 40))
    throw new Error('--category must be 1-40 characters');
  for (const [index, required] of requires.entries()) {
    if (!packId.test(required) || required === id)
      throw new Error(`--requires "${required}" must be another module ID or a core module ID`);
    if (requires.indexOf(required) !== index)
      throw new Error(`--requires lists "${required}" more than once`);
  }
  const erpSuite = ERP_SUITE_ALIASES[erp] ?? erp;
  if (erp && !(erpSuite in ERP_SUITE_CATEGORY))
    throw new Error(`--erp must be one of: ${Object.keys(ERP_SUITE_CATEGORY).join(', ')}`);
  const name = displayName || id;
  const flag = `ext_${id.replace(/-/g, '_')}_enabled`;

  return planInTreeModule(id, name, flag, {
    panel,
    settings,
    admin,
    nav,
    command,
    search,
    studioAction,
    shortcut,
    language,
    test,
    category,
    requires,
    backend,
    entity,
    erpSuite,
  });
}

function main() {
  const args = process.argv.slice(2);
  const booleanFlags = new Set([
    '--panel',
    '--settings',
    '--admin',
    '--nav',
    '--command',
    '--search',
    '--studio-action',
    '--shortcut',
    '--language',
    '--test',
    '--backend',
    '--entity',
    '--privacy',
    '--dry-run',
  ]);
  const valueFlags = new Set(['--category', '--requires', '--erp']);
  const values = {};
  const positional = [];

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (valueFlags.has(arg)) {
      const value = args[++i];
      if (!value || value.startsWith('--')) {
        console.error(`Missing value for ${arg}\n${USAGE}`);
        process.exit(1);
      }
      values[arg] = value;
    } else if (arg.startsWith('--')) {
      if (!booleanFlags.has(arg)) {
        console.error(`Unknown option: ${arg}\n${USAGE}`);
        process.exit(1);
      }
    } else {
      positional.push(arg);
    }
  }

  const options = {
    panel: args.includes('--panel'),
    settings: args.includes('--settings'),
    admin: args.includes('--admin'),
    nav: args.includes('--nav'),
    command: args.includes('--command'),
    search: args.includes('--search'),
    studioAction: args.includes('--studio-action'),
    shortcut: args.includes('--shortcut'),
    language: args.includes('--language'),
    test: args.includes('--test'),
    backend: args.includes('--backend'),
    entity: args.includes('--entity'),
    erp: values['--erp'] ?? '',
    category: values['--category'] ?? '',
    requires: (values['--requires'] ?? '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean),
  };
  const privacy = args.includes('--privacy');
  if (privacy && !options.backend) {
    console.error(`--privacy needs --backend\n${USAGE}`);
    process.exit(1);
  }
  const dryRun = args.includes('--dry-run');
  const [id, displayName] = positional;

  let files;
  try {
    files = planExtension(id, displayName, options);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }

  const domain = inTreeModuleCategory(options.category, options.erp).toLowerCase();
  const dir = join(modulesDir, domain, id);
  const existing = findModuleDir(id);

  if (!dryRun && existing) {
    console.error(`${existing} already exists`);
    process.exit(1);
  }
  const coreModulesFile = join(modulesDir, '../lib/extensions/coreModules.ts');
  const coreModulesSource = existsSync(coreModulesFile)
    ? readFileSync(coreModulesFile, 'utf8')
    : '';
  const coreModuleIds = new Set(
    [...coreModulesSource.matchAll(/^ {4}id: '([a-z0-9-]+)',$/gm)].map((match) => match[1]),
  );
  const coreFlag = new Map(
    [
      ...coreModulesSource.matchAll(/^ {4}id: '([a-z0-9-]+)',$[^}]*?^ {4}flag: '([a-z0-9_]+)'/gm),
    ].map((match) => [match[1], match[2]]),
  );
  const corePrimaryBackend = new Map(
    [
      ...coreModulesSource.matchAll(
        /^ {4}id: '([a-z0-9-]+)',$[^}]*?^ {4}backend: \[\s*'([a-z0-9-]+)'/gm,
      ),
    ].map((match) => [match[1], match[2]]),
  );
  if (coreModuleIds.has(id)) {
    console.error(`"${id}" is a core module ID; pick another module ID`);
    process.exit(1);
  }
  for (const required of options.requires) {
    if (coreModuleIds.has(required)) continue;
    const requiredDir = findModuleDir(required);
    if (!requiredDir || !existsSync(join(requiredDir, 'module.ts')))
      console.warn(
        `! --requires "${required}": no src/modules/<domain>/${required}/module.ts. Learn fails at startup unless an installed npm pack has that ID.`,
      );
  }
  const backendScaffold = join(repoRoot, 'scripts/scaffold/new-backend-module.mjs');
  if (options.backend && !existsSync(backendScaffold)) {
    console.error(`--backend needs ${relative(repoRoot, backendScaffold)}`);
    process.exit(1);
  }

  for (const [name, source] of Object.entries(files)) {
    const path = join(dir, name);
    const shown = relative(repoRoot, path);
    if (dryRun) {
      console.log(`# (dry run) would write ${shown}\n${source}`);
      continue;
    }
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, source);
    console.log(`✓ created ${shown}`);
  }
  if (options.backend) {
    const backendArgs = [backendScaffold, id, '--flag'];
    if (privacy) backendArgs.push('--privacy');
    if (options.entity) backendArgs.push('--entity');
    if (options.category) backendArgs.push('--category', options.category);
    const goRequires = [];
    for (const required of options.requires) {
      const requiredDir = findModuleDir(required);
      const modManifest = requiredDir ? join(requiredDir, 'module.ts') : '';
      const goName = coreModuleIds.has(required)
        ? corePrimaryBackend.get(required)
        : modManifest && existsSync(modManifest)
          ? /backendApiModule: ['"]([a-z0-9_-]+)['"]/.exec(readFileSync(modManifest, 'utf8'))?.[1]
          : undefined;
      if (goName) goRequires.push(goName);
      else if (!coreModuleIds.has(required))
        console.warn(
          `! --requires "${required}": it has no Go module, so the Go module does not require it.`,
        );
    }
    if (goRequires.length) backendArgs.push('--requires', goRequires.join(','));
    const flagDependencies = options.requires.flatMap((required) =>
      coreFlag.has(required) ? [coreFlag.get(required)] : [],
    );
    if (flagDependencies.length)
      backendArgs.push('--flag-dependencies', [...new Set(flagDependencies)].join(','));
    if (dryRun) backendArgs.push('--dry-run');
    const backendRun = spawnSync(process.execPath, backendArgs, {
      cwd: repoRoot,
      stdio: 'inherit',
    });
    if (backendRun.status !== 0) {
      console.error(
        `Backend module scaffold failed; the frontend module was ${dryRun ? 'not written' : 'kept'}.`,
      );
      process.exit(backendRun.status ?? 1);
    }
  }
  if (!dryRun) {
    console.log(`\nOpen ${options.erp ? `/erp/${id}` : `/ext/${id}`} in the dev server. Verify with:
  npm --prefix web run check:boundaries
  npm exec --workspace web -- vitest run src/modules/${domain}/${id}`);
  }
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  main();
}
