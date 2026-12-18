import type { ReactNode } from 'react';
import { ArraySceneRow, ArrayScenePill } from './illustrationShared';
import type { ArrayIllustrationContext } from './arrayIllustrationContext';

export function renderArrayRangeIllustration(ctx: ArrayIllustrationContext): ReactNode {
  const { model, titleId, visual, values } = ctx;
  if (visual === 'prefix-suffix') {
    const source = model.values.map(Number);
    if (source.length === 0 || !source.every(Number.isFinite)) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          enter numeric values to multiply around each index
        </text>
      );
    }
    const prefix: number[] = [];
    const output: number[] = [];
    let leftProduct = 1;
    for (let index = 0; index < source.length; index += 1) {
      prefix.push(leftProduct);
      output.push(leftProduct);
      leftProduct *= source[index]!;
    }
    let rightProduct = 1;
    for (let index = source.length - 1; index >= 0; index -= 1) {
      output[index] = output[index]! * rightProduct;
      rightProduct *= source[index]!;
    }
    if (!prefix.every(Number.isFinite) || !output.every(Number.isFinite)) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          product exceeds the numeric display range
        </text>
      );
    }
    const zeroIndexes = source.flatMap((value, index) => (value === 0 ? [index] : []));
    const focusIndex = zeroIndexes.length === 1 ? zeroIndexes[0]! : 0;
    const displayStart = Math.max(0, Math.min(focusIndex - 3, source.length - 7));
    const shownIndexes = model.values
      .slice(displayStart, displayStart + 7)
      .map((_, index) => displayStart + index);
    const label = (name: string) =>
      source.length > 7
        ? `${name} · indices ${shownIndexes[0]}–${shownIndexes[shownIndexes.length - 1]}`
        : name;
    return (
      <>
        <ArraySceneRow
          values={shownIndexes.map((index) => model.values[index]!)}
          y={20}
          cellHeight={14}
          maxWidth={250}
          label={label('input')}
          dataRow="product-input"
        />
        <ArraySceneRow
          values={shownIndexes.map((index) => String(prefix[index]))}
          y={46}
          cellHeight={14}
          maxWidth={250}
          label={label('left product')}
          dataRow="product-prefix"
        />
        <ArraySceneRow
          values={shownIndexes.map((index) => String(output[index]))}
          y={69}
          cellHeight={14}
          maxWidth={250}
          label={label('except self')}
          dataRow="product-output"
        />
        <path
          className="problem-depiction__motion-line"
          markerEnd={`url(#${titleId}-arrow)`}
          d="M 237 43 H 295"
        />
        <path
          className="problem-depiction__motion-line"
          markerEnd={`url(#${titleId}-arrow)`}
          d="M 283 66 H 206"
        />
      </>
    );
  }

  if (visual === 'histogram') {
    const bars = model.values.map(Number);
    if (bars.length === 0 || !bars.every((height) => Number.isFinite(height) && height >= 0)) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          enter nonnegative bar heights
        </text>
      );
    }
    const maxValue = bars.reduce((maximum, height) => Math.max(maximum, height), 1);
    const chartX = 48;
    const chartY = 80;
    const chartW = 266;
    const gap = Math.min(5, chartW / (bars.length * 3));
    const barWidth = (chartW - gap * (bars.length - 1)) / bars.length;
    const heightFor = (value: number) => (value / maxValue) * 48;
    let bestLeft = 0;
    let bestRight = -1;
    let bestHeight = 0;
    let bestArea = 0;
    const stack: number[] = [];
    for (let index = 0; index <= bars.length; index += 1) {
      const current = bars[index] ?? 0;
      while (stack.length > 0 && current < (bars[stack[stack.length - 1]!] ?? 0)) {
        const height = bars[stack.pop()!] ?? 0;
        const left = stack.length > 0 ? stack[stack.length - 1]! + 1 : 0;
        const right = index - 1;
        const area = height * (right - left + 1);
        if (area > bestArea) {
          bestLeft = left;
          bestRight = right;
          bestHeight = height;
          bestArea = area;
        }
      }
      if (index < bars.length) stack.push(index);
    }
    const spanX = chartX + bestLeft * (barWidth + gap);
    const spanWidth = (bestRight - bestLeft + 1) * barWidth + (bestRight - bestLeft) * gap;
    return (
      <>
        <text className="problem-depiction__small-label" x="14" y="16">
          {`best rectangle · ${bars.length} bars`}
        </text>
        {bestArea > 0 ? (
          <rect
            className="problem-depiction__field problem-depiction__field--active"
            x={spanX}
            y={chartY - heightFor(bestHeight)}
            width={spanWidth}
            height={heightFor(bestHeight)}
            rx="3"
            opacity="0.36"
          />
        ) : null}
        {bars.map((value, index) => {
          const height = heightFor(value);
          return (
            <rect
              key={`${value}-${index}`}
              className={
                bestArea > 0 && index >= bestLeft && index <= bestRight
                  ? 'problem-depiction__field problem-depiction__field--active'
                  : 'problem-depiction__field'
              }
              x={chartX + index * (barWidth + gap)}
              y={chartY - height}
              width={barWidth}
              height={height}
              rx="3"
            />
          );
        })}
        <path
          className="problem-depiction__axis"
          d={`M ${chartX - 6} ${chartY} H ${chartX + chartW + 6}`}
        />
        <ArrayScenePill x={245} y={17} width={90} active text={`area ${bestArea}`} />
      </>
    );
  }

  if (visual === 'task-schedule') {
    const tasks = model.values;
    const cooldown = model.cooldown;
    const counts = new Map<string, number>();
    for (const task of tasks) counts.set(task, (counts.get(task) ?? 0) + 1);
    const maxF = Math.max(0, ...counts.values());
    const countMax = [...counts.values()].filter((count) => count === maxF).length;
    const valid = cooldown !== undefined && cooldown >= 0 && Number.isInteger(cooldown);
    const frame = valid && tasks.length > 0 ? (maxF - 1) * (cooldown + 1) + countMax : 0;
    const answer = Math.max(tasks.length, frame);
    const idle = answer - tasks.length;
    return (
      <>
        <text className="problem-depiction__small-label" x="14" y="16">
          {valid ? `n=${cooldown} · ${tasks.length} tasks` : 'enter tasks and cooldown'}
        </text>
        {tasks.length > 0 ? (
          <ArraySceneRow
            values={values}
            y={31}
            active={
              valid
                ? values.flatMap((task, index) => (counts.get(task) === maxF ? [index] : []))
                : []
            }
            showIndexes
            label={tasks.length > 7 ? 'input · first 7 shown' : 'input tasks'}
            dataRow="task-input"
          />
        ) : (
          <text className="problem-depiction__callout" x="180" y="52" textAnchor="middle">
            no tasks to schedule
          </text>
        )}
        {valid ? (
          <>
            <ArrayScenePill x={39} y={72} width={82} text={`maxF ${maxF}`} />
            <ArrayScenePill x={139} y={72} width={82} text={`frame ${frame}`} />
            <ArrayScenePill x={239} y={72} width={82} active text={`answer ${answer}`} />
            <text className="problem-depiction__callout" x="180" y="94" textAnchor="middle">
              {idle === 0 ? 'no idle slots' : `${idle} idle slot${idle === 1 ? '' : 's'}`}
            </text>
          </>
        ) : null}
      </>
    );
  }

  if (visual === 'container-water' || visual === 'rain-water') {
    const heights = model.values.map(Number);
    if (
      heights.length === 0 ||
      !heights.every((height) => Number.isFinite(height) && height >= 0)
    ) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          enter nonnegative heights
        </text>
      );
    }
    const maxValue = heights.reduce((maximum, height) => Math.max(maximum, height), 1);
    const chartX = 48;
    const chartY = 80;
    const chartW = 266;
    const gap = Math.min(5, chartW / (heights.length * 3));
    const barWidth = (chartW - gap * (heights.length - 1)) / heights.length;
    const heightFor = (value: number) => (value / maxValue) * 48;
    let bestLeft = 0;
    let bestRight = heights.length - 1;
    let bestArea = 0;
    if (visual === 'container-water') {
      let left = 0;
      let right = heights.length - 1;
      while (left < right) {
        const area = Math.min(heights[left] ?? 0, heights[right] ?? 0) * (right - left);
        if (area > bestArea) {
          bestLeft = left;
          bestRight = right;
          bestArea = area;
        }
        if ((heights[left] ?? 0) <= (heights[right] ?? 0)) left += 1;
        else right -= 1;
      }
    }
    const waterAt = new Array<number>(heights.length).fill(0);
    if (visual === 'rain-water') {
      const leftPeaks = new Array<number>(heights.length).fill(0);
      let leftPeak = 0;
      for (let index = 0; index < heights.length; index += 1) {
        leftPeak = Math.max(leftPeak, heights[index] ?? 0);
        leftPeaks[index] = leftPeak;
      }
      let rightPeak = 0;
      for (let index = heights.length - 1; index >= 0; index -= 1) {
        rightPeak = Math.max(rightPeak, heights[index] ?? 0);
        waterAt[index] = Math.max(
          0,
          Math.min(leftPeaks[index] ?? 0, rightPeak) - (heights[index] ?? 0),
        );
      }
    }
    const totalWater = waterAt.reduce((total, amount) => total + amount, 0);
    const waterLevel = Math.min(heights[bestLeft] ?? 0, heights[bestRight] ?? 0);
    const waterY = chartY - heightFor(waterLevel);
    return (
      <>
        <text className="problem-depiction__small-label" x="14" y="16">
          {visual === 'container-water'
            ? `best two walls · ${heights.length} heights`
            : `water in dips · ${heights.length} heights`}
        </text>
        {visual === 'container-water' && bestRight > bestLeft ? (
          <rect
            className="problem-depiction__field problem-depiction__field--active"
            x={chartX + bestLeft * (barWidth + gap) + barWidth}
            y={waterY}
            width={Math.max(0, (bestRight - bestLeft) * (barWidth + gap) - barWidth)}
            height={chartY - waterY}
            rx="4"
            opacity="0.78"
            style={{ fill: 'color-mix(in srgb, #38bdf8 34%, var(--panel2))', stroke: '#38bdf8' }}
          />
        ) : null}
        {visual === 'rain-water'
          ? heights.map((height, index) => {
              const waterHeight = heightFor(height + (waterAt[index] ?? 0)) - heightFor(height);
              return waterHeight > 0 ? (
                <rect
                  key={`water-${index}`}
                  data-trapped-water-index={index}
                  className="problem-depiction__field problem-depiction__field--active"
                  x={chartX + index * (barWidth + gap)}
                  y={chartY - heightFor(height + (waterAt[index] ?? 0))}
                  width={barWidth}
                  height={waterHeight}
                  rx="3"
                  opacity="0.82"
                  style={{
                    fill: 'color-mix(in srgb, #38bdf8 34%, var(--panel2))',
                    stroke: '#38bdf8',
                  }}
                />
              ) : null;
            })
          : null}
        {heights.map((value, index) => {
          const height = heightFor(value);
          return (
            <rect
              key={`${value}-${index}`}
              className={
                visual === 'container-water' && (index === bestLeft || index === bestRight)
                  ? 'problem-depiction__field problem-depiction__field--active'
                  : 'problem-depiction__field'
              }
              x={chartX + index * (barWidth + gap)}
              y={chartY - height}
              width={barWidth}
              height={height}
              rx="3"
            />
          );
        })}
        <path
          className="problem-depiction__axis"
          d={`M ${chartX - 6} ${chartY} H ${chartX + chartW + 6}`}
        />
        <ArrayScenePill
          x={125}
          y={20}
          width={110}
          active
          text={visual === 'container-water' ? `area ${bestArea}` : `water ${totalWater}`}
        />
      </>
    );
  }
  return null;
}
