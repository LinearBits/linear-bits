import type { ProblemIllustrationModel } from '../problemIllustrationModel';
import { IllustrationFrame, displayValues } from './illustrationShared';

export function LinkedListIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
  const values = displayValues(model).slice(0, 6);
  const gap = 45;
  const startX = (360 - (values.length - 1) * gap) / 2;
  const cycleIndex = Math.max(0, Math.min(values.length - 1, model.cycleAt ?? 1));

  return (
    <IllustrationFrame model={model} titleId={titleId}>
      {values.slice(0, -1).map((_, index) => (
        <path
          key={`edge-${index}`}
          className="problem-depiction__flow-line"
          markerEnd={`url(#${titleId}-arrow)`}
          d={`M ${startX + index * gap + 15} 58 H ${startX + (index + 1) * gap - 15}`}
        />
      ))}
      {values.map((value, index) => (
        <g key={`${value}-${index}`}>
          <circle
            className={
              index === cycleIndex
                ? 'problem-depiction__node problem-depiction__node--active'
                : 'problem-depiction__node'
            }
            cx={startX + index * gap}
            cy="58"
            r="13"
          />
          <text
            className="problem-depiction__value"
            x={startX + index * gap}
            y="62"
            textAnchor="middle"
          >
            {value}
          </text>
        </g>
      ))}
      {model.cycleAt !== undefined && values.length > 2 ? (
        <path
          className="problem-depiction__accent-line"
          markerEnd={`url(#${titleId}-arrow)`}
          d={`M ${startX + (values.length - 1) * gap} 74 C ${
            startX + (values.length - 1) * gap
          } 96, ${startX + cycleIndex * gap} 96, ${startX + cycleIndex * gap} 74`}
        />
      ) : null}
      <text className="problem-depiction__small-label" x={startX} y="90" textAnchor="middle">
        head
      </text>
      {model.cycleAt !== undefined ? (
        <>
          <path className="problem-depiction__pointer" d={`M ${startX + gap} 40 l -6 -8 h 12 z`} />
          <text className="problem-depiction__callout" x={startX + gap} y="28" textAnchor="middle">
            slow +1
          </text>
          <path
            className="problem-depiction__pointer"
            d={`M ${startX + Math.min(3, values.length - 1) * gap} 40 l -6 -8 h 12 z`}
          />
          <text
            className="problem-depiction__callout"
            x={startX + Math.min(3, values.length - 1) * gap}
            y="28"
            textAnchor="middle"
          >
            fast +2
          </text>
        </>
      ) : null}
    </IllustrationFrame>
  );
}
