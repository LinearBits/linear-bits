import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PAID_CONTENT_CANARIES = [
  'func cloneGraph(src *GraphNode)',
  'memo[n] = copy',
  'phase1 slow/fast till meet',
  'Read the **Visual** line in',
  'Neighbors:[0,2,4]',
  'The entire state is 3 counters',
  'The whole design is one class owning three countdown counters',
  'under-provisioned autovacuum workers preventing',
  'jitter all TTLs by +/-15%',
  'meta-ocean-view-phone',
];

function javascriptFiles(root) {
  if (!existsSync(root)) return [];
  const files = [];
  const visit = (directory) => {
    for (const name of readdirSync(directory)) {
      const file = path.join(directory, name);
      const stat = statSync(file);
      if (stat.isDirectory()) visit(file);
      else if (/\.(?:js|mjs|cjs)$/.test(name)) files.push(file);
    }
  };
  visit(root);
  return files;
}

export function paidBrowserBoundaryFailures(roots) {
  const failures = [];
  for (const root of roots) {
    for (const file of javascriptFiles(root)) {
      const source = readFileSync(file, 'utf8');
      for (const canary of PAID_CONTENT_CANARIES) {
        if (source.includes(canary)) failures.push(`${file}: bundled paid canary ${canary}`);
      }
    }
  }
  return failures;
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const learnRoot = path.resolve(here, '../..');
  const roots = [process.env.LINEAR_LEARN_DIST || path.join(learnRoot, 'dist')];
  const animationsDist = process.env.LINEAR_ANIMATIONS_DIST?.trim();
  if (animationsDist) roots.push(path.resolve(animationsDist));
  const missing = roots.filter((root) => !existsSync(root));
  if (missing.length) throw new Error(`Missing production build: ${missing.join(', ')}`);
  const failures = paidBrowserBoundaryFailures(roots);
  if (failures.length) throw new Error(`Paid browser boundary failed:\n${failures.join('\n')}`);
  console.log(`Paid browser boundary passed (${roots.join(', ')})`);
}
