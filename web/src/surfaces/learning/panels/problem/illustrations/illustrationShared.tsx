import type { ReactNode } from 'react';
import type { ProblemIllustrationModel } from '../problemIllustrationModel';

const FALLBACK_VALUES = ['a', 'b', 'c', 'd', 'e', 'f'] as const;

export const VIEW_WIDTH = 360;
const VIEW_HEIGHT = 118;
const HINT_PAD_X = 10;
const HINT_GAP = 4;
const HINT_HEIGHT = 14;
const HINT_Y = VIEW_HEIGHT - 18;

export interface IllustrationProps {
  model: ProblemIllustrationModel;
  titleId: string;
}

export interface IllustrationFrameProps extends IllustrationProps {
  children: ReactNode;
}

function HintStrip({ hints }: { hints: ProblemIllustrationModel['hints'] }) {
  const count = hints.length;
  const width = (VIEW_WIDTH - HINT_PAD_X * 2 - HINT_GAP * Math.max(0, count - 1)) / count;
  const midY = HINT_Y + HINT_HEIGHT / 2;

  return (
    <g className="problem-depiction__hints" aria-label={`How to read: ${hints.join(', ')}`}>
      {hints.map((hint, index) => {
        const x = HINT_PAD_X + index * (width + HINT_GAP);
        const indexCx = x + 9;
        return (
          <g key={hint}>
            <rect
              className={
                index === 1
                  ? 'problem-depiction__hint problem-depiction__hint--active'
                  : 'problem-depiction__hint'
              }
              x={x}
              y={HINT_Y}
              width={width}
              height={HINT_HEIGHT}
              rx={HINT_HEIGHT / 2}
            />
            <circle className="problem-depiction__hint-index" cx={indexCx} cy={midY} r="5.5" />
            <text
              className="problem-depiction__hint-number"
              x={indexCx}
              y={midY + 2.5}
              textAnchor="middle"
            >
              {index + 1}
            </text>
            <text className="problem-depiction__hint-text" x={x + 17} y={midY + 2.5}>
              {hint}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function IllustrationFrame({ model, titleId, children }: IllustrationFrameProps) {
  return (
    <figure className="problem-depiction" data-illustration-kind={model.kind}>
      <svg
        className="problem-depiction__svg"
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        role="img"
        aria-labelledby={titleId}
        preserveAspectRatio="xMidYMid meet"
      >
        <title id={titleId}>{`${model.label}: ${model.detail}`}</title>
        <rect
          className="problem-depiction__backdrop"
          x="1"
          y="1"
          width={VIEW_WIDTH - 2}
          height={VIEW_HEIGHT - 2}
          rx="11"
        />
        <defs>
          <marker
            id={`${titleId}-arrow`}
            markerWidth="7"
            markerHeight="7"
            refX="6"
            refY="3.5"
            orient="auto"
          >
            <path className="problem-depiction__arrow-head" d="M 0 0 L 7 3.5 L 0 7 z" />
          </marker>
        </defs>
        {children}
        <HintStrip hints={model.hints} />
      </svg>
    </figure>
  );
}

export function displayValues(model: ProblemIllustrationModel): string[] {
  return model.values.length > 0 ? model.values : [...FALLBACK_VALUES];
}

export function arrayRowLayout(count: number, maxWidth = 286, centerX = VIEW_WIDTH / 2) {
  const safeCount = Math.max(1, count);
  const gap = 4;
  const cellWidth = Math.min(33, (maxWidth - gap * Math.max(0, safeCount - 1)) / safeCount);
  const totalWidth = safeCount * cellWidth + (safeCount - 1) * gap;
  return { cellWidth, gap, startX: centerX - totalWidth / 2, totalWidth };
}

export function ArraySceneRow({
  values,
  y,
  active = [],
  faded = [],
  cellHeight = 22,
  showIndexes = false,
  indexLabels,
  maxWidth,
  centerX,
  label,
  brackets = true,
  dataRow,
}: {
  values: string[];
  y: number;
  active?: readonly number[];
  faded?: readonly number[];
  cellHeight?: number;
  showIndexes?: boolean;
  indexLabels?: readonly (number | string)[];
  maxWidth?: number;
  centerX?: number;
  label?: string;
  brackets?: boolean;
  dataRow?: string;
}) {
  const rowValues = values.length > 0 ? values.slice(0, 7) : FALLBACK_VALUES.slice(0, 4);
  const { cellWidth, gap, startX, totalWidth } = arrayRowLayout(
    rowValues.length,
    maxWidth,
    centerX,
  );
  const valueY = y + cellHeight / 2 + 3.5;
  const bracketY = y + cellHeight / 2 + 7;

  return (
    <g data-array-row={dataRow}>
      {label ? (
        <text className="problem-depiction__small-label" x={startX} y={y - 5}>
          {label}
        </text>
      ) : null}
      {brackets ? (
        <text
          className="problem-depiction__bracket"
          x={startX - 12}
          y={bracketY}
          textAnchor="middle"
        >
          [
        </text>
      ) : null}
      {rowValues.map((value, index) => {
        const x = startX + index * (cellWidth + gap);
        const isActive = active.includes(index);
        return (
          <g key={`${value}-${index}`} opacity={faded.includes(index) ? 0.38 : 1}>
            <rect
              className={
                isActive
                  ? 'problem-depiction__cell problem-depiction__cell--active'
                  : 'problem-depiction__cell'
              }
              x={x}
              y={y}
              width={cellWidth}
              height={cellHeight}
              rx={Math.min(6, cellHeight / 3)}
            />
            <text
              className="problem-depiction__value"
              x={x + cellWidth / 2}
              y={valueY}
              textAnchor="middle"
            >
              {value}
            </text>
            {showIndexes ? (
              <text
                className="problem-depiction__index"
                x={x + cellWidth / 2}
                y={y + cellHeight + 9}
                textAnchor="middle"
              >
                {indexLabels?.[index] ?? index}
              </text>
            ) : null}
          </g>
        );
      })}
      {brackets ? (
        <text
          className="problem-depiction__bracket"
          x={startX + totalWidth + 12}
          y={bracketY}
          textAnchor="middle"
        >
          ]
        </text>
      ) : null}
    </g>
  );
}

export function ArrayScenePill({
  x,
  y,
  width,
  text,
  active = false,
}: {
  x: number;
  y: number;
  width: number;
  text: string;
  active?: boolean;
}) {
  return (
    <g>
      <rect
        className={
          active
            ? 'problem-depiction__field problem-depiction__field--active'
            : 'problem-depiction__field'
        }
        x={x}
        y={y}
        width={width}
        height="17"
        rx="8.5"
      />
      <text
        className="problem-depiction__tiny-value"
        x={x + width / 2}
        y={y + 11}
        textAnchor="middle"
      >
        {text}
      </text>
    </g>
  );
}

export function ArrayScenePointer({ x, y, label }: { x: number; y: number; label?: string }) {
  return (
    <g>
      <path className="problem-depiction__pointer" d={`M ${x} ${y} l -5 -7 h 10 z`} />
      {label ? (
        <text className="problem-depiction__small-label" x={x} y={y - 11} textAnchor="middle">
          {label}
        </text>
      ) : null}
    </g>
  );
}

export function matchingPair(
  values: string[],
  target: string | undefined,
): readonly [number, number] | undefined {
  const targetNumber = target === undefined ? Number.NaN : Number(target);
  if (Number.isFinite(targetNumber)) {
    const seen = new Map<number, number>();
    for (let right = 0; right < values.length; right += 1) {
      const value = Number(values[right]);
      if (!Number.isFinite(value)) continue;
      const left = seen.get(targetNumber - value);
      if (left !== undefined) return [left, right];
      if (!seen.has(value)) seen.set(value, right);
    }
  }
  return undefined;
}

export function duplicateIndices(values: string[]): readonly [number, number] | undefined {
  const seen = new Map<number, number>();
  for (let index = 0; index < values.length; index += 1) {
    const value = Number(values[index]);
    if (!Number.isFinite(value)) continue;
    const previous = seen.get(value);
    if (previous !== undefined) return [previous, index];
    seen.set(value, index);
  }
  return undefined;
}

export function missingPositiveValue(values: string[]) {
  const numbers = values.map(Number);
  if (!numbers.every((value) => Number.isInteger(value) && value > 0)) return undefined;
  const present = new Set(numbers);
  for (let value = 1; value <= values.length + 1; value += 1) {
    if (!present.has(value)) return value;
  }
  return undefined;
}
