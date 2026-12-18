/**
 * Reviewed solution code corrections, alternative approach labels, method
 * guides, and primary space-complexity reconciliation SQL for
 * `export-content-sql.mts`.
 */
import { createHash } from 'node:crypto';
import {
  PRIMARY_SOLUTION_SPACE_COMPLEXITY_OVERRIDES,
  SOLUTION_METHOD_GUIDES,
} from '../solutionMethodGuides.mts';
import { cleanText, q, type SolRow } from './exportContentSqlHelpers.mts';

const sourceCodeCorrections = [
  {
    problemId: 'imp-3-remove-invalid-parentheses',
    lang: 'java',
    file: 'variants/stack-index-filter.java',
    oldMd5: '2828eb757eddb0b144ebe49a8c13dc6f',
  },
  {
    problemId: 'imp-3-remove-invalid-parentheses',
    lang: 'python',
    file: 'variants/stack-index-filter.py',
    oldMd5: '23864ec4e0966c59254c3a1454975388',
  },
  {
    problemId: 'prep-math-convert-decimal-to-base-n',
    lang: 'go',
    file: 'solution.go',
    oldMd5: '09898dd2e0400dd5e53549aac8eb3083',
  },
  {
    problemId: 'prep-math-convert-decimal-to-base-n',
    lang: 'go',
    file: 'variants/recursive-remainder-builder.go',
    oldMd5: '74e75e3b6f9be131b150ca6e79b81afc',
  },
  {
    problemId: 'prep-math-convert-decimal-to-base-n',
    lang: 'java',
    file: 'Solution.java',
    oldMd5: 'e724a656931d831c88f82c789ac1bb05',
  },
  {
    problemId: 'prep-math-convert-decimal-to-base-n',
    lang: 'java',
    file: 'variants/recursive-remainder-builder.java',
    oldMd5: 'a40e0e6003ae26762b7e762e65d3b5b1',
  },
  {
    problemId: 'prep-math-convert-decimal-to-base-n',
    lang: 'python',
    file: 'variants/recursive-remainder-builder.py',
    oldMd5: '5db08bf84a1e9e3ab7037538bbb7c6b2',
  },
  {
    problemId: 'prep-math-sum-of-digits',
    lang: 'go',
    file: 'solution.go',
    oldMd5: '795492b72b1b1180f8f4be3191b3c6b9',
  },
  {
    problemId: 'prep-math-sum-of-digits',
    lang: 'go',
    file: 'variants/string-digit-scan.go',
    oldMd5: '0af4e5cdd0a473ad58e9213103eb1870',
  },
  {
    problemId: 'prep-math-sum-of-digits',
    lang: 'java',
    file: 'Solution.java',
    oldMd5: '0bb856d47b651b2dc7d552c002386c5e',
  },
  {
    problemId: 'prep-math-sum-of-digits',
    lang: 'java',
    file: 'variants/string-digit-scan.java',
    oldMd5: '342fe8c279a00939808b502ec027f410',
  },
  {
    problemId: 'prep-math-reverse-number',
    lang: 'go',
    file: 'solution.go',
    oldMd5: '53c1e899ccabcde84bd46c29a0e7193d',
  },
  {
    problemId: 'prep-math-reverse-number',
    lang: 'java',
    file: 'Solution.java',
    oldMd5: 'b6dc9c53f8eba369a9d100a4bb4a004a',
  },
  {
    problemId: 'prep-math-reverse-number',
    lang: 'java',
    file: 'variants/string-digit-reversal.java',
    oldMd5: 'aa7f1abe2d5414d761b3c8397f845898',
  },
  {
    problemId: 'prep-math-reverse-number',
    lang: 'python',
    file: 'solution.py',
    oldMd5: '92aa9b4859ae122342893ab11efd7712',
  },
  {
    problemId: 'prep-math-reverse-number',
    lang: 'python',
    file: 'variants/string-digit-reversal.py',
    oldMd5: 'a8b285734a905ba02cafa0ec2265cbfd',
  },
  {
    problemId: 'prep-math-random-number',
    lang: 'go',
    file: 'variants/seeded-linear-congruential-draw.go',
    oldMd5: 'c7c6d37f2014c41a769028dc6225e8e5',
  },
  {
    problemId: 'prep-math-random-number',
    lang: 'java',
    file: 'variants/seeded-linear-congruential-draw.java',
    oldMd5: '3cc9fa53e5979a925f6cc11ab2ea950e',
  },
  {
    problemId: 'prep-math-random-number',
    lang: 'python',
    file: 'variants/seeded-linear-congruential-draw.py',
    oldMd5: '010c8e08da50b5296eafac91fb685574',
  },
  {
    problemId: 'prep-math-random-number-not-in-array',
    lang: 'go',
    file: 'variants/blacklist-remapping.go',
    oldMd5: 'a74a6d49ebcd9d897150ce561ba8ba58',
  },
  {
    problemId: 'prep-math-random-number-not-in-array',
    lang: 'java',
    file: 'variants/blacklist-remapping.java',
    oldMd5: '084545323c34ace31f9de2e751ece677',
  },
  {
    problemId: 'prep-math-random-number-not-in-array',
    lang: 'python',
    file: 'variants/blacklist-remapping.py',
    oldMd5: '316e2f74f9771b1721cfb99ee8b09fac',
  },
  {
    problemId: 'prep-strings-find-repeated-substrings-size-k',
    lang: 'go',
    file: 'variants/rolling-hash.go',
    oldMd5: 'cbdcbf0b1f5578542859689ae79eeb88',
  },
  {
    problemId: 'prep-strings-find-repeated-substrings-size-k',
    lang: 'java',
    file: 'variants/collision-checked-rolling-hash.java',
    oldMd5: 'deb29005f0d3530580f52d3b5b959d15',
  },
  {
    problemId: 'prep-strings-find-repeated-substrings-size-k',
    lang: 'python',
    file: 'variants/collision-checked-rolling-hash.py',
    oldMd5: '82c7508b970a3931e2b5d72fadde551b',
  },
  {
    problemId: 'prep-strings-valid-number',
    lang: 'go',
    file: 'variants/regular-expression.go',
    oldMd5: '73d9d7d8dbcf3f1a3da1325c9963a1d2',
  },
  {
    problemId: 'prep-strings-valid-number',
    lang: 'java',
    file: 'variants/regular-expression-validator.java',
    oldMd5: '179d3e44e7998654ab895008326ce9dd',
  },
  {
    problemId: 'prep-strings-valid-number',
    lang: 'python',
    file: 'variants/regular-expression-validator.py',
    oldMd5: '2a08a30dcf15fa7ce59f9c83eee25bbe',
  },
  {
    problemId: 'prep-strings-word-wrap',
    lang: 'go',
    file: 'variants/top-down-dp.go',
    oldMd5: '47793d44cf17b01e8518b0deaf0004fc',
  },
  {
    problemId: 'prep-strings-word-wrap',
    lang: 'java',
    file: 'variants/top-down-layout.java',
    oldMd5: 'e9a0f990634feab2dfd0d32017fe6297',
  },
  {
    problemId: 'prep-strings-word-wrap',
    lang: 'python',
    file: 'variants/top-down-layout.py',
    oldMd5: '744fb4aba8f9b5e37fe5dd19d2002609',
  },
  {
    problemId: 'prep-linked-lists-last-men-standing',
    lang: 'go',
    file: 'variants/josephus-recurrence.go',
    oldMd5: '7650318e3a86e26cb8de306500e72697',
  },
  {
    problemId: 'prep-linked-lists-last-men-standing',
    lang: 'java',
    file: 'variants/josephus-recurrence.java',
    oldMd5: '4f24acfd9e508f36e8bff26b55c5d767',
  },
  {
    problemId: 'prep-intervals-count-intervals-range',
    lang: 'go',
    file: 'variants/endpoint-event-sweep.go',
    oldMd5: '4509d95382d5fea52a029b736870c7b1',
  },
  {
    problemId: 'prep-intervals-count-intervals-range',
    lang: 'java',
    file: 'variants/inclusive-endpoint-event-sweep.java',
    oldMd5: 'e24dee74503b2e101d2c36a4bac341bb',
  },
  {
    problemId: 'prep-prefix-sum-array-manipulation',
    lang: 'go',
    file: 'variants/event-map-sweep.go',
    oldMd5: 'b8e6ae17964b9563a2e69a99b0fd53eb',
  },
  {
    problemId: 'prep-prefix-sum-array-manipulation',
    lang: 'java',
    file: 'variants/event-map-sweep.java',
    oldMd5: 'e390bd82f035b1e1427cd8b1bc12a7a3',
  },
  {
    problemId: 'prep-prefix-sum-array-manipulation',
    lang: 'python',
    file: 'variants/event-map-sweep.py',
    oldMd5: 'ee739d88167bbeeafc55d70665efb5ed',
  },
  {
    problemId: 'prep-hash-maps-find-year-with-most-population',
    lang: 'go',
    file: 'variants/birth-death-sweep.go',
    oldMd5: '69bb343647a197887a1eabc4ec37e2dc',
  },
  {
    problemId: 'prep-hash-maps-find-year-with-most-population',
    lang: 'java',
    file: 'variants/separate-birth-death-sweep.java',
    oldMd5: '044aa1c26325e6956f00090d134a06f1',
  },
  {
    problemId: 'prep-hash-maps-find-year-with-most-population',
    lang: 'python',
    file: 'variants/separate-birth-death-sweep.py',
    oldMd5: '0954519091f92b2b6e95c06904ad3a70',
  },
  {
    problemId: 'prep-hash-maps-remove-duplicate-contacts',
    lang: 'go',
    file: 'variants/email-component-graph.go',
    oldMd5: 'af3ae82c53f89498cb92728eae333af1',
  },
  {
    problemId: 'prep-hash-maps-remove-duplicate-contacts',
    lang: 'java',
    file: 'variants/email-component-graph-traversal.java',
    oldMd5: 'd1c7ce9984de353d9cc8e96c8e1991ce',
  },
  {
    problemId: 'prep-hash-maps-remove-duplicate-contacts',
    lang: 'python',
    file: 'variants/email-component-graph-traversal.py',
    oldMd5: 'd1c0505f8ac032e39089175081179053',
  },
  {
    problemId: 'prep-streams-io-add-spaces-around-parentheses-in',
    lang: 'go',
    file: 'variants/replace-and-collapse-tokens.go',
    oldMd5: 'e0fedd4b9642640db2816b023137db92',
  },
  {
    problemId: 'prep-streams-io-add-spaces-around-parentheses-in',
    lang: 'java',
    file: 'variants/replace-and-collapse-tokens.java',
    oldMd5: '6acd934df95a320a64e86db2113dddf1',
  },
  {
    problemId: 'prep-streams-io-add-spaces-around-parentheses-in',
    lang: 'python',
    file: 'variants/replace-and-collapse-tokens.py',
    oldMd5: '7a0e2803e8ff166d8cac8cd163323369',
  },
  {
    problemId: 'prep-streams-io-count-words-in-file',
    lang: 'java',
    file: 'variants/whole-file-field-split.java',
    oldMd5: '3001338eaa9b87c230613e50f6a78514',
  },
  {
    problemId: 'prep-streams-io-find-files-size-larger-than-5m',
    lang: 'go',
    file: 'variants/walk-dir-size-filter.go',
    oldMd5: 'eb34a1a52c434a5027c3a4a37f71316e',
  },
  {
    problemId: 'prep-streams-io-find-files-size-larger-than-5m',
    lang: 'python',
    file: 'variants/walk-dir-size-filter.py',
    oldMd5: 'bec6495bd9f46d18d10e73c964a03243',
  },
] as const;

