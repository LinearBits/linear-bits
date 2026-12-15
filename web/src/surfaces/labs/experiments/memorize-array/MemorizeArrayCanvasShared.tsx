import type { ReactNode } from 'react';
import { glyphFor, SHAPE_GLYPHS } from '@/content/problemShape';
import type { ProblemBrief } from '@/content/problemBriefs';
import type { Item } from '@/content/types';
import type { ProgrammingLanguage } from '@/lib/programmingLanguage';
import type { MasteryBand } from '@/lib/mastery/proficiency';
import type { SrsCard } from '@/store/persistence/srs';
import { sanitizeSvg } from '@linearbits/shared/ui/sanitizeSvg';
import {
  ARRAY_MEMORY_FAMILIES,
  isArrayMemoryProblemId,
  type ArrayMemoryProblem,
  type ArrayMemoryProblemId,
} from '@/content/memorizeArrayData';
import type { MemorizeArrayCanvasId, MemorizeArrayState } from '@/store/learn/memorizeArrayState';
import type { MemorizeArraySolution } from './memorizeArraySolution';

type MemoryProblem = {
  memory: ArrayMemoryProblem;
  item: Item | undefined;
  brief: ProblemBrief | undefined;
};

export type MemorizeArrayCanvasesProps = {
  canvas: MemorizeArrayCanvasId;
  problems: MemoryProblem[];
  activeProblemId: ArrayMemoryProblemId;
  sessionIds: readonly ArrayMemoryProblemId[];
  state: MemorizeArrayState;
  srsCards: Record<string, SrsCard>;
  proficiencyFor: (id: string) => number;
  bandFor: (id: string) => MasteryBand;
  solution: MemorizeArraySolution | null;
  solutionLoading: boolean;
  language: ProgrammingLanguage;
  onSelectProblem: (id: ArrayMemoryProblemId) => void;
  onOpenCanvas: (id: MemorizeArrayCanvasId) => void;
  onStartReview: (ids?: readonly ArrayMemoryProblemId[]) => void;
  onOpenStudio: () => void;
  onRetrySolution: () => void;
};

export function ProblemGlyph({ problem }: { problem: MemoryProblem }) {
  const svg = problem.item ? glyphFor(problem.item) : SHAPE_GLYPHS.array;
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <g dangerouslySetInnerHTML={{ __html: sanitizeSvg(svg) }} />
    </svg>
  );
}

export function ProblemPicker({
  problems,
  value,
  onChange,
}: {
  problems: MemoryProblem[];
  value: ArrayMemoryProblemId;
  onChange: (id: ArrayMemoryProblemId) => void;
}) {
  return (
    <label className="memory-problem-picker">
      <span>Problem landmark</span>
      <select
        value={value}
        onChange={(event) => {
          if (isArrayMemoryProblemId(event.target.value)) onChange(event.target.value);
        }}
      >
        {ARRAY_MEMORY_FAMILIES.map((family) => (
          <optgroup key={family.id} label={family.title}>
            {problems
              .filter(({ memory }) => memory.family === family.id)
              .map(({ memory }) => (
                <option key={memory.id} value={memory.id}>
                  {memory.title}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

export function CanvasIntro({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="memory-canvas-intro">
      <div>
        <p>{eyebrow}</p>
        <h2>{title}</h2>
        <span>{description}</span>
      </div>
      {action}
    </div>
  );
}
