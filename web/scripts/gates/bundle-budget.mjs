#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MAX_ROUTE_DEFERRED_FILES,
  MAX_ROUTE_GZIP_BYTES,
  violatesExclusiveBudget,
} from '../lib/bundle-budget-contract.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const dist = join(root, 'dist');
const indexPath = join(dist, 'index.html');
/**
 * Measures the complete static closure from index.html rather than just the
 * entry chunk. The boot measures 281.0 KiB; keep a narrow ceiling above it.
 * Raised from 260 on 2026-11-28 for React 19 (one React for Learn and the ERP
 * modules): the react chunk grew 45.2 -> 65.9 KiB while the app chunks held.
 * Raised from 280 on 2026-11-30 for the unified shell (about 1 KiB): the
 * cross-app page sync, the rail's visibility store and the Learn-in-rail
 * composition live in App, which the rail's lazy chunk cannot hold.
 * Raised from 282 on 2026-12-20 for the /pro and /enterprise* route manifest,
 * command palette, and SEO metadata entries (~1.5 KiB gzip; boot is 282.6 KiB).
 * Returned to 284 on 2026-12-24 after deferring @tanstack/react-query behind
 * QueryRuntimeGate (loaded after first paint) and switching the boot design
 * primitives from tailwind-merge (`cn`) to `cx` (~281.1 KiB gzip).
 */
const initialLimit = 284 * 1024;
const initialRequestLimit = 12;
const initialCssLimit = 17.25 * 1024;
const routeLimit = MAX_ROUTE_GZIP_BYTES;
const routeRequestLimit = MAX_ROUTE_DEFERRED_FILES;

if (!existsSync(indexPath)) {
  console.error('check:bundle-budget: dist/index.html is missing; run npm run build first');
  process.exit(1);
}

const html = readFileSync(indexPath, 'utf8');
const initialSeeds = new Set(
  [...html.matchAll(/<(?:script|link)[^>]+(?:src|href)="\/(assets\/[^"]+\.js)"/g)].flatMap(
    (match) => (match[1] ? [match[1]] : []),
  ),
);
const initialCssUrls = new Set(
  [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="\/(assets\/[^"]+\.css)"/g)].flatMap(
    (match) => (match[1] ? [match[1]] : []),
  ),
);
const gzipBytes = (path) => gzipSync(readFileSync(path)).length;
const staticClosure = (seeds) => {
  const urls = new Set();
  const pending = [...seeds];
  while (pending.length) {
    const url = pending.pop();
    if (!url || urls.has(url)) continue;
    urls.add(url);
    const source = readFileSync(join(dist, url), 'utf8');
    for (const match of source.matchAll(/(?:from\s*|import\s*)["']\.\/([^"']+\.js)["']/g)) {
      const dependency = match[1] ? `assets/${match[1]}` : '';
      if (dependency && !urls.has(dependency)) pending.push(dependency);
    }
  }
  return urls;
};
const initialUrls = staticClosure(initialSeeds);
const initialBytes = [...initialUrls].reduce((sum, url) => sum + gzipBytes(join(dist, url)), 0);
const initialCssBytes = [...initialCssUrls].reduce(
  (sum, url) => sum + gzipBytes(join(dist, url)),
  0,
);
const routeChunks = readdirSync(join(dist, 'assets'))
  .filter((file) =>
    // Route-level entry chunks plus the big lazily-opened surfaces the old
    // pattern missed (panel router, node registry, admin workbenches, dialog
    // hosts, and the catalog provider that gates the /learn boot).
    // `Workspace` needed a literal hyphen after it, so the real chunk —
    // WorkspaceRoot-<hash>.js, the largest closure in the build and the one on
    // the /learn boot path — was never gated. Same for LearnDashboard and
    // AppSidebar; all three are prefetched by main.tsx before React mounts.
    /(?:Page|Surface|Workspace(?:Root)?|LearnDashboard(?:Content)?|AppSidebar|MobileApp|DojoRouteRoot|PanelBodyRouter|registerPanelNode|Workbench|AdminConsole|SettingsDialog|LessonRunnerDialog|CatalogProvider|DojoDialogHost)-.*\.js$/.test(
      file,
    ),
  )
  .map((file) => {
    const urls = staticClosure([`assets/${file}`]);
    const bytes = [...urls].reduce(
      (sum, url) => sum + (initialUrls.has(url) ? 0 : gzipBytes(join(dist, url))),
      0,
    );
    const requests = [...urls].filter((url) => !initialUrls.has(url)).length;
    return { file, bytes, requests, urls };
  })
  .sort((a, b) => b.bytes - a.bytes);
