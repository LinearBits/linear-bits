import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import {
  ERP_SUITES,
  parseErpSuitesProfile as parseSdkErpSuitesProfile,
  type ErpSuiteId,
} from '../../packages/sdk/src/module.ts';

// The suite list, its backend aliases and VITE_ERP_SUITES parsing live once, in
// the SDK's module contract (mirrored by the ERP's Go suite catalog).
export function parseErpSuitesProfile(raw?: string): {
  active: ReadonlySet<ErpSuiteId>;
  restricted: boolean;
} {
  const active = parseSdkErpSuitesProfile(raw);
  return { active, restricted: active.size < ERP_SUITES.length };
}

/**
 * Module folders under `src/modules/<domain>/<id>/` that carry a `module.ts`
 * manifest, as `<domain>/<id>` paths relative to `modulesDir`. Folders prefixed
 * with `_` (templates/fixtures) and studios without a manifest are skipped.
 */
function readModuleFolders(modulesDir: string): readonly string[] {
  const found: string[] = [];
  for (const domain of readdirSync(modulesDir, { withFileTypes: true })) {
    if (!domain.isDirectory()) continue;
    const domainDir = path.join(modulesDir, domain.name);
    for (const entry of readdirSync(domainDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('_')) continue;
      if (!existsSync(path.join(domainDir, entry.name, 'module.ts'))) continue;
      found.push(`${domain.name}/${entry.name}`);
    }
  }
  return found.sort();
}

/**
 * Scans `src/modules/<domain>/<id>/module.ts` for each module's canonical `suite`
 * declaration (defaulting to `'kernel'` when omitted) so Vite bundling and
 * chunking stay single-sourced. Keys are `<domain>/<id>` folders.
 */
export function readErpModuleSuites(modulesDir: string): ReadonlyMap<string, ErpSuiteId> {
  const map = new Map<string, ErpSuiteId>();
  for (const folder of readModuleFolders(modulesDir)) {
    const manifestPath = path.join(modulesDir, folder, 'module.ts');
    const source = readFileSync(manifestPath, 'utf8');
    const match = /\bsuite:\s*'([a-z-]+)'/.exec(source);
    if (match) {
      if (!(ERP_SUITES as readonly string[]).includes(match[1]!)) {
        throw new Error(
          `Module manifest ${manifestPath} declares unknown suite "${match[1]!}" (${ERP_SUITES.join(', ')})`,
        );
      }
      map.set(folder, match[1]! as ErpSuiteId);
    } else {
      map.set(folder, 'kernel');
    }
  }
  return map;
}

/**
 * Scans `src/modules/<domain>/<id>/module.ts` for non-ERP platform modules that declare
 * Learn-host contributions without importing `@erp/*`, so Learn chunks never
 * drag in ERP domain schemas while any drop-in module is discovered automatically.
 */
export function readPlatformContributionModules(modulesDir: string): readonly string[] {
  return readModuleFolders(modulesDir).filter((folder) => {
    const source = readFileSync(path.join(modulesDir, folder, 'module.ts'), 'utf8');
    return !source.includes("'@erp/") && !source.includes('"@erp/');
  });
}

const STATIC_REL_IMPORT_RE =
  /^\s*(?:import|export)\s+(?:type\s+)?(?:[\w*{}\s,$]+\s+from\s+)?['"](\.[^'"]+)['"]/gm;

/**
 * Resolves the static relative closure of `src/modules/<domain>/<id>/module.ts` inside
 * its own module folder so manifest helper files (`statuses.ts`, `actions.ts`,
 * `approvals.ts`, `surfaces.ts`, ...) co-locate in the same `erp-suite-<suite>`
 * chunk as `module.ts`, while dynamic `import('./pages/...')` loaders stay in
 * their own on-demand chunks.
 */
