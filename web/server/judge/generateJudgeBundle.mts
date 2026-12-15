import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format } from 'prettier';
import { verifyHarnessFreshness, writeHarnessWithCache } from './harnessBundle.mjs';
import type {
  ProblemPlugin,
  RunnerCase,
  RunnerCaseComparator,
  RunnerJsonValue,
} from '@/core/types';
import { buildCatalog } from '@/content/catalog';
import { curatedCourses } from '@/content/courses';
import { omitPromotedReferenceProblems } from '@/content/foundationCourses';
import { mergeCourses } from '@/content/mergeCourses';
import { getPluginMeta } from '@/core/pluginMetaLookup';
import { IMPORTED_COURSES, PREP_COURSES } from '@/plugins/_generated/courses';
import { JAVA_RUNNER_VERIFIED_PROBLEM_IDS } from '@/lib/run/javaRunnerSupport.generated';
import { loadRunnerCompatibilityPlugins } from '../../scripts/runnerCompatibilityCorpus.mts';
import {
  HIDDEN_BUNDLE_KIND,
  HIDDEN_BUNDLE_SCHEMA_VERSION,
  HIDDEN_CORPUS_KIND,
  JUDGE_BUNDLE_SCHEMA_VERSION,
  hiddenBundlePath,
  hiddenCorpusPath,
  sha256Hex,
} from '../../scripts/production-server/judgeArtifacts.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, '../..');
const generatedDir = join(here, 'generated');
const bundlePath = join(generatedDir, 'judge-bundle.json');
const supportPath = join(appRoot, 'src', 'lib', 'run', 'judgeSupport.generated.ts');
const harnessEntry = join(here, 'judgeHarness.entry.ts');
const hiddenPath = hiddenBundlePath(generatedDir, process.env);
const corpusPath = hiddenCorpusPath(resolve(appRoot, '..'), process.env);
const POLICY = 'canonical-v2';
const javaVerified = new Set<string>(JAVA_RUNNER_VERIFIED_PROBLEM_IDS);
const GO_1_16_LANGUAGE_EXCLUSIONS = new Map<string, string>([
  [
    'prep-linked-lists-detect-loop',
    'authoritative inputs require different Go harness shapes; production judge requires one suite',
  ],
]);

function catalogGeneratedAt(): string {
  return '2026-08-17T08:01:57.422Z';
}

// The corpus mixes every plugin's input and state types; the judge reads only shared fields.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CorpusPlugin = ProblemPlugin<any, any>;

type StrongComparator = Exclude<RunnerCaseComparator, { kind: 'predicate' }>;

interface JudgeCase {
  id: string;
  input: RunnerJsonValue;
  comparator: StrongComparator;
  visibility: 'public';
}

/** One case of the private corpus (generate-runner-cases.mts --hidden). */
interface CorpusCase {
  id: string;
  input: RunnerJsonValue;
  comparator: StrongComparator;
}

interface HiddenPin {
  sha256: string;
  problems: string[];
  cases: number;
}

interface JudgeProblem {
  problem_id: string;
  plugin_id: string;
  content_version: string;
  policy: typeof POLICY;
  languages: string[];
  cases: JudgeCase[];
}

function isStrong(comparator: RunnerCaseComparator): comparator is StrongComparator {
  return comparator.kind !== 'predicate';
}

function normalizedLanguage(lang: string | undefined): string {
  const value = (lang ?? '').trim().toLowerCase();
  if (value === 'golang') return 'go';
  if (value === 'py' || value === 'python3') return 'python';
  if (value === 'ts' || value === 'javascript') return 'typescript';
  return value;
}

function verifiedLanguages(plugin: CorpusPlugin): string[] {
  const candidates = [plugin.code, ...(plugin.extraCode ?? [])]
    .filter((item) => item && (item === plugin.code || item.role === 'primary'))
    .map((item) => normalizedLanguage(item?.lang));
  // Explicitly `Set<string>`: TypeScript now infers a type predicate for that
  // filter, which would make this a `Set<'go' | 'python'>` and reject the
  // `languages.add('java')` below — the very case this function exists to add.
  const languages = new Set<string>(
    candidates.filter((lang) => lang === 'go' || lang === 'python'),
  );
  if (GO_1_16_LANGUAGE_EXCLUSIONS.has(plugin.meta.id)) languages.delete('go');
  // The hidden corpus is verified on Go and Python only. Java is offered where
  // its port passes every public case; the certification gate then runs it on
  // the full suite and withdraws it wherever it does not pass.
  if (javaVerified.has(plugin.meta.id)) languages.add('java');
  return [...languages].sort();
}

