import type { ComponentType } from 'react';
import type {
  Frame,
  InspectorProps,
  PluginViewProps,
  RunnerCase,
  SampleInput,
  Verdict,
} from '@linear-anim/runtime';
import type { PracticeBundle } from '@linear-anim/runtime';

/**
 * A real, step-by-step simulation for an imported reference problem. When the
 * factory finds a simulator whose `manifestId` matches an imported problem (and
 * the problem is in the right category), it swaps the static ConceptView out for
 * this animated `record` + `View`, keeping the imported meta and Go `code`.
 *
 * The registry is heterogeneous (every problem has its own input/state shape),
 * so the boundary type is intentionally `any`; author each problem file with
 * concrete internal types and assign the result here.
 */
export interface ProblemSimulator {
  /** Concrete sample inputs the run uses (keep them SMALL so the board reads). */
  inputs: SampleInput<any>[];
  /** Verified runner assertions aligned to the sample input ids. */
  runnerCases?: RunnerCase[];
  /** Re-implements the problem, emitting one frame per meaningful step. */
  record: (input: any) => Frame<any>[];
  /** Renders a frame — graph board, array row, grid, etc. */
  View: ComponentType<PluginViewProps<any>>;
  Inspector?: ComponentType<InspectorProps<any>>;
  verdict?: (frames: Frame<any>[]) => Verdict;
  /** Optional teaching bundle (cases, quiz overrides, simulate prompt). */
  practice?: PracticeBundle;
  /** View owns Δ chips inside the board (see PluginMeta.deltaInCanvas). */
  deltaInCanvas?: boolean;
}

/** Shape each `simulators/problems/*.tsx` file must export. */
export interface ProblemModule {
  /** Must equal the imported manifest `id` (e.g. imp-58-climbing-stairs). */
  manifestId: string;
  simulator: ProblemSimulator;
  practice?: PracticeBundle;
}

/**
 * The replay for one of a problem's alternate solutions (see
 * `alternativeApproaches.*.ts`). It walks the alternate's own code, line by
 * line, over the primary simulator's example inputs — so the input dropdown
 * shows the same examples on both tabs and the two methods can be compared on
 * one array. `inputs` only when the alternate needs different examples.
 */
export type AlternativeSimulator = Pick<ProblemSimulator, 'record' | 'View'> &
  Partial<Pick<ProblemSimulator, 'Inspector' | 'verdict' | 'inputs' | 'deltaInCanvas'>> & {
    /** Big-O of this method, shown on the replay header. */
    time: string;
    space: string;
  };

/**
 * Shape each alternate-replay file exports: `prepSimulators/alternatives/<slug>--<approachId>.tsx`,
 * `simulators/alternatives/<problemId>--<approachId>.tsx` or `curatedAlternatives/<problemId>--<approachId>.tsx`.
 */
export interface AlternativeModule {
  /** The problem id (e.g. `prep-arrays-two-sum`, `imp-58-climbing-stairs`). */
  manifestId: string;
  /** Must equal an `AlternativeApproach.id` listed for that problem. */
  approachId: string;
  simulator: AlternativeSimulator;
}
