import type { ProblemIllustrationModel } from '../problemIllustrationModel';
import { IllustrationFrame } from './illustrationShared';

export function GridIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
  const rows =
    model.grid.length > 0
      ? model.grid
      : [
          ['0', '0', '1'],
          ['1', '0', '1'],
          ['1', '1', '1'],
        ];
  const rowCount = rows.length;
  const colCount = Math.max(...rows.map((row) => row.length));
  const cell = Math.min(22, 72 / rowCount, 270 / colCount);
  const width = colCount * cell;
  const height = rowCount * cell;
  const startX = (360 - width) / 2;
  const startY = 24 + (72 - height) / 2;
  const binaryGrid = rows
    .flat()
    .every((value) => value === '' || ['0', '1', '.', '∅'].includes(value));
  const targetRow = model.target
    ? rows.findIndex((row) => row.some((value) => value === model.target))
    : -1;
  const targetCol =
    targetRow >= 0 ? (rows[targetRow]?.findIndex((value) => value === model.target) ?? -1) : -1;
  const routeStartX = model.target ? startX + width - cell / 2 : startX + cell / 2;
  const routeEndX =
    targetCol >= 0 ? startX + targetCol * cell + cell / 2 : startX + width - cell / 2;
  const routeEndY =
    targetRow >= 0 ? startY + targetRow * cell + cell / 2 : startY + height - cell / 2;

  return (
    <IllustrationFrame model={model} titleId={titleId}>
      {rows.flatMap((row, rowIndex) =>
        Array.from({ length: colCount }, (_, colIndex) => {
          const value = row[colIndex] ?? '';
          const active =
            value !== '' &&
            ((model.target !== undefined && value === model.target) ||
              (binaryGrid && !['0', '.', '∅'].includes(value)));
          return (
            <g key={`${rowIndex}-${colIndex}`}>
              <rect
                className={
                  active
                    ? 'problem-depiction__grid-cell problem-depiction__grid-cell--active'
                    : 'problem-depiction__grid-cell'
                }
                x={startX + colIndex * cell}
                y={startY + rowIndex * cell}
                width={cell - 2}
                height={cell - 2}
                rx="4"
              />
              {cell >= 18 && value ? (
                <text
                  className="problem-depiction__grid-value"
                  x={startX + colIndex * cell + (cell - 2) / 2}
                  y={startY + rowIndex * cell + cell / 2 + 3}
                  textAnchor="middle"
                >
                  {value}
                </text>
              ) : null}
            </g>
          );
        }),
      )}
      <path
        className="problem-depiction__route"
        markerEnd={`url(#${titleId}-arrow)`}
        d={`M ${routeStartX} ${startY + cell / 2} C ${routeStartX} ${
          startY + height * 0.55
        }, ${routeEndX} ${startY + height * 0.45}, ${routeEndX} ${routeEndY}`}
      />
      <circle
        className="problem-depiction__route-point"
        cx={routeStartX}
        cy={startY + cell / 2}
        r="4"
      />
      <circle
        className="problem-depiction__route-point problem-depiction__route-point--end"
        cx={routeEndX}
        cy={routeEndY}
        r="5"
      />
      <text
        className="problem-depiction__callout"
        x={routeStartX + (model.target ? 8 : -8)}
        y={startY + cell / 2 - 7}
        textAnchor={model.target ? 'start' : 'end'}
      >
        start
      </text>
      <text className="problem-depiction__callout" x={startX + width + 7} y={routeEndY + 3}>
        {model.target ? 'target' : 'goal'}
      </text>
    </IllustrationFrame>
  );
}
