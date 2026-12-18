import type { ComponentType } from 'react';
import {
  definePlugin,
  type InspectorProps,
  type PluginCode,
  type ProblemPlugin,
} from '@linear-anim/runtime';
import { wireTeachingStack, codePiecesFromSource } from '@linear-anim/runtime';
import { withInspectorNotes } from '@linear-anim/runtime';
import { prepCodePieces } from './prepCodePieces';
import { recordScene, SceneView, SceneInspector, sceneVerdict } from './prepScene';
import type { ProblemSimulator } from './prepSimulators';
import type { AlternativeSimulator } from './prepSimulators/types';
import { GENERATED_RUNNER_CASES } from './runnerCases.generated';
import { DesignFlow } from './prepSimulators/designDiagrams/DesignFlow';
import {
  DesignAnimStage,
  hasDesignAnimation,
} from './prepSimulators/designDiagrams/DesignAnimStage';
import { getDesignDiagram } from './prepSimulators/designDiagrams/registry';
import { defaultPrepQuiz } from './prepQuiz';
import { PROBLEM_PORTS } from './languagePorts';
import { PREP_REFERENCE_CODE_CORRECTIONS } from './prepReferenceCorrections';
import {
  ALTERNATIVE_APPROACHES,
  alternativeForGoFile,
  type AlternativeApproach,
} from './alternativeApproaches';
import { makeAlternativePlugin } from './alternativePlugin';
import { completeJavaSource } from './javaSource';
import type { PrepProblem } from './prepTypes';
import { PREP_COMPLEXITY_OVERRIDES } from './prepComplexities';
import { problemSummaryFor } from './problemSummaries';
import { isAlgorithmCanvasView, markAlgorithmCanvasView } from '../canvas';

export type { PrepProblem } from './prepTypes';

function usableComplexity(value: string): string | undefined {
  const text = value.trim();
  const open = text.indexOf('O(');
  const close = open >= 0 ? text.indexOf(')', open + 2) : -1;
  return open >= 0 && close > open + 2 ? text : undefined;
}

type PrepInspectorCopy = Pick<PrepProblem, 'id' | 'pattern' | 'notes' | 'approaches'>;

/** Approaches copy: authored prep field, else labels from ALTERNATIVE_APPROACHES. */
function approachesBody(p: PrepInspectorCopy): string | undefined {
  const authored = p.approaches?.trim();
  if (authored) return authored;
  const alts = ALTERNATIVE_APPROACHES[p.id] ?? [];
  if (alts.length === 0) return undefined;
  const primary = (p.pattern || 'Primary approach').trim();
  const lines = [`1. ${primary}`, ...alts.map((alt, i) => `${i + 2}. ${alt.label}`)];
  return lines.join('\n');
}

export function prepInspectorNotes(p: PrepInspectorCopy): Array<{ title: string; body: string }> {
  const notes = p.notes?.trim();
  const approaches = approachesBody(p);
  return [
    ...(notes ? [{ title: 'Notes', body: notes }] : []),
    ...(approaches ? [{ title: 'Approaches', body: approaches }] : []),
  ];
}

/** Append authored notes and approaches under a simulator's own inspector. */
function withNotes(
  Inspector: ComponentType<InspectorProps<any>>,
  p: PrepProblem,
): ComponentType<InspectorProps<any>> {
  return withInspectorNotes(Inspector, prepInspectorNotes(p));
}

