import { useMemo } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { ProblemPlugin } from '@/core';
import type { Item } from '@/content';
import { briefFor } from '@/content/runtimeProblemBriefs';
import { usePublicProblemBriefReady } from '@/content/usePublicProblemBriefReady';
import {
  formatRunnableInput,
  hiddenCaseHint,
  isWithheldSampleTransform,
  parseRunnableInput,
  resolveHiddenCases,
  withheldSampleIds,
} from '@/lib/run';
import { runnerCaseDisplayExpected, type RunTestCase } from './runStudioShared';

export function useRunStudioTestCases(item: Item, plugin: ProblemPlugin<any, any>) {
  const runtime = useAppRuntime();
  // briefFor reads only public-brief shards that have already loaded, so the brief is
  // derived again once this item's shards arrive; a plugin without inputs gets its
  // example cases from that brief alone.
  const briefShardsLoaded = usePublicProblemBriefReady(item);
  const brief = useMemo(() => {
    void briefShardsLoaded;
    return briefFor(item, plugin.inputs, {}, runtime);
  }, [item, plugin.inputs, briefShardsLoaded, runtime]);

  const testCases = useMemo<RunTestCase[]>(() => {
    if (plugin.inputs.length > 0) {
      const runnerCasesByInputId = new Map(
        brief.runnerCases.map((runnerCase) => [runnerCase.inputId, runnerCase]),
      );
      // A withheld sample keeps its tab and its input; it loses only its expected
      // value, which is graded as a held-out case instead. Attaching the runner
      // case here would both publish the expectation and grade it twice.
      const withheld = withheldSampleIds(item.id);
      return plugin.inputs.map((sample, index) => {
        const briefCase = brief.cases[index];
        const isWithheld = withheld.has(sample.id);
        const runnerCase = isWithheld ? undefined : runnerCasesByInputId.get(sample.id);
        return {
          id: sample.id,
          label: `Example ${index + 1}`,
          detail: sample.label || briefCase?.label || `Example ${index + 1}`,
          input: sample.value,
          ...(isWithheld ? { visibility: 'withheld' as const } : {}),
          ...(briefCase?.output !== undefined && !isWithheld
            ? { workedOutcome: briefCase.output }
            : {}),
          ...(runnerCase ? { runnerCase, expected: runnerCaseDisplayExpected(runnerCase) } : {}),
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
        detail: briefCase.label || `Example ${index + 1}`,
        input: parsed.ok ? parsed.value : briefCase.input,
        ...(briefCase.output !== undefined ? { workedOutcome: briefCase.output } : {}),
      };
    });
  }, [brief.cases, brief.runnerCases, item.id, plugin.inputs]);

  /**
   * What the judge grades: every visible case that carries a runner policy, plus
   * the problem's held-out cases. Derived held-out cases are deliberately absent
   * from `testCases` — never a selectable tab, only a row in the suite report — so
   * no surface can leak their input or their expectation by accident. A withheld
   * sample is the weaker kind: its input is still a visible tab (see judgeCases).
   */
  const gradedCases = useMemo<RunTestCase[]>(() => {
    const visible = testCases.filter((testCase) => testCase.runnerCase !== undefined);
    // No readable expectation left to debug against means no suite at all: a
    // held-out-only suite would fail with nothing the learner can inspect.
    if (visible.length === 0) return visible;
    const sampleLabels = new Map(
      plugin.inputs.map((sample, index) => [sample.id, `Example ${index + 1}`]),
    );
    return [
      ...visible,
      ...resolveHiddenCases(item.id, plugin.inputs).map((hidden, index) => {
        const withheld = isWithheldSampleTransform(hidden.transform);
        return {
          id: hidden.id,
          label: withheld
            ? (sampleLabels.get(hidden.from) ?? `Held out ${index + 1}`)
            : `Hidden ${index + 1}`,
          detail: hiddenCaseHint(hidden),
          input: hidden.input,
          visibility: withheld ? ('withheld' as const) : ('hidden' as const),
          runnerCase: hidden.runnerCase,
        };
      }),
    ];
  }, [item.id, plugin.inputs, testCases]);

  return { brief, testCases, gradedCases };
}
