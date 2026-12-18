import type { ProblemIllustrationModel } from '../problemIllustrationModel';
import { IllustrationFrame, ArraySceneRow, ArrayScenePointer } from './illustrationShared';
import { buildArrayIllustrationContext } from './arrayIllustrationContext';
import { renderArraySortIllustration } from './ArraySortIllustrations';
import { renderArrayScanIllustration } from './ArrayScanIllustrations';
import { renderArrayMutateIllustration } from './ArrayMutateIllustrations';
import { renderArrayRangeIllustration } from './ArrayRangeIllustrations';

export function ArrayIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
  const ctx = buildArrayIllustrationContext(model, titleId);
  const { visual, values, cellCenter } = ctx;
  const scene = renderArraySortIllustration(ctx) ??
    renderArrayScanIllustration(ctx) ??
    renderArrayMutateIllustration(ctx) ??
    renderArrayRangeIllustration(ctx) ?? (
      <>
        <text className="problem-depiction__small-label" x="14" y="16">
          scan one position, preserve the invariant
        </text>
        <ArraySceneRow
          values={values}
          y={31}
          active={[Math.min(2, values.length - 1)]}
          showIndexes
        />
        <ArrayScenePointer x={cellCenter(Math.min(2, values.length - 1))} y={28} />
        <path
          className="problem-depiction__motion-line"
          markerEnd={`url(#${titleId}-arrow)`}
          d="M 108 76 H 250"
        />
        <text className="problem-depiction__callout" x="180" y="84" textAnchor="middle">
          update → keep going
        </text>
      </>
    );

  return (
    <IllustrationFrame model={model} titleId={titleId}>
      <g data-array-visual={visual}>{scene}</g>
    </IllustrationFrame>
  );
}