function readSuiteManifestClosure(
  modulesDir: string,
  moduleSuites: ReadonlyMap<string, ErpSuiteId>,
  excluded: ReadonlySet<string>,
): ReadonlyMap<string, ErpSuiteId> {
  const fileSuites = new Map<string, ErpSuiteId>();
  const resolveLocal = (fromFile: string, spec: string): string | null => {
    const base = path.resolve(path.dirname(fromFile), spec);
    for (const cand of [
      base,
      `${base}.ts`,
      `${base}.tsx`,
      path.join(base, 'index.ts'),
      path.join(base, 'index.tsx'),
    ]) {
      if (existsSync(cand)) return cand;
    }
    return null;
  };
  for (const [modFolder, suite] of Array.from(moduleSuites.entries())) {
    if (excluded.has(modFolder)) continue;
    const modRoot = path.resolve(modulesDir, modFolder);
    const queue = [path.join(modRoot, 'module.ts')];
    const visited = new Set<string>();
    while (queue.length > 0) {
      const current = queue.pop()!;
      if (visited.has(current) || !existsSync(current)) continue;
      visited.add(current);
      const rel = path.relative(modulesDir, current).replace(/\\/g, '/');
      fileSuites.set(rel, suite);
      const src = readFileSync(current, 'utf8');
      for (const match of Array.from(src.matchAll(STATIC_REL_IMPORT_RE))) {
        const next = resolveLocal(current, match[1]!);
        if (next && next.startsWith(`${modRoot}${path.sep}`)) {
          queue.push(next);
        }
      }
    }
  }
  return fileSuites;
}

/** ERP files that glob one generated file per suite; a restricted build keeps its own. */
const PER_SUITE_GENERATED: readonly (readonly [file: string, dir: string])[] = [
  ['/apps/erp/kit/fieldMetadata.ts', './fields'],
  ['/apps/erp/shell/moduleMenu.ts', './menu'],
];