function catalogProblems() {
  const authoringCatalog = buildCatalog(
    [
      ...mergeCourses(curatedCourses, IMPORTED_COURSES),
      ...omitPromotedReferenceProblems(PREP_COURSES),
    ],
    undefined,
    { getPluginMeta },
    // The judge covers the whole authored corpus, retired twins included: the
    // runner support table and its attestation are keyed on it, and the API
    // maps a retired twin's id to its primary before it ever asks the judge.
    { keepAliasedItems: true },
  );
  const result: Array<{ problemId: string; pluginId: string; contentVersion: string }> = [];
  for (const course of authoringCatalog.courses) {
    for (const topic of course.topics) {
      for (const item of topic.items) {
        if (item.kind !== 'problem') continue;
        result.push({
          problemId: item.id,
          pluginId: item.pluginId ?? item.id,
          // The catalog's own (normalized) version: a bump is certified by
          // regenerating, never silently matched against an older suite.
          contentVersion: item.contentVersion,
        });
      }
    }
  }
  return result;
}

function publicCases(plugin: CorpusPlugin): JudgeCase[] {
  const inputs = new Map(
    (plugin.inputs ?? []).map((input) => [input.id, input.value as RunnerJsonValue]),
  );
  return (plugin.runnerCases ?? []).flatMap((runnerCase: RunnerCase): JudgeCase[] => {
    const input = inputs.get(runnerCase.inputId);
    if (input === undefined || !isStrong(runnerCase.comparator)) return [];
    return [
      {
        id: runnerCase.id,
        input,
        comparator: runnerCase.comparator,
        visibility: 'public',
      },
    ];
  });
}

function readCorpus(): Record<string, CorpusCase[]> | null {
  if (!corpusPath || !existsSync(corpusPath)) return null;
  const corpus = JSON.parse(readFileSync(corpusPath, 'utf8')) as {
    kind?: string;
    problems?: Record<string, CorpusCase[]>;
  };
  if (corpus.kind !== HIDDEN_CORPUS_KIND || !corpus.problems) {
    throw new Error(`${corpusPath} is not a hidden judge corpus.`);
  }
  return corpus.problems;
}

function committedPin(): HiddenPin | null {
  if (!existsSync(bundlePath)) return null;
  try {
    const committed = JSON.parse(readFileSync(bundlePath, 'utf8')) as {
      schema_version?: number;
      hidden?: HiddenPin;
    };
    return committed.schema_version === JUDGE_BUNDLE_SCHEMA_VERSION && committed.hidden
      ? committed.hidden
      : null;
  } catch {
    return null;
  }
}

