import type { ProblemIllustrationModel } from '../problemIllustrationModel';
import { IllustrationFrame, displayValues } from './illustrationShared';

export function GraphIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
  const labels =
    model.edges.length > 0
      ? [...new Set(model.edges.flat())].slice(0, 8)
      : displayValues(model).slice(0, 7);
  const centerX = 180;
  const centerY = 58;
  const radiusX = 118;
  const radiusY = 28;
  const positions = new Map(
    labels.map((label, index) => {
      const angle = -Math.PI / 2 + (index / labels.length) * Math.PI * 2;
      return [
        label,
        [centerX + Math.cos(angle) * radiusX, centerY + Math.sin(angle) * radiusY] as const,
      ];
    }),
  );
  const edges =
    model.edges.length > 0
      ? model.edges
      : labels.slice(1).map((label, index) => [labels[index]!, label] as const);

  return (
    <IllustrationFrame model={model} titleId={titleId}>
      {edges.map(([from, to], index) => {
        const start = positions.get(from);
        const end = positions.get(to);
        if (!start || !end) return null;
        return (
          <path
            key={`${from}-${to}-${index}`}
            className="problem-depiction__flow-line"
            markerEnd={`url(#${titleId}-arrow)`}
            d={`M ${start[0]} ${start[1]} L ${end[0]} ${end[1]}`}
          />
        );
      })}
      {labels.map((label, index) => {
        const position = positions.get(label)!;
        return (
          <g key={`${label}-${index}`}>
            <circle
              className={
                index === 0 || index === labels.length - 1
                  ? 'problem-depiction__node problem-depiction__node--active'
                  : 'problem-depiction__node'
              }
              cx={position[0]}
              cy={position[1]}
              r="12"
            />
            <text
              className="problem-depiction__value"
              x={position[0]}
              y={position[1] + 4}
              textAnchor="middle"
            >
              {label}
            </text>
          </g>
        );
      })}
      {labels[0] && positions.get(labels[0]) ? (
        <text
          className="problem-depiction__callout"
          x={positions.get(labels[0])![0] + 18}
          y={positions.get(labels[0])![1] + 3}
        >
          start
        </text>
      ) : null}
      {labels.length > 1 && positions.get(labels[labels.length - 1]!) ? (
        <text
          className="problem-depiction__callout"
          x={positions.get(labels[labels.length - 1]!)![0] + 18}
          y={positions.get(labels[labels.length - 1]!)![1] + 3}
        >
          next
        </text>
      ) : null}
    </IllustrationFrame>
  );
}
