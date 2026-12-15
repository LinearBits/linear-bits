import type { ProblemIllustrationModel } from '../problemIllustrationModel';
import { IllustrationFrame } from './illustrationShared';

export function IntervalsIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
  const intervals =
    model.grid.length > 0
      ? model.grid.slice(0, 5)
      : [
          ['1', '4'],
          ['3', '7'],
          ['6', '9'],
        ];
  const numeric = intervals.flat().map(Number).filter(Number.isFinite);
  const min = numeric.length ? Math.min(...numeric) : 0;
  const max = numeric.length ? Math.max(...numeric) : 10;
  const span = Math.max(1, max - min);
  const xFor = (value: string) => 38 + ((Number(value) - min) / span) * 284;
  const firstStart = Number(intervals[0]?.[0]);
  const firstEnd = Number(intervals[0]?.[1]);
  const secondStart = Number(intervals[1]?.[0]);
  const secondEnd = Number(intervals[1]?.[1]);
  const overlapStart = Math.max(firstStart, secondStart);
  const overlapEnd = Math.min(firstEnd, secondEnd);
  const hasOverlap =
    Number.isFinite(overlapStart) && Number.isFinite(overlapEnd) && overlapEnd > overlapStart;

  return (
    <IllustrationFrame model={model} titleId={titleId}>
      <path className="problem-depiction__axis" d="M 34 94 H 326" />
      {hasOverlap ? (
        <>
          <rect
            className="problem-depiction__overlap"
            x={xFor(String(overlapStart))}
            y="28"
            width={Math.max(5, xFor(String(overlapEnd)) - xFor(String(overlapStart)))}
            height="62"
            rx="4"
          />
          <text
            className="problem-depiction__callout"
            x={(xFor(String(overlapStart)) + xFor(String(overlapEnd))) / 2}
            y="24"
            textAnchor="middle"
          >
            overlap
          </text>
        </>
      ) : null}
      {intervals.map((interval, index) => {
        const start = xFor(interval[0] ?? String(min));
        const end = xFor(interval[1] ?? String(max));
        const y = 34 + index * 13;
        return (
          <g key={`${interval.join('-')}-${index}`}>
            <rect
              className={
                index === 1
                  ? 'problem-depiction__interval problem-depiction__interval--active'
                  : 'problem-depiction__interval'
              }
              x={Math.min(start, end)}
              y={y}
              width={Math.max(12, Math.abs(end - start))}
              height="10"
              rx="5"
            />
            <text className="problem-depiction__index" x={Math.min(start, end)} y={y - 2}>
              {interval.join(' → ')}
            </text>
          </g>
        );
      })}
      <text className="problem-depiction__callout" x="34" y="98">
        earlier
      </text>
      <text className="problem-depiction__callout" x="326" y="98" textAnchor="end">
        later
      </text>
    </IllustrationFrame>
  );
}