async function buildBundle() {
  // Judge cases resolve against simulator inputs; the sync imported/prep lists carry none.
  const plugins = new Map<string, CorpusPlugin>();
  for (const plugin of await loadRunnerCompatibilityPlugins()) {
    plugins.set(plugin.meta.id, plugin);
  }

  const corpus = readCorpus();
  const problems: Record<string, JudgeProblem> = {};
  const hiddenProblems: Record<string, CorpusCase[]> = {};
  const support: Record<string, { contentVersion: string; languages: string[] }> = {};
  const exclusions: Record<string, string> = {};
  const languageExclusions: Record<string, Record<string, string>> = {};
  const errors: string[] = [];
  for (const item of catalogProblems()) {
    const plugin = plugins.get(item.pluginId);
    if (!plugin) continue;
    const languages = verifiedLanguages(plugin);
    const cases = publicCases(plugin);
    const caseIds = new Set<string>();
    for (const testCase of cases) {
      if (caseIds.has(testCase.id)) errors.push(`${item.problemId}: duplicate case ${testCase.id}`);
      caseIds.add(testCase.id);
    }
    if (languages.length === 0 || cases.length === 0) {
      if ((plugin.runnerCases ?? []).length > 0) {
        exclusions[item.problemId] =
          languages.length === 0
            ? 'no server-verified language port'
            : 'only non-authoritative predicate cases';
        if ((plugin.runnerCases ?? []).some((runnerCase) => isStrong(runnerCase.comparator))) {
          errors.push(
            `${item.problemId}: authoritative problem excluded (${exclusions[item.problemId]})`,
          );
        }
      }
      continue;
    }
    if (problems[item.problemId]) errors.push(`${item.problemId}: duplicate catalog problem`);
    problems[item.problemId] = {
      problem_id: item.problemId,
      plugin_id: item.pluginId,
      content_version: item.contentVersion,
      policy: POLICY,
      languages,
      cases,
    };
    const hidden = corpus?.[item.pluginId] ?? [];
    for (const testCase of hidden) {
      if (caseIds.has(testCase.id)) errors.push(`${item.problemId}: duplicate case ${testCase.id}`);
      caseIds.add(testCase.id);
      if (!isStrong(testCase.comparator)) errors.push(`${item.problemId}: predicate hidden case`);
    }
    if (hidden.length > 0) {
      hiddenProblems[item.problemId] = hidden.map(({ id, input, comparator }) => ({
        id,
        input,
        comparator,
      }));
    }
    support[item.problemId] = { contentVersion: item.contentVersion, languages };
    const goExclusion = GO_1_16_LANGUAGE_EXCLUSIONS.get(item.pluginId);
    if (goExclusion) languageExclusions[item.problemId] = { go: goExclusion };
  }
  if (errors.length > 0) throw new Error(`Judge bundle drift:\n- ${errors.join('\n- ')}`);

  const byId = ([left]: [string, unknown], [right]: [string, unknown]) =>
    left < right ? -1 : left > right ? 1 : 0;
  const sortedProblems = Object.fromEntries(Object.entries(problems).sort(byId));
  let hiddenText: string | null = null;
  let pin: HiddenPin | null;
  if (corpus) {
    const sortedHidden = Object.fromEntries(Object.entries(hiddenProblems).sort(byId));
    hiddenText = `${JSON.stringify({
      schema_version: HIDDEN_BUNDLE_SCHEMA_VERSION,
      kind: HIDDEN_BUNDLE_KIND,
      policy: POLICY,
      problems: sortedHidden,
    })}\n`;
    pin = {
      sha256: sha256Hex(hiddenText),
      problems: Object.keys(sortedHidden),
      cases: Object.values(sortedHidden).reduce((total, cases) => total + cases.length, 0),
    };
    if (pin.cases === 0)
      throw new Error(`${corpusPath} holds no hidden case for any judged problem.`);
  } else {
    // OSS checkouts and CI have no private corpus: keep the committed pin so
    // the public bundle stays reproducible, and ship without a hidden suite
    // (the judge then refuses every submit).
    pin = committedPin();
    if (!pin) {
      throw new Error(
        `No hidden judge corpus at ${corpusPath ?? '(LINEARBITS_PRIVATE_ROOT is empty)'} and no committed pin to keep.`,
      );
    }
  }
  // The client offers Submit only where the judge can certify: a hidden suite exists.
  const judged = new Set(pin.problems);
  return {
    bundle: {
      schema_version: JUDGE_BUNDLE_SCHEMA_VERSION,
      policy: POLICY,
      catalog_generated_at: catalogGeneratedAt(),
      hidden: pin,
      problems: sortedProblems,
    },
    hiddenText,
    support: Object.fromEntries(
      Object.entries(support)
        .filter(([problemId]) => judged.has(problemId))
        .sort(([left], [right]) => left.localeCompare(right)),
    ),
    exclusions: Object.fromEntries(
      Object.entries(exclusions).sort(([left], [right]) => left.localeCompare(right)),
    ),
    languageExclusions: Object.fromEntries(
      Object.entries(languageExclusions).sort(([left], [right]) => left.localeCompare(right)),
    ),
  };
}

