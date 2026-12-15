/**
 * Compare each catalog problem's difficulty with its public reference
 * (src/content/problemReference.ts) and list the disagreements.
 *
 * Run: `npm run catalog:check-difficulty`. Exits 1 when any mapped problem
 * disagrees. Fix a disagreement in scripts/data/reviewed-difficulty.json, then
 * run `npm run build-difficulty-calibration` and `npm run export-content-sql`.
 */
import { authoringCatalog as catalog } from '@/plugins/authoringCatalog.testSupport';
import { PROBLEM_REFERENCE } from '@/content/problemReference';

const rows = catalog.items
  .filter((item) => item.kind === 'problem')
  .flatMap((item) => {
    const problemId = item.pluginId ?? item.id;
    const reference = PROBLEM_REFERENCE[problemId] ?? PROBLEM_REFERENCE[item.id];
    return reference ? [{ item, problemId, reference }] : [];
  });

const mismatches = rows.filter(({ item, reference }) => item.difficulty !== reference.difficulty);

console.log(
  `${rows.length} of ${catalog.items.filter((item) => item.kind === 'problem').length} problems have a public reference; ${mismatches.length} disagree.`,
);
for (const { item, problemId, reference } of mismatches) {
  console.log(
    `  ${problemId}: catalog ${item.difficulty ?? 'unset'} vs LC ${reference.number} ${reference.title} ${reference.difficulty}`,
  );
}
if (mismatches.length > 0) process.exitCode = 1;
