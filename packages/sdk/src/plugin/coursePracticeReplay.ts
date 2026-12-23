import { ArrayRow } from '@linear-anim/runtime/board';
import type { PluginViewProps, ProblemPlugin } from '@linear-anim/runtime/core/types';
import { createElement } from 'react';
import type { CoursePractice, PracticeExample, PracticeFrame } from './course-practice.js';

function PracticeBoard({ frame }: PluginViewProps<PracticeFrame>) {
  return createElement(
    'div',
    // The replay's fit box sizes the stage to `.board-area`; without it only the first row is measured.
    { className: 'board-area', style: { display: 'grid', gap: 12, padding: 16 } },
    ...frame.state.rows.map(([label, values]) =>
      createElement(
        'div',
        { key: label, style: { display: 'grid', justifyItems: 'center', gap: 4 } },
        createElement('strong', null, label),
        createElement(ArrayRow, { values: [...values], pointerSpace: false }),
      ),
    ),
  );
}

export function coursePracticeReplay(
  exercise: CoursePractice,
): ProblemPlugin<PracticeExample, PracticeFrame> {
  return {
    meta: { ...exercise.meta, tags: [...exercise.meta.tags] },
    inputs: [{ id: 'example', label: 'Example', value: exercise.sample }],
    View: PracticeBoard,
    record: () =>
      exercise.trace.map((state) => ({
        state,
        move: { type: 'trace', note: state.label, caption: state.explanation },
      })),
  };
}
