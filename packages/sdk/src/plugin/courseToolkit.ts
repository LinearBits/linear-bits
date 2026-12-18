export interface CourseDecisionOption {
  readonly label: string;
  readonly nextId?: string;
  readonly result?: {
    readonly title: string;
    readonly recommendation: string;
    readonly complexity?: string;
    readonly snippet?: string;
    readonly itemIds?: readonly string[];
  };
}

export interface CourseDecisionNode {
  readonly prompt: string;
  readonly context?: string;
  readonly options: readonly CourseDecisionOption[];
}

export interface CourseDecisionTree {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly rootId: string;
  readonly nodes: Readonly<Record<string, CourseDecisionNode>>;
}

export type CourseCalculatorPreset =
  | 'complexity-budget'
  | 'ds-operations'
  | 'system-capacity'
  | 'sla-availability'
  | 'go-slice-growth'
  | 'java-memory-layout'
  | 'math-calculus-plotter'
  | 'python-container-cost';

export interface CourseCalculatorInput {
  readonly id: string;
  readonly label: string;
  readonly kind: 'range' | 'number' | 'select';
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly defaultValue: number | string;
  readonly unit?: string;
  readonly options?: readonly { readonly value: string; readonly label: string }[];
}

export interface CourseCalculatorSpec {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly preset: CourseCalculatorPreset;
  readonly inputs: readonly CourseCalculatorInput[];
  readonly notes?: readonly string[];
}

export interface CourseComparisonRow {
  readonly name: string;
  readonly category: string;
  readonly badges?: readonly string[];
  readonly values: readonly string[];
  readonly takeaway: string;
  readonly itemId?: string;
}

export interface CourseComparisonMatrix {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly columns: readonly string[];
  readonly rows: readonly CourseComparisonRow[];
}

export interface CourseIdiomPair {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly beforeCode: string;
  readonly afterCode: string;
  readonly whyItMatters: string;
  readonly metric?: string;
  readonly itemId?: string;
}

export interface CourseIdiomTranslator {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly beforeLabel: string;
  readonly afterLabel: string;
  readonly pairs: readonly CourseIdiomPair[];
}

export interface CourseMemoryStep {
  readonly label: string;
  readonly explanation: string;
  readonly stack: readonly {
    readonly name: string;
    readonly value: string;
    readonly targetId?: string;
  }[];
  readonly heap: readonly {
    readonly id: string;
    readonly kind: string;
    readonly header?: string;
    readonly fields: readonly {
      readonly label: string;
      readonly value: string;
      readonly highlight?: boolean;
    }[];
  }[];
  readonly output?: string;
}

export interface CourseMemoryScenario {
  readonly id: string;
  readonly title: string;
  readonly code: string;
  readonly steps: readonly CourseMemoryStep[];
}

export interface CourseMemoryInspector {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly scenarios: readonly CourseMemoryScenario[];
}

export interface CourseRefactorDrill {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly buggyCode: string;
  readonly symptom: string;
  readonly prompt: string;
  readonly choices: readonly {
    readonly label: string;
    readonly correct?: boolean;
    readonly fixedCode?: string;
    readonly feedback: string;
  }[];
}

export interface CourseRefactorClinic {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly drills: readonly CourseRefactorDrill[];
}

export interface CourseReferenceCard {
  readonly id: string;
  readonly category: string;
  readonly title: string;
  readonly signature?: string;
  readonly complexity?: string;
  readonly snippet?: string;
  readonly rules: readonly string[];
  readonly gotcha?: string;
  readonly itemId?: string;
}

export interface CourseReferenceDeck {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly cards: readonly CourseReferenceCard[];
}

export interface CourseRealWorldScenario {
  readonly id: string;
  readonly title: string;
  readonly system: string;
  readonly domain: string;
  readonly problem: string;
  readonly courseConcept: string;
  readonly architectureMove: string;
  readonly metrics: readonly string[];
  readonly itemIds?: readonly string[];
}

export interface CourseToolkit {
  readonly schema: 1;
  readonly courseId: string;
  readonly title: string;
  readonly subtitle: string;
  readonly decisionTree: CourseDecisionTree;
  readonly calculators: readonly CourseCalculatorSpec[];
  readonly comparisonMatrices: readonly CourseComparisonMatrix[];
  readonly idiomTranslators: readonly CourseIdiomTranslator[];
  readonly memoryInspectors: readonly CourseMemoryInspector[];
  readonly refactorClinics: readonly CourseRefactorClinic[];
  readonly referenceDecks: readonly CourseReferenceDeck[];
  readonly realWorldScenarios: readonly CourseRealWorldScenario[];
}

export function defineCourseToolkit(toolkit: CourseToolkit): CourseToolkit {
  return toolkit;
}

export function validateCourseToolkit(toolkit: CourseToolkit): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (toolkit.schema !== 1) errors.push('toolkit.schema must equal 1');
  if (!toolkit.courseId?.trim()) errors.push('toolkit.courseId is required');
  if (!toolkit.title?.trim()) errors.push('toolkit.title is required');
  const tree = toolkit.decisionTree;
  if (!tree?.id || !tree.nodes?.[tree.rootId]) {
    errors.push('decisionTree must declare a valid rootId in nodes');
  } else {
    for (const [nodeId, node] of Object.entries(tree.nodes)) {
      if (!node.prompt?.trim()) errors.push(`decisionTree.${nodeId}: missing prompt`);
      if (!node.options?.length) errors.push(`decisionTree.${nodeId}: needs options`);
      for (const opt of node.options ?? []) {
        if (!opt.nextId && !opt.result) {
          errors.push(`decisionTree.${nodeId}: option "${opt.label}" needs nextId or result`);
        }
        if (opt.nextId && !tree.nodes[opt.nextId]) {
          errors.push(`decisionTree.${nodeId}: unknown nextId "${opt.nextId}"`);
        }
      }
    }
  }
  if (!toolkit.calculators?.length) errors.push('calculators must not be empty');
  if (!toolkit.comparisonMatrices?.length) errors.push('comparisonMatrices must not be empty');
  if (!toolkit.idiomTranslators?.length) errors.push('idiomTranslators must not be empty');
  if (!toolkit.memoryInspectors?.length) errors.push('memoryInspectors must not be empty');
  if (!toolkit.refactorClinics?.length) errors.push('refactorClinics must not be empty');
  if (!toolkit.referenceDecks?.length) errors.push('referenceDecks must not be empty');
  if (!toolkit.realWorldScenarios?.length) errors.push('realWorldScenarios must not be empty');
  for (const clinic of toolkit.refactorClinics ?? []) {
    for (const drill of clinic.drills ?? []) {
      const correctCount = drill.choices.filter((c) => c.correct).length;
      if (correctCount !== 1) {
        errors.push(
          `refactorClinic ${clinic.id}/${drill.id}: expected 1 correct choice, got ${correctCount}`,
        );
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