const ENTRY_BUDGETS = [
  // TechEncyclopediaPage had an exemption here (250, briefly 260) because it
  // reached ~248 deferred files. Practically all of them were one-chunk-per-icon
  // fallout from `import * as LucideIcons` in TechSkillIcon; with that replaced
  // by an explicit map the route sits at ~47 and lives inside the normal route
  // budget, so the special case is gone rather than re-tuned.
  // Gates /learn first paint: only the thin snapshot catalog belongs here.
  // Measured ~33 KiB after the offline-content chains went lazy; the allowance
  // stays far below the ~270 KiB the eager chains cost.
  { re: /^CatalogProvider-/, limit: 100 * 1024, requestLimit: 30 },
  // The learn boot shell paints the problem opening stage before the plugin
  // chunk. Measured 104 deferred files; 108 leaves a few files of room and
  // still fails the next real pull-in.
  { re: /^WorkspaceRoot-/, limit: routeLimit, requestLimit: 108 },
  // The current Memory Rooms workspace reaches 113 small chunks after
  // react-query, tailwind-merge, and queryClient moved off boot (bytes stay
  // under the shared route budget). Cap its measured request graph locally.
  { re: /^MemoryRoomsWorkspace-/, limit: routeLimit, requestLimit: 115 },
  // Moving react-query (10.6 KiB) and tailwind-merge (9.3 KiB) off boot plus
  // shared ERP DialogStudioTabs/EntityFormSheet polish (2027-01-02) brings
  // EditorPage to 531.5 KiB gzip while initial boot stays under 284 KiB.
  { re: /^EditorPage-/, limit: 536 * 1024, requestLimit: routeRequestLimit },
  // ERP shared UI additions (2027-01-02) bring DashboardPage (519.7 KiB),
  // LogicStudioPage (513.8 KiB), and ExportPage (508.5 KiB) slightly above the
  // 500 KiB global route ceiling; keep tight local caps.
  { re: /^DashboardPage-/, limit: 524 * 1024, requestLimit: routeRequestLimit },
  { re: /^LogicStudioPage-/, limit: 518 * 1024, requestLimit: routeRequestLimit },
  { re: /^ExportPage-/, limit: 514 * 1024, requestLimit: routeRequestLimit },
  // JobsSettingsPage reaches 103 deferred files: react-query and tailwind-merge
  // left the boot closure, and the Jobs work of 2026-12-24 added a few small
  // chunks (bytes stay well under the cap).
  { re: /^JobsSettingsPage-/, limit: routeLimit, requestLimit: 106 },
  // Keep measured exceptions local; every other route retains
  // the strict 100-request ceiling from bundle-budget-contract.mjs.
  { re: /^registerPanelNode-/, limit: routeLimit, requestLimit: 112 },
  // The notebook lesson skeleton adds one deferred file to this measured
  // 116-file closure; leave one file of room before the next import fails.
  { re: /^LessonSurface-/, limit: routeLimit, requestLimit: 118 },
  // Scratch measured 103 deferred files on 2027-01-02 (bytes stay well under
  // the shared route budget). Cap locally at 105.
  { re: /^ScratchWorkspace-/, limit: routeLimit, requestLimit: 105 },
  // LearnDashboardContent reaches 102 deferred files on 2027-01-02 (bytes stay
  // well under the shared route budget). Cap locally at 104.
  { re: /^LearnDashboardContent-/, limit: routeLimit, requestLimit: 104 },
  // Career OS tool registry chunks (2027-01-02) bring AIApplyPage to 106 and
  // WritingKitHubPage to 104 deferred files (bytes stay well under 500 KiB).
  { re: /^AIApplyPage-/, limit: routeLimit, requestLimit: 108 },
  { re: /^WritingKitHubPage-/, limit: routeLimit, requestLimit: 106 },
  // ApplicationsPage reaches 107 small shared chunks after splitting Jobs apply
  // helpers (bytes stay under the shared route budget). Cap locally at 110.
  { re: /^ApplicationsPage-/, limit: routeLimit, requestLimit: 110 },
];
const budgetFor = (file) =>
  ENTRY_BUDGETS.find((budget) => budget.re.test(file)) ?? {
    limit: routeLimit,
    requestLimit: routeRequestLimit,
  };
