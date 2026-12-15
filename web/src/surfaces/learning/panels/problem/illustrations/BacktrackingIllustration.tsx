import type { ProblemIllustrationModel } from '../problemIllustrationModel';
import { IllustrationFrame, displayValues } from './illustrationShared';

export function BacktrackingIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
  const labels = displayValues(model).slice(0, 3);
  const paths = [
    'M 180 40 L 115 66',
    'M 180 40 L 245 66',
    'M 115 66 L 75 90',
    'M 115 66 L 145 90',
    'M 245 66 L 215 90',
    'M 245 66 L 285 90',
  ];
  const nodes = [
    [180, 36, 'start'],
    [115, 66, `+${labels[0] ?? 'a'}`],
    [245, 66, `skip`],
    [75, 90, `+${labels[1] ?? 'b'}`],
    [145, 90, 'undo'],
    [215, 90, `+${labels[2] ?? 'c'}`],
    [285, 90, 'undo'],
  ] as const;

  return (
    <IllustrationFrame model={model} titleId={titleId}>
      {paths.map((path) => (
        <path
          key={path}
          className="problem-depiction__flow-line"
          markerEnd={`url(#${titleId}-arrow)`}
          d={path}
        />
      ))}
      {nodes.map(([x, y, label], index) => (
        <g key={`${label}-${index}`}>
          <circle
            className={
              index === 3 || index === 5
                ? 'problem-depiction__node problem-depiction__node--active'
                : 'problem-depiction__node'
            }
            cx={x}
            cy={y}
            r={index === 0 ? 14 : 12}
          />
          <text className="problem-depiction__tiny-value" x={x} y={y + 3} textAnchor="middle">
            {label}
          </text>
        </g>
      ))}
    </IllustrationFrame>
  );
}
