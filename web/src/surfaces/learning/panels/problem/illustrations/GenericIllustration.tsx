import type { ProblemIllustrationModel } from '../problemIllustrationModel';
import { IllustrationFrame } from './illustrationShared';

export function GenericIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
  const fields =
    model.fields.length > 0
      ? model.fields
      : [
          { label: 'input', value: 'data' },
          { label: 'goal', value: '?' },
          { label: 'result', value: '✓' },
        ];
  const width = 78;
  const gap = 12;
  const total = fields.length * width + (fields.length - 1) * gap;
  const start = (360 - total) / 2;

  return (
    <IllustrationFrame model={model} titleId={titleId}>
      {fields.slice(0, -1).map((_, index) => {
        const from = start + index * (width + gap) + width;
        const to = start + (index + 1) * (width + gap);
        return (
          <path
            key={`field-arrow-${index}`}
            className="problem-depiction__flow-line"
            markerEnd={`url(#${titleId}-arrow)`}
            d={`M ${from + 2} 62 H ${to - 3}`}
          />
        );
      })}
      {fields.map((field, index) => {
        const x = start + index * (width + gap);
        return (
          <g key={`${field.label}-${index}`}>
            <rect
              className={
                index === fields.length - 1
                  ? 'problem-depiction__field problem-depiction__field--active'
                  : 'problem-depiction__field'
              }
              x={x}
              y="36"
              width={width}
              height="48"
              rx="8"
            />
            <text className="problem-depiction__index" x={x + width / 2} y="54" textAnchor="middle">
              {field.label}
            </text>
            <text className="problem-depiction__value" x={x + width / 2} y="72" textAnchor="middle">
              {field.value}
            </text>
          </g>
        );
      })}
    </IllustrationFrame>
  );
}