const STATIC_APP_IMPORT_RE =
  /^\s*(?:import|export)\s+(?!type\s)(?:[^;'"]*?\s+from\s+)?['"]((?:\.|@erp\/)[^'"]+)['"]/gm;
const LAZY_APP_IMPORT_RE = /\bimport\(\s*['"]((?:\.|@erp\/)[^'"]+)['"]\s*\)/g;
const isFile = (file: string) => existsSync(file) && statSync(file).isFile();

/**
 * Files of the ERP app behind `shell/ErpShellEntry.tsx` (sidebar, app launcher,
 * `⌘K` sync), relative to `erpAppDir`. Every Learn and Jobs page loads them, so
 * the hooks and helpers among them get a chunk apart from the ERP screens' own.
 */
export function readErpShellFiles(erpAppDir: string): ReadonlySet<string> {
  const files = new Set<string>();
  const entry = path.join(erpAppDir, 'shell/ErpShellEntry.tsx');
  // The public ERP site and guest pages call this client before any ERP screen.
  const queue = [entry, path.join(erpAppDir, 'platform/publicApi.ts')];
  while (queue.length > 0) {
    const current = queue.pop()!;
    const rel = path.relative(erpAppDir, current).replace(/\\/g, '/');
    if (files.has(rel) || !existsSync(current)) continue;
    files.add(rel);
    if (!/\.tsx?$/.test(current)) continue;
    const source = readFileSync(current, 'utf8');
    const specs = Array.from(source.matchAll(STATIC_APP_IMPORT_RE), (match) => match[1]!);
    if (current === entry) {
      specs.push(...Array.from(source.matchAll(LAZY_APP_IMPORT_RE), (match) => match[1]!));
    }
    for (const spec of specs) {
      const base = spec.startsWith('@erp/')
        ? path.join(erpAppDir, spec.slice('@erp/'.length))
        : path.resolve(path.dirname(current), spec);
      const next = [
        base,
        `${base}.ts`,
        `${base}.tsx`,
        path.join(base, 'index.ts'),
        path.join(base, 'index.tsx'),
      ].find((candidate) => /\.(?:tsx?|css)$/.test(candidate) && isFile(candidate));
      if (next) queue.push(next);
    }
  }
  return files;
}

/**
 * Shared parts that only some record screens open (share links, deposits, serial
 * numbers, refunds, logs). In `erp-core` every ERP screen would load them. Nothing in
 * `erp-core` may import one of these; the build check for chunk cycles fails if it does.
 */
const RECORD_PARTS = new Set(
  [
    'CashAccountSelect',
    'DepositFields',
    'DownloadPdfButton',
    'LogsBarChart',
    'OnlinePaymentList',
    'OpenTillField',
    'PersonPrivacy',
    'PlaceList',
    'productTracking',
    'QuickActionSheet',
    'RefundCreditSheet',
    'ReviewSubmitDialog',
    'SaveSheet',
    'ScheduleReportLink',
    'SellableTracking',
    'ShareLinkButton',
    'studio/charts/TimelineChart',
    'studio/feedback/ErrorCodeTooltip',
    'SupplierPriceList',
    'UnitPickFields',
    'UnitSelect',
  ].map((name) => `components/${name}.tsx`),
);

/**
 * Record tables and forms, and the parts only they use. Till, design and report
 * pages show no record form, so these stay out of `erp-core`, which must not import
 * one of them either.
 */
const RECORD_SCREENS = new Set([
  'components/ColumnMenu.tsx',
  'components/CustomFields.tsx',
  'components/DownloadResultsButton.tsx',
  'components/EditPaginationBar.tsx',
  'components/EntityDetailBody.tsx',
  'components/EntityFieldInput.tsx',
  'components/EntityFilterBar.tsx',
  'components/EntityForm.tsx',
  'components/EntityFormSheetDialog.tsx',
  'components/EntityFormTemplates.tsx',
  'components/EntityRevisions.tsx',
  'components/EntityTablePage.tsx',
  'components/EntityTableSheets.tsx',
  'components/EntityTableToolbar.tsx',
  'components/InlineCreateSheet.tsx',
  'components/InlineEditSheet.tsx',
  'components/OperatorSymbolBadge.tsx',
  'components/RelatedRecords.tsx',
  'components/RowsField.tsx',
  'components/SmartButtonsBar.tsx',
  'components/SpreadsheetCell.tsx',
  'components/StatusPipeline.tsx',
  'components/TypedFilterForm.tsx',
  'components/UnitValuePicker.tsx',
  'components/entityFormSections.ts',
  'components/entityTablePresentation.tsx',
  'components/relatedRecordLinks.ts',
  'components/useEntityRowActions.ts',
  'components/useEntityTableBulkAndExport.ts',
  'components/useEntityTableSheetActions.ts',
  'components/useRecordTemplates.ts',
  'kit/advancedFields.ts',
  'kit/recordTemplates.ts',
  'kit/savedTemplates.ts',
]);

/**
 * Template galleries, save dialogs and letter tools. Forms and lists reach them
 * through `components/lazyTemplates.ts`; screens built around them import them
 * directly. The same rule holds: nothing in `erp-core` imports one statically.
 */
const TEMPLATE_PARTS = new Set(
  ['EntityStarterGrid', 'RecordTemplateFacts', 'RecordTemplateGallery', 'RecordTemplateSave'].map(
    (name) => `components/${name}.tsx`,
  ),
);

export function createErpSuiteViteHelpers(
  modulesDir: string,
  rawSuites?: string,
  erpModulesDir: string = modulesDir,
  extraPlatformModuleDirs: readonly string[] = [],
) {
  const moduleSuites = readErpModuleSuites(erpModulesDir);
  const platformContributionModules = readPlatformContributionModules(modulesDir);
  const extraPlatformContributionManifests = extraPlatformModuleDirs
    .filter((dir) => existsSync(dir))
    .flatMap((dir) =>
      readPlatformContributionModules(dir).map((modId) => path.join(dir, modId, 'module.ts')),
    );
  const platformContributionSet = new Set(platformContributionModules);
  const suiteManifestFiles = readSuiteManifestClosure(
    erpModulesDir,
    moduleSuites,
    erpModulesDir === modulesDir ? platformContributionSet : new Set<string>(),
  );
  const shellFiles = readErpShellFiles(path.resolve(erpModulesDir, '../apps/erp'));
  const { active, restricted } = parseErpSuitesProfile(rawSuites);

  function rewriteManifestGlob(code: string, id: string, normalized: string): string {
    const manifestPaths = [
      ...platformContributionModules.map((modId) => path.join(modulesDir, modId, 'module.ts')),
      ...extraPlatformContributionManifests,
    ];
    const relPaths = manifestPaths.map((manifestPath) => {
      const rel = path.relative(path.dirname(id), manifestPath).replace(/\\/g, '/');
      return rel.startsWith('.') ? rel : `./${rel}`;
    });
    if (normalized.endsWith('/src/lib/extensions/inTreeModules.ts')) {
      const eagerTarget =
        "import.meta.glob<ModuleManifest>(\n  ['../../modules/*/*/module.ts', '!../../modules/*/_*/module.ts'],\n  { eager: true },\n)";
      if (!code.includes(eagerTarget)) {
        throw new Error(`Expected ${eagerTarget} in ${normalized}`);
      }
      // Emit explicit static imports instead of import.meta.glob([...]) with
      // relative sibling paths: in Docker builds (/app/web + /linear-job),
      // Rolldown's native viteImportGlobPlugin silently drops literal paths
      // that traverse to the filesystem root (`/`).
      const imports = relPaths.map(
        (rel, index) => `import * as __lbPlatformModule_${index} from ${JSON.stringify(rel)};`,
      );
      const entries = relPaths.map(
        (rel, index) => `  ${JSON.stringify(rel)}: __lbPlatformModule_${index},`,
      );
      const objectExpr = `/* #__PURE__ */ Object.assign({\n${entries.join('\n')}\n})`;
      return `${imports.join('\n')}\n${code.replace(eagerTarget, objectExpr)}`;
    }
    const keysTarget =
      "import.meta.glob(['../../modules/*/*/module.ts', '!../../modules/*/_*/module.ts'])";
    if (!code.includes(keysTarget)) {
      throw new Error(`Expected ${keysTarget} in ${normalized}`);
    }
    const entries = relPaths.map((rel) => `  ${JSON.stringify(rel)}: 0,`);
    return code.replace(keysTarget, `{\n${entries.join('\n')}\n}`);
  }

  function bundlePlugin(): Plugin {
    return {
      name: 'linear-erp-suite-profile',
      enforce: 'pre',
      transform(code: string, id: string) {
        const normalized = id.replace(/\\/g, '/');
        if (
          normalized.endsWith('/src/lib/extensions/inTreeModules.ts') ||
          normalized.endsWith('/src/lib/extensions/presence.ts')
        ) {
          return {
            code: rewriteManifestGlob(code, id, normalized),
            map: null,
          };
        }
        if (!restricted) return null;
        const perSuite = PER_SUITE_GENERATED.find(([file]) => normalized.endsWith(file));
        if (perSuite) {
          const [, dir] = perSuite;
          const suiteGlob = `'${dir}/*.generated.ts'`;
          if (!code.includes(suiteGlob)) {
            throw new Error(
              `Expected ${suiteGlob} in ${normalized} when applying VITE_ERP_SUITES=${rawSuites ?? ''}`,
            );
          }
          const files = Array.from(active)
            .sort()
            .map((suite) => `'${dir}/${suite}.generated.ts'`);
          return { code: code.replace(suiteGlob, `[${files.join(', ')}]`), map: null };
        }
        if (!normalized.endsWith('/apps/erp/shell/moduleRegistry.ts')) return null;
        const globTarget = "['../../../modules/*/*/module.ts', '!../../../modules/*/_*/module.ts']";
        if (!code.includes(globTarget)) {
          throw new Error(
            `Expected ${globTarget} in ${normalized} when applying VITE_ERP_SUITES=${rawSuites ?? ''}`,
          );
        }
        const selectedGlobs = Array.from(moduleSuites.entries())
          .filter(([, suite]) => active.has(suite))
          .map(([modId]) => `'../../../modules/${modId}/module.ts'`)
          .sort();
        return {
          code: code.replace(globTarget, `[\n  ${selectedGlobs.join(',\n  ')},\n]`),
          map: null,
        };
      },
    };
  }

  function platformLibChunkNameForId(normalizedId: string): string | null {
    // The module contract is all Learn's extension registry reads; keep the
    // screen components (and the form controls they bring) for ERP screens, but
    // not the date, number and shortcut helpers the sidebar shares with them.
    if (
      /\/(?:packages\/sdk\/src|@linearbits\/sdk\/dist)\/components\/page\/(?:days|format|pageKeys)\.[jt]s$/.test(
        normalizedId,
      )
    ) {
      return 'linearbits-sdk';
    }
    // Only re-exports, but the chunk that holds it imports what it names.
    if (/\/(?:packages\/sdk\/src|@linearbits\/sdk\/dist)\/ui\.[jt]s$/.test(normalizedId))
      return null;
    // Course-pack helpers render with the animation runtime.
    if (
      normalizedId.includes('/packages/sdk/src/plugin/') ||
      normalizedId.includes('/node_modules/@linearbits/sdk/dist/plugin/')
    ) {
      return 'linearbits-sdk-plugin';
    }
    // Tabs, badges and cards need none of the tables and forms beside them, and
    // pages outside ERP use them.
    if (
      /\/(?:packages\/sdk\/src|@linearbits\/sdk\/dist)\/components\/primitives\.[jt]sx?$/.test(
        normalizedId,
      )
    ) {
      return 'linearbits-sdk-primitives';
    }
    if (
      normalizedId.includes('/packages/sdk/src/components/') ||
      normalizedId.includes('/node_modules/@linearbits/sdk/dist/components/')
    ) {
      return 'linearbits-sdk-ui';
    }
    if (
      normalizedId.includes('/packages/sdk/src/') ||
      normalizedId.includes('/node_modules/@linearbits/sdk/dist/') ||
      normalizedId.includes('/packages/erp-shared/') ||
      normalizedId.includes('/linear-erp/packages/erp-shared/')
    ) {
      return 'linearbits-sdk';
    }
    // ERP's HTTP client (`@erp-platform/api/*`) and the host's runtime probe.
    if (
      normalizedId.includes('/web/erpPlatform/api/') ||
      normalizedId.includes('/src/lib/erpPlatform/') ||
      normalizedId.includes('/src/lib/persistence/accountCloudStorage') ||
      normalizedId.includes('/src/lib/persistence/moduleState')
    ) {
      return 'erp-platform-api';
    }
    return null;
  }

  function coreChunkNameForId(normalizedId: string): string | null {
    const marker = '/apps/erp/';
    const markerIdx = normalizedId.indexOf(marker);
    if (markerIdx === -1) return null;
    const rel = normalizedId.slice(markerIdx + marker.length);
    // The shell's platform host reads Learn's installed-pack registry and every
    // course pack behind it; in erp-core every ERP screen would load them too.
    if (rel === 'hooks/useErpHost.ts') return null;
    // Workflow canvas helpers import `@xyflow/react`; keep them out of erp-core
    // so non-canvas ERP screens never pull the flow library on initial load.
    if (rel.startsWith('components/workflowCanvas/')) return null;
    if (
      rel === 'erpPaths.ts' ||
      rel.startsWith('kit/') ||
      rel.startsWith('platform/') ||
      rel.startsWith('hooks/') ||
      rel.startsWith('components/')
    ) {
      if (shellFiles.has(rel)) return 'erp-shell-core';
      if (TEMPLATE_PARTS.has(rel) || rel.startsWith('components/templates/'))
        return 'erp-templates';
      if (RECORD_SCREENS.has(rel)) return 'erp-record-screens';
      return RECORD_PARTS.has(rel) ? 'erp-records' : 'erp-core';
    }
    return null;
  }

  function suiteChunkNameForId(normalizedId: string): string | null {
    for (const marker of ['/web/modules/', '/src/modules/']) {
      const markerIdx = normalizedId.indexOf(marker);
      if (markerIdx === -1) continue;
      const rel = normalizedId.slice(markerIdx + marker.length);
      const suite = suiteManifestFiles.get(rel);
      if (suite) return `erp-suite-${suite}`;
    }
    return null;
  }

  function chunkNameForId(normalizedId: string): string | null {
    return coreChunkNameForId(normalizedId) ?? suiteChunkNameForId(normalizedId);
  }

  return {
    moduleSuites,
    activeSuites: active,
    restricted,
    bundlePlugin,
    platformLibChunkNameForId,
    coreChunkNameForId,
    suiteChunkNameForId,
    chunkNameForId,
  };
}