export function emitSolutionReconciliationSql(L: string[], solRows: readonly SolRow[]): void {
  for (const correction of sourceCodeCorrections) {
    const solution = solRows.find(
      (row) =>
        row.problemId === correction.problemId &&
        row.lang === correction.lang &&
        row.file === correction.file,
    );
    if (!solution) {
      throw new Error(
        `Missing corrected solution ${correction.problemId}/${correction.lang}/${correction.file}`,
      );
    }
    L.push(`update public.solutions
set code = ${q(solution.code)}
where problem_id = ${q(correction.problemId)}
  and language = ${q(correction.lang)}
  and file = ${q(correction.file)}
  and md5(code) = ${q(correction.oldMd5)};`);
    L.push('');
  }

  // Retire the source version that recurses despite this problem requiring iteration.
  // The code digests preserve any variant whose implementation was edited in Content Studio.
  L.push(`delete from public.solutions
where problem_id = 'prep-trees-binary-tree-traversal-iteratively'
  and (language, file, md5(code)) in (
    ('go', 'variants/recursive.go', '90904bf82c6742bfe3a594b9eda8a315'),
    ('java', 'variants/recursive-inorder.java', '0be975ceb550856b91c4c6bc61df9b7d'),
    ('python', 'variants/recursive-inorder.py', '238714109984deb70dae26aa81b09d0f')
  );`);
  L.push('');

  const authoredAlternatives = solRows.filter(
    (solution) => solution.approachId && solution.approachLabel,
  );
  if (authoredAlternatives.length) {
    L.push('with authored(problem_id, language, file, approach_id, approach_label) as (values');
    authoredAlternatives.forEach((solution, index) => {
      L.push(
        `  (${q(solution.problemId)}, ${q(solution.lang)}, ${q(solution.file)}, ${q(solution.approachId)}, ${q(solution.approachLabel)})${index === authoredAlternatives.length - 1 ? '' : ','}`,
      );
    });
    L.push(`) update public.solutions as solutions
set approach_id = authored.approach_id,
    approach_label = authored.approach_label
from authored
where solutions.problem_id = authored.problem_id
  and solutions.language = authored.language
  and solutions.file = authored.file
  and solutions.approach_id is null
  and solutions.approach_label is null;`);
    L.push('');
  }

  const authoredMethodGuides = solRows.flatMap((solution) => {
    const guide = solution.approachId
      ? SOLUTION_METHOD_GUIDES[solution.problemId]?.[solution.approachId]
      : undefined;
    if (!guide) return [];
    const language = guide.languages?.[solution.lang];
    return [
      {
        ...solution,
        summary: [guide.summary, language?.note].filter(Boolean).join(' '),
        time: language?.time ?? guide.time,
        space: language?.space ?? guide.space,
      },
    ];
  });
  const missingMethodGuides = solRows
    .filter(
      (solution) =>
        solution.approachId && !SOLUTION_METHOD_GUIDES[solution.problemId]?.[solution.approachId],
    )
    .map((solution) => [solution.problemId, solution.approachId, solution.lang].join(':'));
  if (missingMethodGuides.length) {
    throw new Error(
      'Alternative solutions missing method guides: ' + missingMethodGuides.join(', '),
    );
  }
  const matchedGuideKeys = new Set(
    authoredMethodGuides.map((solution) => `${solution.problemId}:${solution.approachId}`),
  );
  for (const [problemId, guides] of Object.entries(SOLUTION_METHOD_GUIDES)) {
    for (const [approachId, guide] of Object.entries(guides)) {
      if (!matchedGuideKeys.has(`${problemId}:${approachId}`)) {
        throw new Error(`Method guide has no authored solution: ${problemId}:${approachId}`);
      }
      if (![guide.summary, guide.time, guide.space].every((value) => cleanText(value))) {
        throw new Error(`Method guide is incomplete: ${problemId}:${approachId}`);
      }
    }
  }
  if (authoredMethodGuides.length) {
    L.push(
      'with authored_method_guides(problem_id, language, file, approach_id, method_summary, method_time_complexity, method_space_complexity) as (values',
    );
    authoredMethodGuides.forEach((solution, index) => {
      L.push(
        `  (${q(solution.problemId)}, ${q(solution.lang)}, ${q(solution.file)}, ${q(solution.approachId)}, ${q(solution.summary)}, ${q(solution.time)}, ${q(solution.space)})${index === authoredMethodGuides.length - 1 ? '' : ','}`,
      );
    });
    L.push(`) update public.solutions as solutions
set method_summary = coalesce(nullif(solutions.method_summary, ''), authored_method_guides.method_summary),
    method_time_complexity = coalesce(nullif(solutions.method_time_complexity, ''), authored_method_guides.method_time_complexity),
    method_space_complexity = coalesce(nullif(solutions.method_space_complexity, ''), authored_method_guides.method_space_complexity)
from authored_method_guides
where solutions.problem_id = authored_method_guides.problem_id
  and solutions.language = authored_method_guides.language
  and solutions.file = authored_method_guides.file
  and solutions.approach_id = authored_method_guides.approach_id
  and (
    nullif(solutions.method_summary, '') is null
    or nullif(solutions.method_time_complexity, '') is null
    or nullif(solutions.method_space_complexity, '') is null
  );`);
    L.push('');
  }

  const reviewedPrimarySpace = Object.entries(PRIMARY_SOLUTION_SPACE_COMPLEXITY_OVERRIDES).flatMap(
    ([problemId, languages]) =>
      Object.entries(languages).map(([language, space]) => {
        const matches = solRows.filter(
          (solution) =>
            solution.problemId === problemId &&
            solution.lang === language &&
            !solution.file.toLowerCase().startsWith('variants/'),
        );
        if (matches.length !== 1 || !cleanText(space)) {
          throw new Error(`Invalid primary complexity override: ${problemId}/${language}`);
        }
        const solution = matches[0]!;
        return {
          ...solution,
          codeMd5: createHash('md5').update(solution.code).digest('hex'),
          space,
        };
      }),
  );
  if (reviewedPrimarySpace.length) {
    L.push(
      'with reviewed_primary_space(problem_id, language, file, code_md5, method_space_complexity) as (values',
    );
    reviewedPrimarySpace.forEach((solution, index) => {
      L.push(
        `  (${q(solution.problemId)}, ${q(solution.lang)}, ${q(solution.file)}, ${q(solution.codeMd5)}, ${q(solution.space)})${index === reviewedPrimarySpace.length - 1 ? '' : ','}`,
      );
    });
    L.push(`) update public.solutions as solutions
set method_space_complexity = reviewed_primary_space.method_space_complexity
from reviewed_primary_space
where solutions.problem_id = reviewed_primary_space.problem_id
  and solutions.language = reviewed_primary_space.language
  and solutions.file = reviewed_primary_space.file
  and md5(solutions.code) = reviewed_primary_space.code_md5
  and nullif(btrim(solutions.method_space_complexity), '') is null;`);
    L.push('');
  }
}
