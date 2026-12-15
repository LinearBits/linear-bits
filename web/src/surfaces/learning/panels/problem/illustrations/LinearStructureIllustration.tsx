import type { ProblemIllustrationModel } from '../problemIllustrationModel';
import { IllustrationFrame, displayValues } from './illustrationShared';

export function LinearStructureIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
  const values = displayValues(model).slice(0, 6);
  const stack = model.kind === 'stack';

  return (
    <IllustrationFrame model={model} titleId={titleId}>
      {values.map((value, index) => {
        const x = stack ? 145 : 54 + index * 43;
        const y = stack ? 88 - index * 13 : 48;
        const width = stack ? 70 : 36;
        return (
          <g key={`${value}-${index}`}>
            <rect
              className={
                index === values.length - 1
                  ? 'problem-depiction__cell problem-depiction__cell--active'
                  : 'problem-depiction__cell'
              }
              x={x}
              y={y}
              width={width}
              height={stack ? 12 : 30}
              rx="6"
            />
            <text
              className="problem-depiction__value"
              x={x + width / 2}
              y={y + (stack ? 9 : 19)}
              textAnchor="middle"
            >
              {value}
            </text>
          </g>
        );
      })}
      <text className="problem-depiction__small-label" x={stack ? 226 : 54} y={stack ? 32 : 92}>
        {stack ? 'top' : 'front'}
      </text>
      {!stack ? (
        <text className="problem-depiction__small-label" x="274" y="92" textAnchor="end">
          rear
        </text>
      ) : null}
      <path
        className="problem-depiction__accent-line"
        markerEnd={`url(#${titleId}-arrow)`}
        d={stack ? 'M 221 34 v 20 h -10' : 'M 54 86 h 220'}
      />
      <text
        className="problem-depiction__callout"
        x={stack ? 233 : 164}
        y={stack ? 46 : 97}
        textAnchor={stack ? 'start' : 'middle'}
      >
        {stack ? 'push / pop here' : 'items move front → rear'}
      </text>
    </IllustrationFrame>
  );
}
