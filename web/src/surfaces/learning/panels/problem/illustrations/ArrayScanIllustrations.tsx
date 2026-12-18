import type { ReactNode } from 'react';
import {
  arrayRowLayout,
  ArraySceneRow,
  ArrayScenePill,
  ArrayScenePointer,
  duplicateIndices,
  missingPositiveValue,
} from './illustrationShared';
import type { ArrayIllustrationContext } from './arrayIllustrationContext';

export function renderArrayScanIllustration(ctx: ArrayIllustrationContext): ReactNode {
  const { model, visual, allValues, values, cellCenter } = ctx;
  if (visual === 'quick-sort') {
    const source = model.values.map(Number);
    if (source.length === 0 || !source.every(Number.isFinite)) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          enter numeric values to partition around a pivot
        </text>
      );
    }
    const pivot = source[Math.floor(source.length / 2)]!;
    const smaller = model.values.filter((value) => Number(value) < pivot);
    const equal = model.values.filter((value) => Number(value) === pivot);
    const larger = model.values.filter((value) => Number(value) > pivot);
    const partitioned = [...smaller, ...equal, ...larger];
    const displayStart = Math.max(0, Math.min(smaller.length - 3, partitioned.length - 7));
    const shown = partitioned.slice(displayStart, displayStart + 7);
    const shownIndexes = shown.map((_, index) => displayStart + index);
    const active = shownIndexes.flatMap((index, shownIndex) =>
      index >= smaller.length && index < smaller.length + equal.length ? [shownIndex] : [],
    );
    const layout = arrayRowLayout(shown.length);
    const center = (index: number) =>
      layout.startX + index * (layout.cellWidth + layout.gap) + layout.cellWidth / 2;
    return (
      <>
        <text className="problem-depiction__small-label" x="14" y="16">
          {partitioned.length > 7
            ? `partitioned around ${pivot} · positions ${displayStart}–${displayStart + shown.length - 1}`
            : `partitioned around pivot ${pivot}`}
        </text>
        <ArraySceneRow
          values={shown}
          y={31}
          active={active}
          showIndexes
          indexLabels={shownIndexes}
          dataRow="quick-partition"
        />
        <ArrayScenePointer x={center(active[0]!)} y={28} />
        <text className="problem-depiction__callout" x="65" y="83" textAnchor="middle">
          {`less ${smaller.length}`}
        </text>
        <text className="problem-depiction__callout" x="180" y="83" textAnchor="middle">
          {`equal ${equal.length}`}
        </text>
        <text className="problem-depiction__callout" x="295" y="83" textAnchor="middle">
          {`greater ${larger.length}`}
        </text>
      </>
    );
  }

  if (visual === 'duplicate-missing') {
    const full = model.values;
    const numbers = full.map(Number);
    const duplicate = duplicateIndices(full);
    const missing = missingPositiveValue(full);
    const valid =
      duplicate !== undefined &&
      missing !== undefined &&
      numbers.every((number) => Number.isInteger(number) && number >= 1 && number <= full.length) &&
      new Set(numbers).size === full.length - 1;
    const shownIndexes =
      valid && duplicate[1] >= values.length ? [...duplicate] : values.map((_, index) => index);
    const shownValues = shownIndexes.map((index) => allValues[index] ?? '?');
    const active = valid
      ? shownIndexes.flatMap((index, shown) =>
          index === duplicate[0] || index === duplicate[1] ? [shown] : [],
        )
      : [];
    return (
      <>
        <text className="problem-depiction__small-label" x="14" y="16">
          {valid
            ? shownIndexes.length === 2 && full.length > 7
              ? 'duplicate positions in input'
              : full.length > 7
                ? 'XOR result · first 7 shown'
                : 'XOR separates duplicate and missing'
            : 'input needs one duplicate and one missing'}
        </text>
        <ArraySceneRow
          values={shownValues}
          y={29}
          active={active}
          showIndexes
          indexLabels={shownIndexes}
        />
        {valid ? (
          <>
            <ArrayScenePill
              x={68}
              y={70}
              width={102}
              active
              text={`duplicate ${numbers[duplicate[1]]}`}
            />
            <ArrayScenePill x={190} y={70} width={102} text={`missing ${missing}`} />
            <path className="problem-depiction__accent-line" d="M 181 72 v 14" />
          </>
        ) : null}
      </>
    );
  }

  if (visual === 'duplicate-cycle') {
    const full = model.values;
    const numbers = full.map(Number);
    const duplicate = duplicateIndices(full);
    const counts = new Map<number, number>();
    for (const number of numbers) counts.set(number, (counts.get(number) ?? 0) + 1);
    const valid =
      duplicate !== undefined &&
      numbers.every((number) => Number.isInteger(number) && number >= 1 && number < full.length) &&
      [...counts.values()].filter((count) => count > 1).length === 1;
    const shownIndexes =
      valid && duplicate[1] >= values.length ? [...duplicate] : values.map((_, index) => index);
    const shownValues = shownIndexes.map((index) => allValues[index] ?? '?');
    const active = valid
      ? shownIndexes.flatMap((index, shown) =>
          index === duplicate[0] || index === duplicate[1] ? [shown] : [],
        )
      : [];
    return (
      <>
        <text className="problem-depiction__small-label" x="14" y="16">
          {valid
            ? shownIndexes.length === 2 && full.length > 7
              ? 'duplicate positions in input'
              : full.length > 7
                ? 'cycle entry · first 7 shown'
                : 'cycle entrance is the duplicate'
            : 'input needs one repeated value'}
        </text>
        <ArraySceneRow
          values={shownValues}
          y={31}
          active={active}
          showIndexes
          indexLabels={shownIndexes}
        />
        {valid ? (
          <ArrayScenePill
            x={122}
            y={72}
            width={116}
            active
            text={`duplicate ${numbers[duplicate[1]]}`}
          />
        ) : null}
      </>
    );
  }

  if (visual === 'intersection') {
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
    const shared: number[] = [];
    let upperIndex = 0;
    let lowerIndex = 0;
    while (upperIndex < upper.length && lowerIndex < lower.length) {
      const left = upper[upperIndex]!;
      const right = lower[lowerIndex]!;
      if (left === right) {
        shared.push(left);
        upperIndex += 1;
        lowerIndex += 1;
      } else if (left < right) upperIndex += 1;
      else lowerIndex += 1;
    }
    return (
      <>
        {upper.length > 0 ? (
          <ArraySceneRow
            values={model.values.slice(0, 7)}
            y={24}
            cellHeight={16}
            maxWidth={244}
            label={upper.length > 7 ? 'row A · first 7 shown' : 'row A'}
          />
        ) : null}
        {lower.length > 0 ? (
          <ArraySceneRow
            values={model.secondaryValues.slice(0, 7)}
            y={50}
            cellHeight={16}
            maxWidth={244}
            label={lower.length > 7 ? 'row B · first 7 shown' : 'row B'}
          />
        ) : null}
        {shared.length > 0 ? (
          <ArraySceneRow
            values={shared.slice(0, 7).map(String)}
            y={76}
            cellHeight={13}
            maxWidth={244}
            label={
              shared.length > 7 ? `intersection · first 7 of ${shared.length}` : 'intersection'
            }
            dataRow="intersection-output"
          />
        ) : (
          <ArrayScenePill x={122} y={72} width={116} text="no common values" />
        )}
      </>
    );
  }

  if (visual === 'majority-vote') {
    const votes = model.values.map(Number);
    if (votes.length === 0 || !votes.every(Number.isFinite)) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          enter numeric votes
        </text>
      );
    }
    const counts = new Map<number, number>();
    for (const vote of votes) counts.set(vote, (counts.get(vote) ?? 0) + 1);
    let topValue = votes[0]!;
    let topCount = 0;
    for (const [value, count] of counts) {
      if (count > topCount) {
        topValue = value;
        topCount = count;
      }
    }
    const majority = topCount > votes.length / 2 ? topValue : undefined;
    const active =
      majority === undefined
        ? []
        : values.flatMap((value, index) => (Number(value) === majority ? [index] : []));
    return (
      <>
        <text className="problem-depiction__small-label" x="14" y="16">
          {votes.length > 7 ? 'verify majority · first 7 shown' : 'verify more than half'}
        </text>
        <ArraySceneRow values={values} y={31} active={active} showIndexes />
        <ArrayScenePill
          x={78}
          y={72}
          width={100}
          active={majority !== undefined}
          text={majority === undefined ? 'no majority' : `majority ${majority}`}
        />
        <ArrayScenePill x={183} y={72} width={99} text={`${topCount}/${votes.length} votes`} />
      </>
    );
  }

  if (visual === 'jump-reach') {
    const jumpNumbers = model.values.map(Number);
    const hasJumps =
      jumpNumbers.length > 0 && jumpNumbers.every((value) => Number.isInteger(value) && value >= 0);
    if (!hasJumps) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          enter nonnegative integer jump lengths
        </text>
      );
    }
    const last = jumpNumbers.length - 1;
    let reach = 0;
    for (let index = 0; index <= reach && index <= last; index += 1) {
      reach = Math.max(reach, index + jumpNumbers[index]!);
      if (reach >= last) break;
    }
    reach = Math.min(reach, Math.max(0, last));
    const visibleReach = Math.min(reach, values.length - 1);
    return (
      <>
        <text className="problem-depiction__small-label" x="14" y="16">
          {model.values.length > 7
            ? `${reach >= last ? 'last reachable' : 'stuck'} · first 7 shown`
            : reach >= last
              ? 'last index is reachable'
              : 'stuck before last index'}
        </text>
        <ArraySceneRow
          values={values}
          y={33}
          active={values.flatMap((_, index) => (index <= reach ? [index] : []))}
          showIndexes
        />
        {visibleReach > 0 ? (
          <path
            className="problem-depiction__accent-line"
            d={`M ${cellCenter(0)} 28 V 23 H ${cellCenter(visibleReach)} V 28`}
          />
        ) : null}
        {reach < values.length ? <ArrayScenePointer x={cellCenter(reach)} y={29} /> : null}
        <ArrayScenePill
          x={126}
          y={72}
          width={108}
          active={reach >= last}
          text={`reach ${reach} / ${last}`}
        />
      </>
    );
  }

  if (visual === 'max-product') {
    const source = model.values.map(Number);
    if (source.length === 0 || !source.every(Number.isFinite)) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          enter numeric values to track products
        </text>
      );
    }
    let maxEnding = source[0]!;
    let minEnding = source[0]!;
    let maxStart = 0;
    let minStart = 0;
    let best = source[0]!;
    let bestStart = 0;
    let bestEnd = 0;
    for (let index = 1; index < source.length; index += 1) {
      const value = source[index]!;
      const candidates = [
        { product: value, start: index },
        { product: maxEnding * value, start: maxStart },
        { product: minEnding * value, start: minStart },
      ];
      const maximum = candidates.reduce((current, candidate) =>
        candidate.product > current.product ? candidate : current,
      );
      const minimum = candidates.reduce((current, candidate) =>
        candidate.product < current.product ? candidate : current,
      );
      maxEnding = maximum.product;
      minEnding = minimum.product;
      maxStart = maximum.start;
      minStart = minimum.start;
      if (maxEnding > best) {
        best = maxEnding;
        bestStart = maxStart;
        bestEnd = index;
      }
    }
    if (!Number.isFinite(best)) {
      return (
        <text className="problem-depiction__small-label" x="14" y="16">
          product exceeds the numeric display range
        </text>
      );
    }
    const spanLength = bestEnd - bestStart + 1;
    const displayStart =
      spanLength > 7 ? bestStart : Math.min(bestStart, Math.max(0, source.length - 7));
    const shown = model.values.slice(displayStart, displayStart + 7);
    const shownIndexes = shown.map((_, index) => displayStart + index);
    const active = shownIndexes.flatMap((index, shownIndex) =>
      index >= bestStart && index <= bestEnd ? [shownIndex] : [],
    );
    return (
      <>
        <text className="problem-depiction__small-label" x="14" y="16">
          {spanLength > 7
            ? `best span · first 7 of ${spanLength} shown`
            : `best product · indices ${bestStart}–${bestEnd}`}
        </text>
        <ArraySceneRow
          values={shown}
          y={30}
          active={active}
          showIndexes
          indexLabels={shownIndexes}
          dataRow="max-product-input"
        />
        <ArrayScenePill x={67} y={71} width={102} active text={`product ${best}`} />
        <ArrayScenePill x={190} y={71} width={102} text={`span ${bestStart}–${bestEnd}`} />
      </>
    );
  }

  return null;
}