export function makePrepPlugin(p: PrepProblem, sim?: ProblemSimulator): ProblemPlugin<any, any> {
  const complexityOverride = PREP_COMPLEXITY_OVERRIDES[p.id];
  const timeComplexity = usableComplexity(p.time) ?? complexityOverride?.time;
  const spaceComplexity = usableComplexity(p.space) ?? complexityOverride?.space;
  const meta = {
    id: p.id,
    title: p.title,
    number: p.number,
    difficulty: p.difficulty,
    tags: p.tags,
    summary: problemSummaryFor(p, p.topicTitle),
    ...(timeComplexity ? { timeComplexity } : {}),
    ...(spaceComplexity ? { spaceComplexity } : {}),
  };
  const primaryApproachLabel = p.pattern || 'Primary approach';
  const referenceCode = PREP_REFERENCE_CODE_CORRECTIONS[p.id];
  const goCode = referenceCode?.go ?? p.code;
  const code = {
    text: goCode,
    lang: 'go',
    file: 'solution.go',
    approachId: 'primary',
    approachLabel: primaryApproachLabel,
    role: 'primary' as const,
  };
  const replacedGoFiles = new Set(
    (ALTERNATIVE_APPROACHES[p.id] ?? []).flatMap((approach) =>
      approach.replacesGoFile ? [approach.replacesGoFile] : [],
    ),
  );
  const extraCode: PluginCode[] = p.variants
    .filter((v) => !replacedGoFiles.has(v.file))
    .map((v) => {
      const alternative = alternativeForGoFile(p.id, v.file);
      const support = /(?:^|[._-])test(?:[._-]|$)|_test\.go$/i.test(v.file);
      if (support) {
        return { text: v.text, lang: 'go', file: `variants/${v.file}`, role: 'support' as const };
      }
      return {
        text: alternative?.go ?? v.text,
        lang: 'go',
        file: `variants/${v.file}`,
        approachId: alternative?.id ?? v.file.replace(/\.[^.]+$/, ''),
        approachLabel: alternative?.label ?? 'Alternative implementation',
        role: 'alternative' as const,
      };
    });
  const ports = PROBLEM_PORTS[p.id];
  if (p.sql) {
    extraCode.push({
      text: p.sql,
      lang: 'sql',
      file: 'solution.sql',
      approachId: 'sql-query',
      approachLabel: 'SQL query',
      role: 'alternative',
    });
  }
  if (ports?.python) {
    extraCode.push({
      text: referenceCode?.python ?? ports.python,
      lang: 'python',
      file: 'solution.py',
      approachId: 'primary',
      approachLabel: primaryApproachLabel,
      role: 'primary',
    });
  }
  if (ports?.java) {
    extraCode.push({
      text: referenceCode?.java ?? ports.java,
      lang: 'java',
      file: 'Solution.java',
      approachId: 'primary',
      approachLabel: primaryApproachLabel,
      role: 'primary',
    });
  }
  for (const alternative of ALTERNATIVE_APPROACHES[p.id] ?? []) {
    if (alternative.go && !p.variants.some((variant) => variant.file === alternative.goFile)) {
      extraCode.push({
        text: alternative.go,
        lang: 'go',
        file: `variants/${alternative.goFile}`,
        approachId: alternative.id,
        approachLabel: alternative.label,
        role: 'alternative',
      });
    }
    if (alternative.python) {
      extraCode.push({
        text: alternative.python,
        lang: 'python',
        file: `variants/${alternative.id}.py`,
        approachId: alternative.id,
        approachLabel: alternative.label,
        role: 'alternative',
      });
    }
    if (alternative.java) {
      extraCode.push({
        text: completeJavaSource(alternative.java),
        lang: 'java',
        file: `variants/${alternative.id}.java`,
        approachId: alternative.id,
        approachLabel: alternative.label,
        role: 'alternative',
      });
    }
  }
  const codePieces = codePiecesFromSource(goCode) ?? prepCodePieces(goCode) ?? undefined;
  const fallbackQuiz = defaultPrepQuiz(p);

  const runnerCases = sim?.runnerCases ?? p.runnerCases ?? GENERATED_RUNNER_CASES[p.id];
  const designSpec = p.topic === 'design' ? getDesignDiagram(p.id) : undefined;

  if (sim) {
    const verdict = sim.verdict ?? (() => ({ ok: true, label: p.difficulty.toLowerCase() }));
    const teaching = sim.practice
      ? wireTeachingStack({
          record: sim.record,
          View: sim.View,
          inputs: sim.inputs,
          verdict,
          practice: sim.practice,
        })
      : null;
    return definePlugin<any, any>({
      meta: {
        ...meta,
        ...(sim.deltaInCanvas ? { deltaInCanvas: true } : {}),
        ...(isAlgorithmCanvasView(sim.View) ? { selfFitCanvas: true } : {}),
      },
      inputs: sim.inputs,
      ...(runnerCases?.length ? { runnerCases } : {}),
      record: sim.record,
      View: sim.View,
      Inspector: withNotes(sim.Inspector ?? SceneInspector, p),
      verdict,
      code,
      extraCode,
      quiz: sim.practice?.quiz ?? fallbackQuiz,
      codePieces: sim.practice?.codePieces ?? codePieces,
      tabs: teaching?.tabs,
      wires: teaching?.wires,
    });
  }

  // Diagram-only fallback when no hand-built simulator exists yet.
  if (designSpec) {
    const DiagramView = markAlgorithmCanvasView(() =>
      hasDesignAnimation(p.id) ? (
        <DesignAnimStage problemId={p.id} title={designSpec.title} />
      ) : (
        <DesignFlow spec={designSpec} />
      ),
    );
    return definePlugin<any, any>({
      meta: { ...meta, static: true, selfFitCanvas: true },
      inputs: [{ id: 'design', label: 'Design', value: null }],
      ...(runnerCases?.length ? { runnerCases } : {}),
      record: () => [
        {
          move: { type: 'DESIGN', note: p.title, caption: designSpec.pages[0]?.caption ?? '' },
          state: {},
        },
      ],
      View: DiagramView,
      Inspector: withNotes(SceneInspector, p),
      verdict: () => ({ ok: true, label: p.difficulty.toLowerCase() }),
      code,
      extraCode,
      quiz: fallbackQuiz,
      codePieces,
    });
  }

  return definePlugin<PrepProblem, any>({
    meta,
    inputs: [{ id: 'scene', label: 'Scene', value: p }],
    ...(runnerCases?.length ? { runnerCases } : {}),
    record: recordScene,
    View: SceneView,
    Inspector: withNotes(SceneInspector, p),
    verdict: sceneVerdict,
    code,
    extraCode,
    quiz: fallbackQuiz,
    codePieces,
  });
}

/** The replay of one alternate solution of a prep problem. */
export function makePrepAlternativePlugin(
  p: PrepProblem,
  approach: AlternativeApproach,
  alt: AlternativeSimulator,
  sim?: ProblemSimulator,
): ProblemPlugin<any, any> {
  return makeAlternativePlugin(
    { ...p, summary: problemSummaryFor(p, p.topicTitle) },
    approach,
    alt,
    sim,
  );
}
