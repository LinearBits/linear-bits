import type { ReactNode } from 'react';
import { ArraySceneRow, ArrayScenePill } from './illustrationShared';
import type { ArrayIllustrationContext } from './arrayIllustrationContext';

export function renderArrayMutateIllustration(ctx: ArrayIllustrationContext): ReactNode {
  const { model, titleId, visual, values } = ctx;
  if (visual === 'stock-profit') {
    const prices = model.values.map(Number);
    if (prices.length === 0 || !prices.every(Number.isFinite)) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          enter numeric prices
        </text>
      );
    }
    const low = prices.reduce((minimum, price) => Math.min(minimum, price), prices[0]!);
    let lowestIndex = 0;
    let buy = 0;
    let sell = 0;
    let bestGain = 0;
    for (let index = 1; index < prices.length; index += 1) {
      const gain = (prices[index] ?? 0) - (prices[lowestIndex] ?? 0);
      if (gain > bestGain) {
        buy = lowestIndex;
        sell = index;
        bestGain = gain;
      }
      if ((prices[index] ?? Number.POSITIVE_INFINITY) < (prices[lowestIndex] ?? 0)) {
        lowestIndex = index;
      }
    }
    const high = prices.reduce((maximum, price) => Math.max(maximum, price), prices[0]!);
    const span = Math.max(1, high - low);
    const chartX = 48;
    const chartY = 69;
    const chartW = 262;
    const chartH = 43;
    const pointCoordinates = prices
      .map((value, index) => {
        const x = chartX + (index * chartW) / Math.max(1, prices.length - 1);
        const y = chartY - ((value - low) / span) * chartH;
        return { x, y };
      })
      .filter((chartPoint) => Number.isFinite(chartPoint.x) && Number.isFinite(chartPoint.y));
    const path = pointCoordinates
      .map((chartPoint, index) => `${index === 0 ? 'M' : 'L'} ${chartPoint.x} ${chartPoint.y}`)
      .join(' ');
    const point = (index: number) => ({
      x: chartX + (index * chartW) / Math.max(1, prices.length - 1),
      y: chartY - (((prices[index] ?? low) - low) / span) * chartH,
    });
    const buyPoint = point(buy);
    const sellPoint = point(sell);
    return (
      <>
        <text className="problem-depiction__small-label" x="14" y="16">
          {bestGain > 0 ? `best trade · ${prices.length} prices` : 'no profitable trade'}
        </text>
        <path
          className="problem-depiction__axis"
          d={`M ${chartX} ${chartY} H ${chartX + chartW}`}
        />
        <path
          className="problem-depiction__accent-line"
          d={path}
          style={{ fill: 'none', stroke: 'var(--accent)', strokeWidth: 2.4 }}
        />
        {pointCoordinates.map((chartPoint, index) => (
          <circle
            key={`price-${index}`}
            className="problem-depiction__route-point"
            cx={chartPoint.x}
            cy={chartPoint.y}
            r="2.5"
          />
        ))}
        {bestGain > 0 ? (
          <>
            <circle
              className="problem-depiction__route-point"
              cx={buyPoint.x}
              cy={buyPoint.y}
              r="4"
            />
            <circle
              className="problem-depiction__route-point"
              cx={sellPoint.x}
              cy={sellPoint.y}
              r="4"
            />
            <text className="problem-depiction__callout" x={buyPoint.x} y="80" textAnchor="middle">
              buy
            </text>
            <text className="problem-depiction__callout" x={sellPoint.x} y="80" textAnchor="middle">
              sell
            </text>
          </>
        ) : null}
        <ArrayScenePill x={258} y={17} width={76} active text={`gain ${bestGain}`} />
      </>
    );
  }

  if (visual === 'merge-arrays') {
    const upper = model.values.map(Number);
    const lower = model.secondaryValues.map(Number);
    const sorted = (row: number[]) =>
      row.every((value, index) => index === 0 || value >= row[index - 1]!);
    if (
      !upper.every(Number.isFinite) ||
      !lower.every(Number.isFinite) ||
      !sorted(upper) ||
      !sorted(lower)
    ) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          enter two sorted numeric arrays
        </text>
      );
    }
    const merged = new Array<number>(upper.length + lower.length);
    let left = upper.length - 1;
    let right = lower.length - 1;
    let write = merged.length - 1;
    while (right >= 0) {
      merged[write--] =
        left >= 0 && upper[left]! > lower[right]! ? upper[left--]! : lower[right--]!;
    }
    while (left >= 0) merged[write--] = upper[left--]!;
    return (
      <>
        {upper.length > 0 ? (
          <ArraySceneRow
            values={model.values.slice(-7)}
            y={21}
            cellHeight={14}
            maxWidth={214}
            label={upper.length > 7 ? 'left · last 7 shown' : 'left cursor'}
          />
        ) : null}
        {lower.length > 0 ? (
          <ArraySceneRow
            values={model.secondaryValues.slice(-7)}
            y={43}
            cellHeight={14}
            maxWidth={214}
            label={lower.length > 7 ? 'right · last 7 shown' : 'right cursor'}
          />
        ) : null}
        <path
          className="problem-depiction__motion-line"
          markerEnd={`url(#${titleId}-arrow)`}
          d="M 180 59 v 9"
        />
        {merged.length > 0 ? (
          <ArraySceneRow
            values={merged.slice(-7).map(String)}
            y={67}
            cellHeight={13}
            maxWidth={255}
            label={merged.length > 7 ? `merged · last 7 of ${merged.length}` : 'merged'}
            dataRow="merge-output"
          />
        ) : (
          <ArrayScenePill x={122} y={71} width={116} text="both arrays empty" />
        )}
      </>
    );
  }

  if (visual === 'move-zeros' || visual === 'dedupe') {
    const dedupe = visual === 'dedupe';
    const input = model.values.map(Number);
    if (
      !input.every(Number.isFinite) ||
      (dedupe && input.some((value, index) => index > 0 && value < input[index - 1]!))
    ) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          {dedupe ? 'enter a sorted numeric array' : 'enter a numeric array'}
        </text>
      );
    }
    const survivors = dedupe
      ? input.filter((value, index) => index === 0 || value !== input[index - 1])
      : input.filter((value) => value !== 0);
    const output = dedupe
      ? survivors
      : [...survivors, ...new Array<number>(input.length - survivors.length).fill(0)];
    return (
      <>
        {input.length > 0 ? (
          <ArraySceneRow
            values={model.values.slice(0, 7)}
            y={23}
            cellHeight={17}
            maxWidth={258}
            label={input.length > 7 ? 'input · first 7 shown' : 'input'}
          />
        ) : null}
        <path
          className="problem-depiction__motion-line"
          markerEnd={`url(#${titleId}-arrow)`}
          d="M 180 45 v 8"
        />
        {output.length > 0 ? (
          <ArraySceneRow
            values={output.slice(0, 7).map(String)}
            y={56}
            cellHeight={17}
            maxWidth={258}
            label={
              dedupe
                ? output.length > 7
                  ? `unique prefix · first 7 of ${output.length}`
                  : `unique prefix · k=${output.length}`
                : output.length > 7
                  ? 'after · first 7 shown'
                  : 'after'
            }
            dataRow="compacted-output"
          />
        ) : (
          <ArrayScenePill x={125} y={56} width={110} text={dedupe ? 'k=0' : 'empty array'} />
        )}
        <text className="problem-depiction__callout" x="180" y="82" textAnchor="middle">
          {dedupe ? 'values after k are unspecified' : 'zeros follow all nonzero values'}
        </text>
      </>
    );
  }

  if (visual === 'compact') {
    const survivors = values.filter((value) => value !== '0');
    const output = [...survivors, ...values.filter((value) => value === '0')];
    return (
      <>
        <ArraySceneRow values={values} y={23} cellHeight={17} maxWidth={258} label="read →" />
        <ArraySceneRow
          values={output}
          y={56}
          cellHeight={17}
          maxWidth={258}
          label="write →"
          dataRow="compacted-output"
        />
        <text className="problem-depiction__callout" x="180" y="82" textAnchor="middle">
          write survivors forward
        </text>
      </>
    );
  }

  if (visual === 'next-permutation') {
    const input = model.values.map(Number);
    if (input.length === 0 || !input.every(Number.isFinite)) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          enter a numeric permutation
        </text>
      );
    }
    let pivot = input.length - 2;
    while (pivot >= 0 && input[pivot]! >= input[pivot + 1]!) pivot -= 1;
    let successor = -1;
    const next = [...input];
    if (pivot >= 0) {
      successor = input.length - 1;
      while (input[successor]! <= input[pivot]!) successor -= 1;
      [next[pivot], next[successor]] = [next[successor]!, next[pivot]!];
    }
    for (let left = pivot + 1, right = next.length - 1; left < right; left += 1, right -= 1) {
      [next[left], next[right]] = [next[right]!, next[left]!];
    }
    const excerptStart = input.length > 7 ? Math.min(Math.max(0, pivot - 1), input.length - 7) : 0;
    const excerptEnd = Math.min(input.length, excerptStart + 7);
    const excerptIndexes = Array.from(
      { length: excerptEnd - excerptStart },
      (_, index) => excerptStart + index,
    );
    const before = model.values.slice(excerptStart, excerptEnd);
    const after = next.slice(excerptStart, excerptEnd).map(String);
    return (
      <>
        <text className="problem-depiction__small-label" x="14" y="16">
          {pivot < 0
            ? 'largest arrangement · wrap to ascending'
            : `pivot i=${pivot} · successor j=${successor}`}
        </text>
        <ArraySceneRow
          values={before}
          y={30}
          cellHeight={16}
          maxWidth={250}
          active={excerptIndexes.flatMap((index, shown) =>
            index === pivot || index === successor ? [shown] : [],
          )}
          label={input.length > 7 ? `before · indices ${excerptStart}–${excerptEnd - 1}` : 'before'}
        />
        <ArraySceneRow
          values={after}
          y={65}
          cellHeight={16}
          maxWidth={250}
          active={excerptIndexes.flatMap((index, shown) =>
            next[index] !== input[index] ? [shown] : [],
          )}
          label="next"
          dataRow="next-permutation-output"
        />
        <text className="problem-depiction__callout" x="180" y="92" textAnchor="middle">
          {pivot < 0 ? 'reverse every value' : 'swap → reverse suffix'}
        </text>
      </>
    );
  }

  if (visual === 'reverse') {
    const input = model.values;
    if (!input.every((value) => Number.isFinite(Number(value)))) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          enter a numeric array
        </text>
      );
    }
    const reversed = [...input].reverse();
    return (
      <>
        {input.length > 0 ? (
          <ArraySceneRow
            values={input.slice(0, 7)}
            y={22}
            cellHeight={16}
            maxWidth={258}
            label={input.length > 7 ? 'before · first 7 shown' : 'before'}
          />
        ) : null}
        <path
          className="problem-depiction__motion-line"
          markerEnd={`url(#${titleId}-arrow)`}
          d="M 180 44 v 9"
        />
        {reversed.length > 0 ? (
          <ArraySceneRow
            values={reversed.slice(0, 7)}
            y={56}
            cellHeight={16}
            maxWidth={258}
            label={reversed.length > 7 ? 'after · first 7 shown' : 'after'}
            dataRow="reverse-output"
          />
        ) : (
          <ArrayScenePill x={125} y={56} width={110} text="empty array" />
        )}
        <text className="problem-depiction__callout" x="180" y="84" textAnchor="middle">
          swap equal-distance endpoints
        </text>
      </>
    );
  }

  if (visual === 'rotate') {
    const source = model.values;
    const k = model.windowSize;
    if (
      source.length === 0 ||
      !source.every((value) => Number.isFinite(Number(value))) ||
      k === undefined ||
      !Number.isInteger(k) ||
      k < 0
    ) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          enter array and nonnegative shift k
        </text>
      );
    }
    const shift = k % source.length;
    const rotated =
      shift === 0 ? [...source] : [...source.slice(-shift), ...source.slice(0, -shift)];
    return (
      <>
        <ArraySceneRow
          values={source.slice(0, 7)}
          y={22}
          cellHeight={16}
          maxWidth={258}
          label={source.length > 7 ? 'before · first 7 shown' : `before · k=${k}`}
        />
        <path
          className="problem-depiction__motion-line"
          markerEnd={`url(#${titleId}-arrow)`}
          d="M 180 44 v 9"
        />
        <ArraySceneRow
          values={rotated.slice(0, 7)}
          y={56}
          cellHeight={16}
          maxWidth={258}
          label={`after · shift ${shift}`}
          dataRow="rotated-output"
        />
        <text className="problem-depiction__callout" x="180" y="84" textAnchor="middle">
          {shift === 0 ? 'same order · k mod n = 0' : 'tail wraps to the front'}
        </text>
      </>
    );
  }

  return null;
}
