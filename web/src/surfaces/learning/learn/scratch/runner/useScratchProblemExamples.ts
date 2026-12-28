import { useMemo } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { SampleInput } from '@/core/types';
import { loadPlugin } from '@/core/registry';
import { problemContentIdForItem } from '@/content/catalog';
import { useCatalogItem } from '@/content/catalogStore';
import { briefFor } from '@/content/runtimeProblemBriefs';
import { usePublicProblemBriefReady } from '@/content/usePublicProblemBriefReady';
import { formatRunnableInput, parseRunnableInput } from '@/lib/run/runnerHarness';
import { coursePracticeStdin } from '@/lib/run/coursePracticeStdin';
import { withheldSampleIds } from '@/lib/run/judgeCases';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import {
  displayOutput,
  runnerCaseDisplayExpected,
} from '@/surfaces/learning/panels/problem/run-studio/runStudioShared';
import type { ScratchProblemExample } from './scratchConsoleModel';

const NO_EXAMPLES: readonly ScratchProblemExample[] = [];

/** A row's label is already "Example N"; a generic "Example" detail only repeats it. */
function caseDetail(label: string | undefined): string | undefined {
  const trimmed = label?.trim();
  if (!trimmed || /^example(\s*\d+)?$/i.test(trimmed)) return undefined;
  return trimmed;
}

/**
 * The published examples of a scratch's problem — the same inputs and worked
 * outcomes the Run page's case tabs show. Held-out cases are never read here, and
 * a withheld sample keeps its input but not its expected result.
 */
export function useScratchProblemExamples(
  problemId: string | undefined,
): readonly ScratchProblemExample[] {
  const runtime = useAppRuntime();
  const item = useCatalogItem(problemId ?? '');
  const briefReady = usePublicProblemBriefReady(item ?? null);
  const pluginQuery = useMemo(
    () =>
      item
        ? accountQuery<readonly SampleInput[]>(
            ['learning', 'scratch-problem-inputs', item.id, problemContentIdForItem(item)],
            async () => {
              try {
                const plugin = await loadPlugin(problemContentIdForItem(item));
                return plugin?.inputs ?? [];
              } catch {
                return [];
              }
            },
            { staleTime: Infinity },
          )
        : null,
    [item],
  );
  const pluginResult = useAccountQuery(pluginQuery);
  const inputs = item && pluginResult.data !== undefined ? pluginResult.data : null;

  return useMemo(() => {
    if (!item || inputs === null) return NO_EXAMPLES;
    void briefReady;
    const brief = briefFor(item, inputs, {}, runtime);
    if (inputs.length > 0) {
      const withheld = withheldSampleIds(item.id);
      const runnerCases = new Map(brief.runnerCases.map((entry) => [entry.inputId, entry]));
      return inputs.map((sample, index) => {
        const briefCase = brief.cases[index];
        // A withheld sample's expectation is graded as a held-out case on the
        // Run page; Scratch shows its input and nothing it should produce.
        const isWithheld = withheld.has(sample.id);
        const output = isWithheld ? undefined : briefCase?.output;
        const listed = isWithheld ? undefined : runnerCases.get(sample.id);
        // "Any value" says nothing a learner can check their output against.
        const runnerCase =
          listed?.comparator.kind === 'predicate' && listed.comparator.predicate === 'any-json'
            ? undefined
            : listed;
        return {
          id: sample.id,
          label: `Example ${index + 1}`,
          detail: caseDetail(sample.label || briefCase?.label),
          input: sample.value,
          stdin: coursePracticeStdin(problemContentIdForItem(item), sample.id, sample.value),
          ...(output !== undefined ? { workedOutcome: displayOutput(output) } : {}),
          ...(runnerCase ? { expected: displayOutput(runnerCaseDisplayExpected(runnerCase)) } : {}),
        };
      });
    }
    return brief.cases.map((briefCase, index) => {
      const parsed = parseRunnableInput(
        typeof briefCase.input === 'string'
          ? briefCase.input
          : formatRunnableInput(briefCase.input),
      );
      return {
        id: `brief-case-${index}`,
        label: `Example ${index + 1}`,
        detail: caseDetail(briefCase.label),
        input: parsed.ok ? parsed.value : briefCase.input,
        ...(briefCase.output !== undefined
          ? { workedOutcome: displayOutput(briefCase.output) }
          : {}),
      };
    });
  }, [briefReady, inputs, item, runtime]);
}
