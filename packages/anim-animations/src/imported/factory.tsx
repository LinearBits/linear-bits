import type { ReactNode, ComponentType } from 'react';
import {
  definePlugin,
  type Frame,
  type InspectorProps,
  type PluginCode,
  type ProblemPlugin,
  type PluginViewProps,
  type RunnerCase,
} from '@linear-anim/runtime';
import { wireTeachingStack, codePiecesFromSource, type PracticeBundle } from '@linear-anim/runtime';
import { loadSimulator } from './simulators/runtime';
import type { ProblemSimulator } from './simulators/types';
import { resolvePracticeBundle } from './practice';
import { GENERATED_RUNNER_CASES } from './runnerCases.generated';
import { PROBLEM_PORTS } from './languagePorts';
import { ALTERNATIVE_APPROACHES, alternativeForGoFile } from './alternativeApproaches';
import { completeJavaSource } from './javaSource';
import { problemSummaryFor } from './problemSummaries';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  vizText,
  CollapsibleDetails,
} from '@linear-anim/runtime';

/** Imported categories that have hand-authored step-by-step simulators. */
export const SIMULATED_CATEGORIES = new Set([
  'dynamic-programming',
  'graph',
  'backtracking',
  'binary-search',
]);

/** Shape of one record in the generated manifest (see scripts/import-problems.mjs). */
export interface ImportedProblem {
  id: string;
  number: string;
  category: string;
  categoryTitle: string;
  course: string;
  courseIcon: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  tags: string[];
  pattern: string;
  visual: string;
  time: string;
  space: string;
  code: string;
  notes: string;
  approaches: string;
  variants: { file: string; text: string }[];
  runnerCases?: RunnerCase[];
}

interface ConceptState {
  p: ImportedProblem;
  step: number;
  label: string;
}

const STEP_LABELS = ['Pattern', 'Walkthrough', 'Complexity'] as const;

/** Generic explainer frames so imported problems slot into every canvas mode. */
function recordConcept(p: ImportedProblem): Frame<ConceptState>[] {
  const frames: Frame<ConceptState>[] = [];
  const push = (type: string, note: string, caption: string, step: number) =>
    frames.push({
      move: { type, note, caption },
      state: { p, step, label: STEP_LABELS[step] ?? '' },
    });

  push(
    'PATTERN',
    p.pattern || 'approach',
    p.pattern || `Solve “${p.title}” with the technique below.`,
    0,
  );
  if (p.visual) push('WALKTHROUGH', 'visual', p.visual, 1);
  push('COMPLEXITY', 'cost', `Runs in ${p.time || '—'} time and ${p.space || '—'} space.`, 2);
  return frames;
}

function Badge({ children, tone }: { children: ReactNode; tone?: 'time' | 'space' | 'diff' }) {
  const bg =
    tone === 'time' ? 'var(--accent-bg)' : tone === 'space' ? 'var(--good-bg)' : 'var(--surface-2)';
  const fg = tone === 'time' ? 'var(--accent)' : tone === 'space' ? 'var(--good)' : 'var(--text-2)';
  return (
    <span
      className={cn('rounded-md px-2 py-0.5 font-mono', vizText.sm)}
      style={{ background: bg, color: fg }}
    >
      {children}
    </span>
  );
}

function ProblemDetails({ notes, approaches }: { notes?: string; approaches?: string }) {
  if (!notes && !approaches) return null;
  return (
    <>
      {notes && <CollapsibleDetails title="Notes (NOTES.md)" body={notes} size="xs" />}
      {approaches && <CollapsibleDetails title="Approaches" body={approaches} size="xs" />}
    </>
  );
}

function ConceptCard({
  active,
  label,
  children,
}: {
  active: boolean;
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      className="rounded-[var(--radius)] border p-4 transition-colors"
      style={{
        borderColor: active ? 'var(--accent)' : 'var(--border)',
        background: active ? 'var(--accent-bg)' : 'transparent',
      }}
    >
      <div
        className={cn('mb-1.5 font-medium uppercase tracking-wide', vizText.xs)}
        style={{ color: active ? 'var(--accent)' : 'var(--text-3)' }}
      >
        {label}
      </div>
      <div className={cn('leading-relaxed text-ink2', vizText.base)}>{children}</div>
    </div>
  );
}

function ConceptView({ frame }: PluginViewProps<ConceptState>) {
  const { p, step } = frame.state;
  return (
    <div className="board-area flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="diff">#{p.number}</Badge>
        <Badge tone="time">{p.time || 'Time —'}</Badge>
        <Badge tone="space">{p.space || 'Space —'}</Badge>
      </div>
      <ConceptCard active={step === 0} label="Pattern">
        {p.pattern || '—'}
      </ConceptCard>
      {p.visual && (
        <ConceptCard active={step === 1} label="How it runs">
          {p.visual}
        </ConceptCard>
      )}
      <ConceptCard active={step === 2} label="Complexity">
        <span className="font-mono">{p.time || '—'}</span> time ·{' '}
        <span className="font-mono">{p.space || '—'}</span> space
      </ConceptCard>
    </div>
  );
}

function makeProblemFallbackInspector(p: ImportedProblem): ComponentType<InspectorProps<any>> {
  return function ProblemFallbackInspector({ frame }: InspectorProps<any>) {
    if (!frame) return <VizEmpty />;
    const stateProblem = (frame.state as Partial<ConceptState> | null | undefined)?.p ?? p;
    return (
      <VizInspector>
        <VizStatRow k="problem" v={`#${stateProblem.number}`} />
        <VizStatRow k="difficulty" v={stateProblem.difficulty} />
        <VizStatRow k="time" v={stateProblem.time || '—'} />
        <VizStatRow k="space" v={stateProblem.space || '—'} />
        <VizStatRow k="category" v={stateProblem.categoryTitle} />
        <ProblemDetails notes={stateProblem.notes} approaches={stateProblem.approaches} />
      </VizInspector>
    );
  };
}

