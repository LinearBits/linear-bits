import { memo, useId, useMemo } from 'react';
import type { Item } from '@/content';
import { problemContentIdForItem } from '@/content/catalog';
import { buildProblemIllustration } from './problemIllustrationModel';
import { ArrayIllustration } from './illustrations/ArrayIllustration';
import { SequenceIllustration } from './illustrations/SequenceIllustration';
import { GridIllustration } from './illustrations/GridIllustration';
import { LinkedListIllustration } from './illustrations/LinkedListIllustration';
import { TreeIllustration } from './illustrations/TreeIllustration';
import { GraphIllustration } from './illustrations/GraphIllustration';
import { IntervalsIllustration } from './illustrations/IntervalsIllustration';
import { LinearStructureIllustration } from './illustrations/LinearStructureIllustration';
import { BacktrackingIllustration } from './illustrations/BacktrackingIllustration';
import { GenericIllustration } from './illustrations/GenericIllustration';
import { PracticeIllustration } from './illustrations/PracticeIllustration';
import { practiceExampleFor } from './illustrations/practiceExamples';

interface ProblemIllustrationProps {
  item: Item;
  input: unknown;
}

// Memoized: the gallery hosting the front plate re-renders on every autoplay
// tick and hover, and each pass otherwise rebuilt the full SVG scene.
export const ProblemIllustration = memo(function ProblemIllustration({
  item,
  input,
}: ProblemIllustrationProps) {
  const titleId = useId().replace(/:/g, '');
  const id = problemContentIdForItem(item);
  const example = practiceExampleFor(id);
  const model = useMemo(
    () =>
      example
        ? null
        : buildProblemIllustration({
            id,
            title: item.title,
            tags: item.tags,
            input,
          }),
    [example, id, input, item],
  );

  if (example)
    return <PracticeIllustration example={example} title={item.title} titleId={titleId} />;
  if (!model) return null;
  if (model.stringVisual) return <SequenceIllustration model={model} titleId={titleId} />;
  if (
    model.kind === 'array' ||
    model.arrayVisual === 'two-sum-pointers' ||
    model.arrayVisual === 'window' ||
    model.arrayVisual === 'histogram' ||
    model.arrayVisual === 'task-schedule'
  ) {
    return <ArrayIllustration model={model} titleId={titleId} />;
  }
  if (model.kind === 'grid') return <GridIllustration model={model} titleId={titleId} />;
  if (model.kind === 'linked-list') {
    return <LinkedListIllustration model={model} titleId={titleId} />;
  }
  if (model.kind === 'tree' || model.kind === 'heap') {
    return <TreeIllustration model={model} titleId={titleId} />;
  }
  if (model.kind === 'graph') return <GraphIllustration model={model} titleId={titleId} />;
  if (model.kind === 'intervals') {
    return <IntervalsIllustration model={model} titleId={titleId} />;
  }
  if (model.kind === 'stack' || model.kind === 'queue') {
    return <LinearStructureIllustration model={model} titleId={titleId} />;
  }
  if (model.kind === 'backtracking') {
    return <BacktrackingIllustration model={model} titleId={titleId} />;
  }
  if (model.kind === 'generic') return <GenericIllustration model={model} titleId={titleId} />;
  return <SequenceIllustration model={model} titleId={titleId} />;
});