const oversizedRoutes = routeChunks.filter((chunk) =>
  violatesExclusiveBudget(chunk.bytes, budgetFor(chunk.file).limit),
);
const fragmentedRoutes = routeChunks.filter((chunk) =>
  violatesExclusiveBudget(chunk.requests, budgetFor(chunk.file).requestLimit),
);
const failures = [];

for (const chunk of routeChunks.filter((candidate) =>
  /^(?:registerPanelNode|PanelBodyRouter)-/.test(candidate.file),
)) {
  if ([...chunk.urls].some((url) => /^assets\/content-problem-briefs-/.test(url))) {
    failures.push(`${chunk.file} statically reaches the generated problem-brief catalog`);
  }
}

if (initialBytes > initialLimit) {
  failures.push(
    `initial JavaScript ${(initialBytes / 1024).toFixed(1)} KiB exceeds ${(initialLimit / 1024).toFixed(0)} KiB gzip`,
  );
}
if (initialUrls.size > initialRequestLimit) {
  failures.push(
    `initial JavaScript uses ${initialUrls.size} files; limit is ${initialRequestLimit}`,
  );
}
if (initialCssBytes > initialCssLimit) {
  failures.push(
    `render-blocking CSS ${(initialCssBytes / 1024).toFixed(1)} KiB exceeds ${(initialCssLimit / 1024).toFixed(0)} KiB gzip`,
  );
}
// The deferred panel-body split must survive as real chunks: a stray static
// import from the eager canvas graph collapses them back into their parent
// silently — the budget still passes, the first-open payload just grows.
for (const expected of [
  /^learnPanelBodies-.*\.js$/,
  /^VizPanelBody-.*\.js$/,
  // The public offline catalog stays deferred from the cold /learn graph.
  /^staticCatalog-.*\.js$/,
  // Full plugin META stays deferred; boot reads the plugin-meta-summary chunk.
  // Rolldown may emit the manual chunk name or the importing module name.
  /^(?:plugins-generated-meta|pluginMetaLookup)-.*\.js$/,
]) {
  if (!readdirSync(join(dist, 'assets')).some((file) => expected.test(file))) {
    failures.push(`expected deferred chunk matching ${expected} was not emitted`);
  }
}
if (readdirSync(join(dist, 'assets')).some((file) => /^codeEchoes-.*\.js$/.test(file))) {
  failures.push('the authored Code Echoes solution index must not be emitted');
}
for (const chunk of oversizedRoutes) {
  failures.push(
    `${chunk.file} ${(chunk.bytes / 1024).toFixed(1)} KiB must stay below ${(budgetFor(chunk.file).limit / 1024).toFixed(0)} KiB gzip`,
  );
}
for (const chunk of fragmentedRoutes) {
  failures.push(
    `${chunk.file} statically reaches ${chunk.requests} deferred files; must stay below ${budgetFor(chunk.file).requestLimit}`,
  );
}

if (failures.length) {
  console.error('check:bundle-budget: failures:\n');
  for (const failure of failures) console.error(`  ${failure}`);
  process.exit(1);
}

console.log('check:bundle-budget: ok');
console.log(
  `  initial JavaScript: ${(initialBytes / 1024).toFixed(1)} KiB gzip across ${initialUrls.size} files`,
);
console.log(
  `  render-blocking CSS: ${(initialCssBytes / 1024).toFixed(1)} KiB gzip across ${initialCssUrls.size} files`,
);
console.log(
  `  largest route closure: ${routeChunks[0] ? `${(routeChunks[0].bytes / 1024).toFixed(1)} KiB gzip across ${routeChunks[0].requests} deferred files (${routeChunks[0].file})` : 'none'}`,
);