function mergePractice(
  simPractice: PracticeBundle | undefined,
  bundle: PracticeBundle | undefined,
): PracticeBundle | undefined {
  if (!simPractice && !bundle) return undefined;
  const quiz = bundle?.quiz ?? simPractice?.quiz;
  const codePieces = bundle?.codePieces ?? simPractice?.codePieces;
  const cases = bundle?.cases ?? simPractice?.cases;
  const simulateQuestion = bundle?.simulateQuestion ?? simPractice?.simulateQuestion;
  const out: PracticeBundle = {};
  if (quiz !== undefined) out.quiz = quiz;
  if (codePieces !== undefined) out.codePieces = codePieces;
  if (cases !== undefined) out.cases = cases;
  if (simulateQuestion !== undefined) out.simulateQuestion = simulateQuestion;
  return out;
}

function ManifestNotesPanel({ p }: { p: ImportedProblem }) {
  return <ProblemDetails notes={p.notes} approaches={p.approaches} />;
}

function wrapSimulatorInspector(
  Inspector: ComponentType<InspectorProps<any>>,
  p: ImportedProblem,
): ComponentType<InspectorProps<any>> {
  return function SimulatorInspectorWithNotes(props: InspectorProps<any>) {
    const hasNotes = Boolean(p.notes || p.approaches);
    if (!hasNotes) return <Inspector {...props} />;
    return (
      <>
        <Inspector {...props} />
        <VizInspector>
          <ManifestNotesPanel p={p} />
        </VizInspector>
      </>
    );
  };
}

export async function makeImportedPlugin(p: ImportedProblem): Promise<ProblemPlugin<any, any>> {
  const sim = SIMULATED_CATEGORIES.has(p.category)
    ? await loadSimulator(p.id, p.title, p.category)
    : undefined;
  return makeImportedPluginWithSimulator(p, sim);
}

export function makeImportedPluginWithSimulator(
  p: ImportedProblem,
  sim?: ProblemSimulator,
): ProblemPlugin<any, any> {
  const meta = {
    id: p.id,
    title: p.title,
    number: p.number,
    difficulty: p.difficulty,
    tags: p.tags,
    summary: problemSummaryFor(p, p.categoryTitle),
    ...(p.time.trim() ? { timeComplexity: p.time.trim() } : {}),
    ...(p.space.trim() ? { spaceComplexity: p.space.trim() } : {}),
  };
  const primaryApproachLabel = p.pattern || 'Primary approach';
  const code = {
    text: p.code,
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

  // Story overlay: additional verified language ports surface as extra Code tabs.
  const ports = PROBLEM_PORTS[p.id];
  if (ports?.python) {
    extraCode.push({
      text: ports.python,
      lang: 'python',
      file: 'solution.py',
      approachId: 'primary',
      approachLabel: primaryApproachLabel,
      role: 'primary',
    });
  }
  if (ports?.java) {
    extraCode.push({
      text: ports.java,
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

  const runnerCases = sim?.runnerCases ?? p.runnerCases ?? GENERATED_RUNNER_CASES[p.id];
  const basePractice = resolvePracticeBundle(p.id, p.code);
  const practice = mergePractice(sim?.practice, basePractice);

  const codePieces = practice?.codePieces ?? codePiecesFromSource(p.code);
  const quiz = practice?.quiz;

  if (sim) {
    const teaching =
      practice?.cases?.good.length || quiz?.length
        ? wireTeachingStack({
            record: sim.record,
            View: sim.View,
            inputs: sim.inputs,
            verdict: sim.verdict ?? (() => ({ ok: true, label: p.difficulty.toLowerCase() })),
            simulateSide: p.category === 'graph',
            practice: practice ?? {},
          })
        : null;

    return definePlugin<any, any>({
      meta,
      inputs: sim.inputs,
      ...(runnerCases?.length ? { runnerCases } : {}),
      record: sim.record,
      View: sim.View,
      Inspector: sim.Inspector
        ? wrapSimulatorInspector(sim.Inspector, p)
        : makeProblemFallbackInspector(p),
      verdict: sim.verdict ?? (() => ({ ok: true, label: p.difficulty.toLowerCase() })),
      code,
      extraCode,
      quiz,
      codePieces,
      tabs: teaching?.tabs,
      wires: teaching?.wires,
    });
  }

  const conceptTeaching = quiz?.length
    ? wireTeachingStack({
        record: recordConcept,
        View: ConceptView,
        inputs: [{ id: 'concept', label: 'Concept', value: p }],
        practice: (practice ?? { quiz }) as PracticeBundle<ImportedProblem>,
      })
    : null;

  return definePlugin<ImportedProblem, ConceptState>({
    meta,
    inputs: [{ id: 'concept', label: 'Concept', value: p }],
    ...(runnerCases?.length ? { runnerCases } : {}),
    record: recordConcept,
    View: ConceptView,
    Inspector: makeProblemFallbackInspector(p),
    verdict: () => ({ ok: true, label: p.difficulty.toLowerCase() }),
    code,
    extraCode,
    quiz,
    codePieces,
    tabs: conceptTeaching?.tabs,
    wires: conceptTeaching?.wires,
  });
}