const check = process.argv.includes('--check');
const generated = await buildBundle();
const bundleText = `${JSON.stringify(generated.bundle, null, 2)}\n`;
const rawSupportText =
  '// AUTO-GENERATED by server/judge/generateJudgeBundle.mts — public support metadata only.\n' +
  '// Hidden inputs, expectations, and harnesses must never be added to this module.\n' +
  `export const TRUSTED_JUDGE_POLICY = ${JSON.stringify(POLICY)} as const;\n\n` +
  `export const TRUSTED_JUDGE_SUPPORT = ${JSON.stringify(generated.support, null, 2)} as const;\n\n` +
  `export const TRUSTED_JUDGE_EXCLUSIONS = ${JSON.stringify(generated.exclusions, null, 2)} as const;\n\n` +
  `export const TRUSTED_JUDGE_LANGUAGE_EXCLUSIONS = ${JSON.stringify(generated.languageExclusions, null, 2)} as const;\n`;
const supportText = await format(rawSupportText, {
  parser: 'typescript',
  singleQuote: true,
  semi: true,
  printWidth: 100,
  trailingComma: 'all',
});
mkdirSync(generatedDir, { recursive: true });
const harnessPath = join(generatedDir, 'judge-harness.mjs');
const { hiddenText } = generated;
if (check) {
  if (readFileSync(bundlePath, 'utf8') !== bundleText) {
    throw new Error('server/judge/generated/judge-bundle.json is stale. Run npm run build:judge.');
  }
  if (
    hiddenText !== null &&
    (!existsSync(hiddenPath) || readFileSync(hiddenPath, 'utf8') !== hiddenText)
  ) {
    throw new Error(`${hiddenPath} is stale or missing. Run npm run build:judge.`);
  }
  if (readFileSync(supportPath, 'utf8') !== supportText) {
    throw new Error('src/lib/run/judgeSupport.generated.ts is stale. Run npm run build:judge.');
  }
  await verifyHarnessFreshness({ harnessPath, appRoot, harnessEntry });
} else {
  if (!existsSync(bundlePath) || readFileSync(bundlePath, 'utf8') !== bundleText) {
    writeFileSync(bundlePath, bundleText);
  }
  if (hiddenText !== null) {
    mkdirSync(dirname(hiddenPath), { recursive: true });
    if (!existsSync(hiddenPath) || readFileSync(hiddenPath, 'utf8') !== hiddenText) {
      writeFileSync(hiddenPath, hiddenText);
    }
  }
  if (!existsSync(supportPath) || readFileSync(supportPath, 'utf8') !== supportText) {
    writeFileSync(supportPath, supportText);
  }
  await writeHarnessWithCache({ harnessPath, appRoot, harnessEntry });
}

const parsed = JSON.parse(bundleText) as {
  hidden: HiddenPin;
  problems: Record<string, JudgeProblem>;
};
const publicCount = Object.values(parsed.problems).reduce(
  (total, problem) => total + problem.cases.length,
  0,
);
console.log(
  `judge bundle ${check ? 'verified' : 'wrote'}: ${Object.keys(parsed.problems).length} problems, ${publicCount} public cases; hidden suite ${parsed.hidden.cases} cases over ${parsed.hidden.problems.length} problems`,
);
if (hiddenText === null) {
  console.warn(
    `! no private hidden corpus (${corpusPath ?? 'LINEARBITS_PRIVATE_ROOT is empty'}): the committed pin was kept and this build ships without a hidden suite, so trusted Submit is unavailable.`,
  );
} else {
  const uncovered = Object.keys(parsed.problems).filter(
    (problemId) => !parsed.hidden.problems.includes(problemId),
  );
  if (uncovered.length) {
    console.warn(
      `! ${uncovered.length} problem(s) have no hidden case and are not offered for Submit: ${uncovered.join(', ')}`,
    );
  }
}
const exclusionsByReason = Object.values(generated.exclusions).reduce<Record<string, number>>(
  (counts, reason) => ({ ...counts, [reason]: (counts[reason] ?? 0) + 1 }),
  {},
);
console.log(
  `trusted judge exclusions: ${Object.keys(generated.exclusions).length} (${Object.entries(
    exclusionsByReason,
  )
    .map(([reason, count]) => `${count} ${reason}`)
    .join('; ')}); exact ids are in src/lib/run/judgeSupport.generated.ts`,
);
