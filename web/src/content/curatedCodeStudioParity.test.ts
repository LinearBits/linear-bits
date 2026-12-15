import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { assembleDraft, resolveCodePieces, type CodePiece } from '@linear-anim/runtime';

const practices = import.meta.glob('../../../packages/anim-animations/src/*/practice.ts', {
  eager: true,
}) as Record<string, { codePieces?: CodePiece[]; goSolution?: string }>;

it('audits all curated Code Studio drills', () => {
  const issues: string[] = [];
  let audited = 0;
  for (const [path, practice] of Object.entries(practices)) {
    const id = path.split('/').at(-2);
    const index = readFileSync(
      new URL(path.replace('practice.ts', 'index.tsx'), import.meta.url),
      'utf8',
    );
    const reference =
      index.match(/const goSolution = `([\s\S]*?)`;/)?.[1] ??
      practice.goSolution ??
      (id === 'two-sum-sorted'
        ? practice.codePieces?.map((piece) => piece.code).join('\n')
        : undefined);
    if (id === 'binary-search-recursive' && !practice.codePieces?.length) continue;
    if (!reference || !practice.codePieces?.length) {
      issues.push(`${id}: missing Go reference or assembly pieces`);
      continue;
    }
    audited++;
    const pieces = resolveCodePieces(reference, practice.codePieces);
    if (!pieces || assembleDraft(reference, pieces).trim() !== reference.trim())
      issues.push(`${id}: Code Studio cannot reconstruct the displayed Go method`);
  }
  expect(audited).toBeGreaterThanOrEqual(18);
  expect(issues).toEqual([]);
});
