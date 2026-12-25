import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hasLesson } from './lessons';
import {
  NOTEBOOK_LESSON_AUTHORING_BOOK,
  NOTEBOOK_LESSON_AUTHORING_CONTENT,
} from '@/surfaces/learning/learn/studio/notebook/notebookLessonAuthoringContent.testSupport';

const seed = readFileSync(
  new URL('../../../backend/db/seeds/content_seed.sql', import.meta.url),
  'utf8',
);

describe('content seed reconciliation', () => {
  it('keeps Go test support files out of learner solution methods', () => {
    expect(seed).not.toContain("'variants/solution_test.go'");
  });

  it('replaces the recursive method on the iterative traversal problem', () => {
    const variantFiles = new Set(
      [
        ...seed.matchAll(
          /^\s+\('prep-trees-binary-tree-traversal-iteratively', '(go|java|python)', '(variants\/[^']+)'/gm,
        ),
      ].map(([, language, file]) => `${language}:${file}`),
    );
    expect(variantFiles).toEqual(
      new Set([
        'go:variants/morris-inorder.go',
        'java:variants/morris-inorder.java',
        'python:variants/morris-inorder.py',
      ]),
    );
    expect(seed).not.toContain('inorderRecursive');
    const retirement = seed.slice(
      seed.indexOf(
        "delete from learn.solutions\nwhere problem_id = 'prep-trees-binary-tree-traversal-iteratively'",
      ),
    );
    expect(retirement.slice(0, retirement.indexOf(';') + 1)).toContain(
      "('go', 'variants/recursive.go', '90904bf82c6742bfe3a594b9eda8a315')",
    );
    expect(retirement.slice(0, retirement.indexOf(';') + 1)).toContain(
      "('java', 'variants/recursive-inorder.java', '0be975ceb550856b91c4c6bc61df9b7d')",
    );
    expect(retirement.slice(0, retirement.indexOf(';') + 1)).toContain(
      "('python', 'variants/recursive-inorder.py', '238714109984deb70dae26aa81b09d0f')",
    );
  });

  it('reconciles canonical alternate names across language-specific filenames', () => {
    const start = seed.indexOf(
      'with authored(problem_id, language, file, approach_id, approach_label) as (values',
    );
    const reconciliation = seed.slice(start, seed.indexOf(';', start) + 1);
    expect(reconciliation).toContain(
      "('prep-arrays-find-duplicate-number', 'go', 'variants/hash-set.go', 'hash-set-lookup', 'Hash set lookup')",
    );
    expect(reconciliation).toContain(
      "('prep-arrays-find-duplicate-number', 'java', 'variants/hash-set-lookup.java', 'hash-set-lookup', 'Hash set lookup')",
    );
    expect(reconciliation).toContain('and solutions.approach_id is null');
    expect(reconciliation).toContain('and solutions.approach_label is null');
  });

  it('bootstraps method guides while preserving educator edits and language-specific space', () => {
    const start = seed.indexOf('with authored_method_guides(');
    const update = seed.indexOf(') update learn.solutions as solutions', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', update) + 1);
    expect(reconciliation).toContain(
      "'insertion-sort', 'python', 'variants/binary-position-insertion.py'",
    );
    expect(reconciliation).toContain('Python slice assignment makes a temporary list');
    expect(reconciliation).toContain("'O(n²)', 'O(n)'");
    expect(reconciliation).toContain(
      "set method_summary = coalesce(nullif(solutions.method_summary, ''), authored_method_guides.method_summary)",
    );
    expect(reconciliation).toContain('solutions.approach_id = authored_method_guides.approach_id');
    expect(reconciliation).toContain(
      "'two-sum-sorted', 'go', 'variants/per-index-complement-search.go'",
    );
    expect(reconciliation).toContain("'union-find', 'go', 'variants/prim-cut-scan.go'");
    expect(reconciliation).toContain('This is a Prim-style cut scan');
    expect(reconciliation).toContain("'n-queens', 'go', 'variants/bitmask-column-search.go'");
    expect(reconciliation).toContain('O(n·n!) worst case');
  });

  it('backfills reviewed primary-port space only for unchanged code and empty claims', () => {
    const start = seed.indexOf('with reviewed_primary_space(');
    const update = seed.indexOf(') update learn.solutions as solutions', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', update) + 1);
    const rows = [
      ...reconciliation.matchAll(
        /^\s+\('([^']+)', '(go|java|python)', '([^']+)', '[a-f0-9]{32}', '([^']+)'\)/gm,
      ),
    ];
    expect(rows.length).toBeGreaterThanOrEqual(23);
    expect(reconciliation).toMatch(
      /'max-subarray-sum-k', 'python', 'solution\.py', '[a-f0-9]{32}', 'O\(k\)'/,
    );
    expect(reconciliation).toMatch(
      /'imp-2-alien-dictionary', 'java', 'Solution\.java', '[a-f0-9]{32}', 'O\(max word length\)'/,
    );
    expect(reconciliation).toMatch(
      /'prep-strings-swap-even-odd', 'go', 'solution\.go', '[a-f0-9]{32}', 'O\(n\)'/,
    );
    expect(reconciliation).toContain('md5(solutions.code) = reviewed_primary_space.code_md5');
    expect(reconciliation).toContain(
      "nullif(btrim(solutions.method_space_complexity), '') is null",
    );
  });

  it('guides every authored alternative in every published language', () => {
    const authoredStart = seed.indexOf(
      'with authored(problem_id, language, file, approach_id, approach_label) as (values',
    );
    const guideStart = seed.indexOf('with authored_method_guides(', authoredStart);
    const guideEnd = seed.indexOf(') update learn.solutions as solutions', guideStart);
    const rowKey = ([, problemId, language, file, approachId]: RegExpMatchArray) =>
      `${problemId}|${language}|${file}|${approachId}`;
    const rowPattern = /^\s+\('([^']+)', '([^']+)', '([^']+)', '([^']+)'/gm;
    const authored = new Set(
      [...seed.slice(authoredStart, guideStart).matchAll(rowPattern)].map(rowKey),
    );
    const guided = new Set([...seed.slice(guideStart, guideEnd).matchAll(rowPattern)].map(rowKey));

    expect(authored.size).toBeGreaterThan(1000);
    expect([...authored].filter((row) => !guided.has(row))).toEqual([]);
    expect([...guided].filter((row) => !authored.has(row))).toEqual([]);
  });

  it('guides every arrays alternative in each published language', () => {
    const start = seed.indexOf('with authored_method_guides(');
    const update = seed.indexOf(') update learn.solutions as solutions', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', update) + 1);
    const arrayVariants = new Set(
      [
        ...seed.matchAll(/^\s+\('(prep-arrays-[^']+)', '(go|java|python)', '(variants\/[^']+)'/gm),
      ].map(([, problemId, language, file]) => `'${problemId}', '${language}', '${file}'`),
    );

    expect(arrayVariants.size).toBeGreaterThan(50);
    for (const row of arrayVariants) expect(reconciliation).toContain(row);
  });

  it('guides every tree alternative in each published language', () => {
    const start = seed.indexOf('with authored_method_guides(');
    const update = seed.indexOf(') update learn.solutions as solutions', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', update) + 1);
    const treeVariants = new Set(
      [
        ...seed.matchAll(/^\s+\('(prep-trees-[^']+)', '(go|java|python)', '(variants\/[^']+)'/gm),
      ].map(([, problemId, language, file]) => `'${problemId}', '${language}', '${file}'`),
    );

    expect(treeVariants.size).toBeGreaterThan(100);
    for (const row of treeVariants) expect(reconciliation).toContain(row);
  });

  it('guides every math alternative in each published language', () => {
    const start = seed.indexOf('with authored_method_guides(');
    const update = seed.indexOf(') update learn.solutions as solutions', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', update) + 1);
    const mathVariants = new Set(
      [
        ...seed.matchAll(/^\s+\('(prep-math-[^']+)', '(go|java|python)', '(variants\/[^']+)'/gm),
      ].map(([, problemId, language, file]) => `'${problemId}', '${language}', '${file}'`),
    );

    expect(mathVariants.size).toBeGreaterThan(100);
    for (const row of mathVariants) expect(reconciliation).toContain(row);
  });

  it('guides every string alternative in each published language', () => {
    const start = seed.indexOf('with authored_method_guides(');
    const update = seed.indexOf(') update learn.solutions as solutions', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', update) + 1);
    const stringVariants = new Set(
      [
        ...seed.matchAll(/^\s+\('(prep-strings-[^']+)', '(go|java|python)', '(variants\/[^']+)'/gm),
      ].map(([, problemId, language, file]) => `'${problemId}', '${language}', '${file}'`),
    );

    expect(stringVariants.size).toBeGreaterThan(100);
    for (const row of stringVariants) expect(reconciliation).toContain(row);
  });

  it('guides every linked-list alternative in each published language', () => {
    const start = seed.indexOf('with authored_method_guides(');
    const update = seed.indexOf(') update learn.solutions as solutions', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', update) + 1);
    const linkedVariants = new Set(
      [
        ...seed.matchAll(
          /^\s+\('(prep-linked-lists-[^']+)', '(go|java|python)', '(variants\/[^']+)'/gm,
        ),
      ].map(([, problemId, language, file]) => `'${problemId}', '${language}', '${file}'`),
    );

    expect(linkedVariants.size).toBeGreaterThan(40);
    for (const row of linkedVariants) expect(reconciliation).toContain(row);
  });

  it('guides every interval alternative in each published language', () => {
    const start = seed.indexOf('with authored_method_guides(');
    const update = seed.indexOf(') update learn.solutions as solutions', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', update) + 1);
    const intervalVariants = new Set(
      [
        ...seed.matchAll(
          /^\s+\('(prep-intervals-[^']+)', '(go|java|python)', '(variants\/[^']+)'/gm,
        ),
      ].map(([, problemId, language, file]) => `'${problemId}', '${language}', '${file}'`),
    );

    expect(intervalVariants.size).toBeGreaterThan(25);
    for (const row of intervalVariants) expect(reconciliation).toContain(row);
  });

  it('guides every prefix-sum and trie alternative in each published language', () => {
    const start = seed.indexOf('with authored_method_guides(');
    const update = seed.indexOf(') update learn.solutions as solutions', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', update) + 1);
    for (const cohort of ['prefix-sum', 'tries']) {
      const variantRows = new Set(
        [
          ...seed.matchAll(
            new RegExp(
              `^\\s+\\('(prep-${cohort}-[^']+)', '(go|java|python)', '(variants\\/[^']+)'`,
              'gm',
            ),
          ),
        ].map(([, problemId, language, file]) => `'${problemId}', '${language}', '${file}'`),
      );
      expect(variantRows.size).toBeGreaterThan(8);
      for (const row of variantRows) expect(reconciliation).toContain(row);
    }
  });

  it('guides every sorting alternative in each published language', () => {
    const start = seed.indexOf('with authored_method_guides(');
    const update = seed.indexOf(') update learn.solutions as solutions', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', update) + 1);
    const sortingVariants = new Set(
      [
        ...seed.matchAll(/^\s+\('(prep-sorting-[^']+)', '(go|java|python)', '(variants\/[^']+)'/gm),
      ].map(([, problemId, language, file]) => `'${problemId}', '${language}', '${file}'`),
    );

    expect(sortingVariants.size).toBeGreaterThan(18);
    for (const row of sortingVariants) expect(reconciliation).toContain(row);
  });

  it('guides every hash-map alternative in each published language', () => {
    const start = seed.indexOf('with authored_method_guides(');
    const update = seed.indexOf(') update learn.solutions as solutions', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', update) + 1);
    const hashVariants = new Set(
      [
        ...seed.matchAll(
          /^\s+\('(prep-hash-maps-[^']+)', '(go|java|python)', '(variants\/[^']+)'/gm,
        ),
      ].map(([, problemId, language, file]) => `'${problemId}', '${language}', '${file}'`),
    );

    expect(hashVariants.size).toBeGreaterThan(30);
    for (const row of hashVariants) expect(reconciliation).toContain(row);
  });

  it('guides every streams and I/O alternative in each published language', () => {
    const start = seed.indexOf('with authored_method_guides(');
    const update = seed.indexOf(') update learn.solutions as solutions', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', update) + 1);
    const streamVariants = new Set(
      [
        ...seed.matchAll(
          /^\s+\('(prep-streams-io-[^']+)', '(go|java|python)', '(variants\/[^']+)'/gm,
        ),
      ].map(([, problemId, language, file]) => `'${problemId}', '${language}', '${file}'`),
    );

    expect(streamVariants.size).toBeGreaterThan(30);
    for (const row of streamVariants) expect(reconciliation).toContain(row);
  });

  it('updates only exact old source code and guides corrected alternatives', () => {
    const corrections = seed.slice(
      seed.indexOf('update learn.solutions\nset code ='),
      seed.indexOf('delete from learn.solutions\nwhere problem_id ='),
    );
    expect(corrections.match(/update learn\.solutions\nset code =/g)).toHaveLength(50);
    expect(corrections).toContain("and md5(code) = '2828eb757eddb0b144ebe49a8c13dc6f'");
    expect(corrections).toContain("and md5(code) = '23864ec4e0966c59254c3a1454975388'");
    expect(corrections).toContain("and md5(code) = '09898dd2e0400dd5e53549aac8eb3083'");
    expect(corrections).toContain("and md5(code) = 'e724a656931d831c88f82c789ac1bb05'");
    expect(corrections).toContain("and md5(code) = '5db08bf84a1e9e3ab7037538bbb7c6b2'");
    expect(corrections).toContain("and md5(code) = '795492b72b1b1180f8f4be3191b3c6b9'");
    expect(corrections).toContain("and md5(code) = '53c1e899ccabcde84bd46c29a0e7193d'");
    expect(corrections).toContain("and md5(code) = 'a8b285734a905ba02cafa0ec2265cbfd'");
    expect(corrections).toContain("and md5(code) = 'c7c6d37f2014c41a769028dc6225e8e5'");
    expect(corrections).toContain("and md5(code) = '316e2f74f9771b1721cfb99ee8b09fac'");
    expect(corrections).toContain("and md5(code) = 'cbdcbf0b1f5578542859689ae79eeb88'");
    expect(corrections).toContain("and md5(code) = '179d3e44e7998654ab895008326ce9dd'");
    expect(corrections).toContain("and md5(code) = '47793d44cf17b01e8518b0deaf0004fc'");
    expect(corrections).toContain("and md5(code) = '7650318e3a86e26cb8de306500e72697'");
    expect(corrections).toContain("and md5(code) = '4f24acfd9e508f36e8bff26b55c5d767'");
    expect(corrections).toContain("and md5(code) = '4509d95382d5fea52a029b736870c7b1'");
    expect(corrections).toContain("and md5(code) = 'e24dee74503b2e101d2c36a4bac341bb'");
    expect(corrections).toContain("and md5(code) = 'b8e6ae17964b9563a2e69a99b0fd53eb'");
    expect(corrections).toContain("and md5(code) = 'e390bd82f035b1e1427cd8b1bc12a7a3'");
    expect(corrections).toContain("and md5(code) = 'ee739d88167bbeeafc55d70665efb5ed'");
    expect(corrections).toContain("and md5(code) = '69bb343647a197887a1eabc4ec37e2dc'");
    expect(corrections).toContain("and md5(code) = '044aa1c26325e6956f00090d134a06f1'");
    expect(corrections).toContain("and md5(code) = '0954519091f92b2b6e95c06904ad3a70'");
    expect(corrections).toContain("and md5(code) = 'af3ae82c53f89498cb92728eae333af1'");
    expect(corrections).toContain("and md5(code) = 'd1c7ce9984de353d9cc8e96c8e1991ce'");
    expect(corrections).toContain("and md5(code) = 'd1c0505f8ac032e39089175081179053'");
    expect(corrections).toContain("and md5(code) = 'e0fedd4b9642640db2816b023137db92'");
    expect(corrections).toContain("and md5(code) = '6acd934df95a320a64e86db2113dddf1'");
    expect(corrections).toContain("and md5(code) = '7a0e2803e8ff166d8cac8cd163323369'");
    expect(corrections).toContain("and md5(code) = '3001338eaa9b87c230613e50f6a78514'");
    expect(corrections).toContain("and md5(code) = 'eb34a1a52c434a5027c3a4a37f71316e'");
    expect(corrections).toContain("and md5(code) = 'bec6495bd9f46d18d10e73c964a03243'");
    expect(seed).toContain(
      "'prep-math-convert-decimal-to-base-n', 'go', 'variants/recursive-remainder-builder.go', 'recursive-remainder-builder'",
    );
    expect(seed).toContain(
      "'prep-math-reverse-number', 'java', 'variants/string-digit-reversal.java', 'string-digit-reversal'",
    );
    expect(seed).toContain(
      "'prep-math-sum-of-digits', 'go', 'variants/string-digit-scan.go', 'string-digit-scan'",
    );
    expect(seed).toContain('digits[-(n%base)]');
  });

  it('refreshes source-managed rows while protecting admin revisions', () => {
    expect(seed).toContain(`not exists (
        select 1 from learn.content_item_revisions r
        where r.item_id = items.id and r.action not in ('created', 'source-sync')
      )`);
    expect(seed).toContain('items.learning_objectives, items.content_version, items.pass_pct');
    expect(seed).toContain(
      'excluded.learning_objectives, excluded.content_version, excluded.pass_pct',
    );
    expect(seed).toContain('when not exists (');
    expect(seed).toContain('then excluded.lesson_body');
  });

  it('ships the Arrays checkpoint body in the seed', () => {
    const row = seed.split('\n').find((line) => line.startsWith("  ('arrays-checkpoint', "));

    expect(row).toContain("'quiz'");
    expect(row).toContain('"kind":"checkpoint"');
    expect(row).toContain('"questions":[');
  });

  it('ships every authored notebook exchange and preserves edited lesson blocks', () => {
    const expected = Object.entries(NOTEBOOK_LESSON_AUTHORING_CONTENT)
      .filter(([id, content]) => hasLesson(id) && content.comic)
      .map(([id]) => id)
      .sort();
    const start = seed.indexOf('with authored_notebook_comics(');
    const end = seed.indexOf(') update learn.items as items', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', end) + 1);
    const actual = [...seed.slice(start, end).matchAll(/^\s+\('([^']+)', '\{/gm)]
      .map(([, id]) => id)
      .sort();
    expect(actual).toEqual(expected);
    expect(reconciliation).toContain("where block->>'kind' = 'callout'");
    expect(reconciliation).toContain("and not (items.lesson_body ? 'notebookComic')");
    const bootstrap = seed
      .split('\n')
      .find((line) => line.startsWith("  ('pattern-two-pointers', 'algorithm-patterns'"));
    expect(bootstrap).toContain('"notebookComic":');
  });

  it('delivers authored notebook figures and quizzes only onto unchanged lesson blocks', () => {
    const expected = Object.entries(NOTEBOOK_LESSON_AUTHORING_CONTENT)
      .filter(
        ([id, content]) => hasLesson(id) && Object.keys(content).some((key) => key !== 'comic'),
      )
      .map(([id]) => id)
      .sort();
    const start = seed.indexOf('with authored_notebook_content(');
    const end = seed.indexOf(') update learn.items as items', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', end) + 1);
    const actual = [...seed.slice(start, end).matchAll(/^\s+\('([^']+)', '\[/gm)]
      .map(([, id]) => id)
      .sort();
    expect(actual).toEqual(expected);
    expect(reconciliation).toContain(
      "items.lesson_body->'blocks' = authored_notebook_content.source_blocks",
    );
    expect(reconciliation).toContain("and not (items.lesson_body ? 'notebookContent')");
    const bootstrap = seed
      .split('\n')
      .find((line) => line.startsWith("  ('pattern-two-pointers', 'algorithm-patterns'"));
    expect(bootstrap).toContain('"notebookContent":');
    expect(bootstrap).toContain('"quiz":');
  });

  it('delivers authored lessonBook study extras (animation, doodles, game, similar) onto unchanged lesson blocks', () => {
    const expected = Object.keys(NOTEBOOK_LESSON_AUTHORING_BOOK)
      .filter((id) => hasLesson(id))
      .sort();
    expect(expected.length).toBeGreaterThanOrEqual(91);
    const start = seed.indexOf('with authored_lesson_book(');
    const end = seed.indexOf(') update learn.items as items', start);
    const reconciliation = seed.slice(start, seed.indexOf(';\n', end) + 1);
    const actual = [...seed.slice(start, end).matchAll(/^\s+\('([^']+)', '\[/gm)]
      .map(([, id]) => id)
      .sort();
    expect(actual).toEqual(expected);
    expect(reconciliation).toContain(
      "items.lesson_body->'blocks' = authored_lesson_book.source_blocks",
    );
    expect(reconciliation).toContain(
      "items.lesson_body->'lessonBook' is distinct from authored_lesson_book.book",
    );
    expect(seed).toContain(
      'with historical_lesson_blocks(item_id, prior_md5s, next_blocks) as (values',
    );
    expect(seed).toContain(
      "and md5((items.lesson_body->'blocks')::text) = any(historical_lesson_blocks.prior_md5s);",
    );
    const bootstrap = seed
      .split('\n')
      .find((line) => line.startsWith("  ('pattern-two-pointers', 'algorithm-patterns'"));
    expect(bootstrap).toContain('"lessonBook":');
    expect(bootstrap).toContain('"animation":');
    expect(bootstrap).toContain('"doodles":');
    expect(bootstrap).toContain('"game":"two-pointers"');
  });

  it('upgrades corrected dialogue only when its previous comic still matches', () => {
    for (const id of ['pattern-bit-manipulation', 'pattern-union-find', 'pattern-dijkstra']) {
      expect(seed).toContain(
        `where items.id = '${id}'\n  and items.kind = 'reading'\n  and items.lesson_body->'notebookComic' = `,
      );
    }
  });

  it('corrects the sliding-window lesson only where the old copy still matches', () => {
    const invariantStart = seed.indexOf(
      "set lesson_body = jsonb_set(items.lesson_body, '{blocks,1,text}'",
    );
    const invariantUpdate = seed.slice(invariantStart, seed.indexOf(';\n', invariantStart) + 1);
    expect(invariantUpdate).toContain("where items.id = 'pattern-sliding-window'");
    expect(invariantUpdate).toContain("items.lesson_body #>> '{blocks,1,title}' = 'The invariant'");
    expect(invariantUpdate).toContain(
      "items.lesson_body #>> '{blocks,1,text}' = 'Whenever you measure the answer",
    );
    expect(invariantUpdate).toContain('non-negative');

    const comicStart = seed.indexOf(
      "set lesson_body = jsonb_set(items.lesson_body, '{notebookComic}'",
      invariantStart + invariantUpdate.length,
    );
    const comicUpdate = seed.slice(comicStart, seed.indexOf(';\n', comicStart) + 1);
    expect(comicUpdate).toContain("where items.id = 'pattern-sliding-window'");
    expect(comicUpdate).toContain("items.lesson_body->'notebookComic' = ");
    expect(comicUpdate).toContain('best=6 (sum=14, limit=7)');
    expect(comicUpdate).toContain('best=4 (sum=9, limit=7)');
  });

  it('corrects array pattern claims without replacing edited lesson bodies', () => {
    expect(seed).toContain(
      "items.lesson_body #>> '{blocks,6,items,0}' = '**Converging** — pointers start at opposite ends and move toward each other. Needs sorted",
    );
    expect(seed).toContain(
      "items.lesson_body #>> '{blocks,5,text}' = 'The shrink condition decides the problem you are solving.",
    );
    expect(seed).toContain(
      "items.lesson_body #>> '{blocks,7,items,1}' = '**Shortest / smallest** — grow until _P_ first holds",
    );
    expect(seed).toContain(
      "items.lesson_body #>> '{blocks,8,points,2}' = 'Shrink-while-invalid finds the longest window",
    );
    expect(seed).toContain('palindrome checks compare mirrored characters');
    expect(seed).toContain('These rules need a monotone constraint');
  });

  it('corrects the binary-search end sentinel without replacing edited lessons', () => {
    expect(seed).toContain(
      "items.lesson_body #>> '{blocks,2,text}' = 'Use `[lo, hi)` — `lo` included",
    );
    expect(seed).toContain(
      "items.lesson_body #>> '{blocks,4,code}' = 'func lowerBound(a []int, target int) int",
    );
    expect(seed).toContain(
      "items.summary = 'One loop invariant kills every off-by-one: the answer always lives in [lo, hi).'",
    );
    expect(seed).toContain('the first qualifying index, or `len(a)` when none qualifies');
    expect(seed).toContain('first index with a[i] >= target, or len(a)');
  });

  it('states finite bounds and predicate cost in the binary-search lesson', () => {
    expect(seed).toContain("items.lesson_body #>> '{blocks,3,title}' = 'The only precondition'");
    expect(seed).toContain("items.lesson_body #>> '{blocks,4,code}' = '// firstTrue returns");
    expect(seed).toContain(
      "items.summary = 'Any question that flips from no to yes exactly once can be binary searched.'",
    );
    expect(seed).toContain('cost of each predicate call also counts toward total runtime');
    expect(seed).toContain('Requires 0 <= lo <= hi so midpoint arithmetic stays in range');
  });

  it('replaces the generic Kruskal quiz only when every old answer is intact', () => {
    const idAt = seed.indexOf("questions.id = 'union-find::hard-pitfall'");
    const correction = seed.slice(
      seed.lastIndexOf('with eligible as (', idAt),
      seed.indexOf(';\n', idAt) + 1,
    );
    expect(correction).toContain(
      'questions.prompt = \'Which pitfall most often breaks a solution to "Union-Find · Kruskal MST"?\'',
    );
    expect(correction).toContain(
      "choice.label = 'Forgetting an empty or single-element — common failure mode'",
    );
    expect(correction.match(/and exists \(/g)).toHaveLength(4);
    expect(correction).toContain(
      '(select count(*) from learn.quiz_choices as choice where choice.question_id = questions.id) = 4',
    );
    expect(correction).toContain('A two-edge forest; no spanning tree exists.');
    expect(seed).toContain('Four accepted edges connect all five vertices, for total weight 16.');
  });

  it('replaces the truncated cycle-detection quiz only when the old answers match', () => {
    const idAt = seed.indexOf("questions.id = 'linked-list-cycle::easy-goal'");
    const correction = seed.slice(
      seed.lastIndexOf('with eligible as (', idAt),
      seed.indexOf(';\n', idAt) + 1,
    );
    expect(correction.match(/and exists \(/g)).toHaveLength(4);
    expect(correction).toContain(
      "choice.label = 'Run two pointers — a slow tortoise (1 — matches the problem goal'",
    );
    expect(correction).toContain(
      'questions.prompt = \'What is "Linked list cycle" primarily asking you to do?\'',
    );
    expect(seed).toContain('fast != null && fast.Next != null');
    expect(seed).toContain('Pointer identity proves a cycle');
  });

  it('replaces the generic fixed-window pitfall with a negative-sum case', () => {
    const idAt = seed.indexOf("questions.id = 'max-subarray-sum-k::hard-pitfall'");
    const correction = seed.slice(
      seed.lastIndexOf('with eligible as (', idAt),
      seed.indexOf(';\n', idAt) + 1,
    );
    expect(correction.match(/and exists \(/g)).toHaveLength(4);
    expect(correction).toContain(
      "choice.label = 'Mutating shared state across iterations — common failure mode'",
    );
    expect(correction).toContain('The two valid window sums are -11 and -9.');
    expect(seed).toContain(
      'When k equals the array length, the seeded first window is also the last.',
    );
  });

  it('replaces the generic unique-substring pitfall with the left-boundary case', () => {
    const idAt = seed.indexOf("questions.id = 'longest-substring::hard-pitfall'");
    const correction = seed.slice(
      seed.lastIndexOf('with eligible as (', idAt),
      seed.indexOf(';\n', idAt) + 1,
    );
    expect(correction.match(/and exists \(/g)).toHaveLength(4);
    expect(correction).toContain(
      "choice.label = 'Using the wrong comparison when ties — common failure mode'",
    );
    expect(correction).toContain('left must never move backward');
    expect(seed).toContain('Keep left at 2; the old');
  });

  it('replaces the generic trie quiz with terminal-node reasoning', () => {
    const idAt = seed.indexOf("questions.id = 'trie::hard-pitfall'");
    const correction = seed.slice(
      seed.lastIndexOf('with eligible as (', idAt),
      seed.indexOf(';\n', idAt) + 1,
    );
    expect(correction.match(/and exists \(/g)).toHaveLength(4);
    expect(correction).toContain(
      "choice.label = 'Leaking O(n) extra memory unnecessarily — common failure mode'",
    );
    expect(correction).toContain('terminal flag');
    expect(seed).toContain('A path proves a prefix exists.');
  });

  it('replaces generic sorting quizzes only when their old choices match', () => {
    for (const [problemId, oldChoice, detail] of [
      [
        'insertion-sort',
        'Mixing up inclusive vs exclusive ranges — common failure mode',
        'four passes shift 1, 2, 3, and 4 elements',
      ],
      [
        'selection-sort',
        'Mixing up inclusive vs exclusive ranges — common failure mode',
        'two equal-key values changed relative order',
      ],
      [
        'merge-sort',
        'Forgetting an empty or single-element — common failure mode',
        'Each pass merges across the array',
      ],
      [
        'quick-sort',
        'Off-by-one bounds on the loop — common failure mode',
        'initial range for an empty slice',
      ],
      [
        'heap-sort',
        'Using the wrong comparison when ties — common failure mode',
        'sorted tail out of later heap repairs',
      ],
      [
        'n-queens',
        'Returning early before the full scan — common failure mode',
        'Restoring the row to -1',
      ],
    ]) {
      const idAt = seed.indexOf("questions.id = '" + problemId + "::hard-pitfall'");
      const correction = seed.slice(
        seed.lastIndexOf('with eligible as (', idAt),
        seed.indexOf(';\n', idAt) + 1,
      );
      expect(correction.match(/and exists \(/g)).toHaveLength(4);
      expect(correction).toContain("choice.label = '" + oldChoice + "'");
      expect(correction).toContain(detail);
    }
  });

  it('upgrades the binary carry quiz only when each legacy answer still matches', () => {
    const id = 'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation';
    const hardAt = seed.indexOf("questions.id = '" + id + "::hard-complexity'");
    const hard = seed.slice(
      seed.lastIndexOf('with eligible as (', hardAt),
      seed.indexOf(';\n', hardAt) + 1,
    );
    expect(hard.match(/and exists \(/g)).toHaveLength(4);
    expect(hard).toContain(
      "questions.explain = 'O(n). O(1). Number Of Steps To Reduce A Number In Binary Representation To One'",
    );
    expect(hard).toContain('The trailing 1 costs two steps');

    const coreAt = seed.indexOf("questions.id = '" + id + "::medium-core'");
    const core = seed.slice(
      seed.lastIndexOf('with eligible as (', coreAt),
      seed.indexOf(';\n', coreAt) + 1,
    );
    expect(core).toContain(
      "questions.explain = 'Number Of Steps To Reduce A Number In Binary Representation To One'",
    );
    expect(core).toContain('The next effective bit is 0+1=1');
  });

  it('ships canonical learner-facing titles for readings and checkpoints', () => {
    const reading = seed
      .split('\n')
      .find((line) => line.startsWith("  ('database-ranking-within-groups', "));
    const checkpoint = seed
      .split('\n')
      .find((line) => line.startsWith("  ('database-checkpoint', "));

    expect(reading).toContain("'Ranking within groups with window functions'");
    expect(checkpoint).toContain("'Database checkpoint'");
  });

  it('preserves learner-facing objective casing', () => {
    const row = seed
      .split('\n')
      .find((line) => line.startsWith("  ('pattern-two-pointers', 'algorithm-patterns'"));

    expect(row).toContain('Recognize when Two pointers applies and run its canonical Go version.');
    expect(row).toContain('Apply this pattern rule:');
  });

  it('exports story overlays through canonical aliases', () => {
    const row = seed.split('\n').find((line) => line.startsWith("  ('imp-24-number-of-islands', "));

    expect(row).toContain("'graphs-coast'");
    expect(row).toContain('Flood each unvisited land cell');
  });

  it('retires legacy duplicate routes without deleting learning records', () => {
    expect(seed).toContain('set archived_at = coalesce(archived_at, now()),');
    expect(seed).toContain('published_at = null');
    expect(seed).toContain("'prep-strings-is-palindrome'");
    expect(seed).toContain(
      "'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation-'",
    );
    expect(seed).not.toContain('delete from learn.items');
    expect(seed).not.toContain('delete from public.items');
  });

  it('retires duplicate routes unconditionally, not only source-managed ones', () => {
    // The revision guard protects admin CONTENT edits. Applying it to the
    // retirement meant an import that wrote an `updated` revision right after
    // `created` — which every import does — pinned its duplicate as published
    // forever. That is how the trailing-hyphen twin survived (db/migrations/197).
    const retirement = seed.slice(
      seed.indexOf('update learn.items as items\nset archived_at = coalesce'),
    );
    const statement = retirement.slice(0, retirement.indexOf(';') + 1);

    expect(statement).toContain(
      "'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation-'",
    );
    expect(statement).not.toContain('content_item_revisions');
  });

  it('reconciles canonical difficulty and deterministic ordering', () => {
    expect(seed).toContain('difficulty = excluded.difficulty');
    expect(seed).toContain('do update set sort_order = excluded.sort_order');
    expect(seed).toContain('sort_order = excluded.sort_order');
  });

  it('ships matching BFS encode and decode logic for the level-order tree codec', () => {
    expect(seed).toContain('q = append(q, node.Left, node.Right)');
    expect(seed).toContain('for head := 0; head < len(q) && idx < len(vals); head++');
    expect(seed).toContain('parent.Left = &TreeNode{Val: atoi(vals[idx])}');
    expect(seed).toContain('parent.Right = &TreeNode{Val: atoi(vals[idx])}');
    expect(seed).not.toMatch(/rebuild by preorder index|recursive index walk/);
  });

  it('does not ship clipped prep explanations', () => {
    expect(seed).not.toContain('seed {0 -1} fo');
    expect(seed).not.toMatch(/\(decr(?:['"`]|$)/);
    expect(seed).not.toContain('append remaining dest p');
  });

  it('does not ship stale or truncated prep titles', () => {
    expect(seed).not.toMatch(/Covert\s+integer to roman numeral/i);
    expect(seed).not.toMatch(/Add spaces around parentheses i[n](?!(?: a String|[-a-z]))/i);
    expect(seed).not.toMatch(/Min insertions to form pali[n]-?(?![a-z])/i);
    expect(seed).not.toMatch(/Find distinct palindromic su[b]-?(?![a-z])/i);
  });
});
