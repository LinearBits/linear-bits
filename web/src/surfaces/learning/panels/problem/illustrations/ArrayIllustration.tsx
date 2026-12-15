import type { ProblemIllustrationModel } from '../problemIllustrationModel';
import {
  IllustrationFrame,
  displayValues,
  arrayRowLayout,
  ArraySceneRow,
  ArrayScenePill,
  ArrayScenePointer,
  matchingPair,
  duplicateIndices,
  missingPositiveValue,
} from './illustrationShared';

export function ArrayIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
  const allValues = displayValues(model);
  const values = allValues.slice(0, 7);
  const visual = model.arrayVisual;
  const mainLayout = arrayRowLayout(values.length);
  const cellCenter = (index: number) =>
    mainLayout.startX + index * (mainLayout.cellWidth + mainLayout.gap) + mainLayout.cellWidth / 2;
  const pair =
    visual === 'two-sum-pointers' || visual === 'two-sum-map'
      ? matchingPair(allValues, model.target)
      : undefined;
  const pairIndexes =
    pair && pair[1] >= values.length ? [...pair] : values.map((_, index) => index);
  const pairValues = pairIndexes.map((index) => allValues[index] ?? '?');
  const pairLayout = arrayRowLayout(pairValues.length);
  const pairCellCenter = (index: number) =>
    pairLayout.startX + index * (pairLayout.cellWidth + pairLayout.gap) + pairLayout.cellWidth / 2;
  const pairLeft = pair ? pairIndexes.indexOf(pair[0]) : -1;
  const pairRight = pair ? pairIndexes.indexOf(pair[1]) : -1;
  const pairLabel = pair
    ? pairIndexes.length === 2 && allValues.length > 7
      ? 'matching positions in input'
      : allValues.length > 7
        ? 'matching pair · first 7 shown'
        : 'pair that reaches the target'
    : model.target === undefined
      ? 'enter a target to check pairs'
      : allValues.length > 7
        ? 'no pair in input · first 7 shown'
        : 'no pair reaches the target';

  const scene = (() => {
    if (visual === 'two-sum-pointers') {
      return (
        <>
          <text className="problem-depiction__small-label" x="14" y="16">
            {pairLabel}
          </text>
          <ArraySceneRow
            values={pairValues}
            y={31}
            active={pair ? [pairLeft, pairRight] : []}
            showIndexes
            indexLabels={pairIndexes.map((index) => index + 1)}
          />
          {pair ? <ArrayScenePointer x={pairCellCenter(pairLeft)} y={28} /> : null}
          {pair ? <ArrayScenePointer x={pairCellCenter(pairRight)} y={28} /> : null}
          <ArrayScenePill
            x={112}
            y={72}
            width={136}
            active={Boolean(pair)}
            text={
              pair
                ? `${pairValues[pairLeft]} + ${pairValues[pairRight]} = ${model.target}`
                : model.target === undefined
                  ? 'target needed'
                  : 'no matching pair'
            }
          />
        </>
      );
    }

    if (visual === 'two-sum-map') {
      const current = pair ? pairRight : 0;
      const complement =
        model.target !== undefined &&
        Number.isFinite(Number(model.target)) &&
        Number.isFinite(Number(pairValues[current]))
          ? Number(model.target) - Number(pairValues[current])
          : '?';
      return (
        <>
          <text className="problem-depiction__small-label" x="14" y="16">
            {pairLabel}
          </text>
          <ArraySceneRow
            values={pairValues}
            y={29}
            active={pair ? [pairLeft, pairRight] : []}
            showIndexes
            indexLabels={pairIndexes}
          />
          <path
            className="problem-depiction__motion-line"
            markerEnd={`url(#${titleId}-arrow)`}
            d={`M ${pairCellCenter(current)} 61 C ${pairCellCenter(current)} 76, 115 76, 134 76`}
          />
          <ArrayScenePill x={144} y={68} width={102} active text={`need ${complement}`} />
          <ArrayScenePill x={252} y={68} width={83} text={pair ? 'seen map' : 'no match'} />
          {pair ? (
            <text className="problem-depiction__callout" x="180" y="93" textAnchor="middle">
              {`${allValues[pair[0]]} + ${allValues[pair[1]]} = ${model.target} · [${pair[0]}, ${pair[1]}]`}
            </text>
          ) : null}
        </>
      );
    }

    if (visual === 'window') {
      if (model.maxWindowSum) {
        const source = model.values.map(Number);
        const k = model.windowSize;
        if (
          source.length === 0 ||
          !source.every(Number.isFinite) ||
          k === undefined ||
          !Number.isInteger(k) ||
          k < 1 ||
          k > source.length
        ) {
          return (
            <text className="problem-depiction__small-label" x="14" y="16">
              enter numeric values and valid k
            </text>
          );
        }
        let sum = source.slice(0, k).reduce((total, value) => total + value, 0);
        let bestSum = sum;
        let bestStart = 0;
        for (let right = k; right < source.length; right += 1) {
          sum += source[right]! - source[right - k]!;
          if (sum > bestSum) {
            bestSum = sum;
            bestStart = right - k + 1;
          }
        }
        const displayStart =
          k > 7 ? bestStart : Math.min(bestStart, Math.max(0, source.length - 7));
        const shown = model.values.slice(displayStart, displayStart + 7);
        const shownIndexes = shown.map((_, index) => displayStart + index);
        const active = shownIndexes.flatMap((index, shownIndex) =>
          index >= bestStart && index < bestStart + k ? [shownIndex] : [],
        );
        const layout = arrayRowLayout(shown.length);
        const shownCenter = (index: number) =>
          layout.startX + index * (layout.cellWidth + layout.gap) + layout.cellWidth / 2;
        const windowStart = shownCenter(active[0]!) - layout.cellWidth / 2;
        const windowEnd = shownCenter(active[active.length - 1]!) + layout.cellWidth / 2;
        return (
          <>
            <text className="problem-depiction__small-label" x="14" y="16">
              {k > 7
                ? `best window · first 7 of ${k} shown`
                : source.length > 7
                  ? `best window · indices ${bestStart}–${bestStart + k - 1}`
                  : 'maximum fixed window sum'}
            </text>
            <path
              className="problem-depiction__accent-line"
              d={`M ${windowStart} 27 v -6 H ${windowEnd} v 6`}
            />
            <ArraySceneRow
              values={shown}
              y={32}
              active={active}
              showIndexes
              indexLabels={shownIndexes}
            />
            <text className="problem-depiction__callout" x={windowStart} y="84" textAnchor="start">
              remove left
            </text>
            <text className="problem-depiction__callout" x="180" y="84" textAnchor="middle">
              {`k=${k} · max ${bestSum}`}
            </text>
            <text className="problem-depiction__callout" x={windowEnd} y="84" textAnchor="end">
              add right
            </text>
          </>
        );
      }
      if (model.values.length === 0) {
        return (
          <text className="problem-depiction__small-label" x="14" y="16">
            enter values to view a window
          </text>
        );
      }
      if (
        model.windowSize !== undefined &&
        (!Number.isInteger(model.windowSize) ||
          model.windowSize < 1 ||
          model.windowSize > model.values.length)
      ) {
        return (
          <text className="problem-depiction__small-label" x="14" y="16">
            enter a valid window size k
          </text>
        );
      }
      const width = Math.max(
        1,
        Math.min(values.length, model.windowSize ?? Math.min(3, values.length)),
      );
      const start = Math.max(0, Math.floor((values.length - width) / 2));
      const active = Array.from({ length: width }, (_, index) => start + index);
      const numericWindow = values.slice(start, start + width).map(Number);
      const sum = numericWindow.reduce((total, value) => total + value, 0);
      const windowStart = cellCenter(start) - mainLayout.cellWidth / 2;
      const windowEnd = cellCenter(start + width - 1) + mainLayout.cellWidth / 2;
      return (
        <>
          <text className="problem-depiction__small-label" x="14" y="16">
            keep a live window
          </text>
          <path
            className="problem-depiction__accent-line"
            d={`M ${windowStart} 27 v -6 H ${windowEnd} v 6`}
          />
          <ArraySceneRow values={values} y={32} active={active} showIndexes />
          <text className="problem-depiction__callout" x={windowStart} y="84" textAnchor="start">
            remove left
          </text>
          <text className="problem-depiction__callout" x="180" y="84" textAnchor="middle">
            {model.windowSize === undefined
              ? 'expand → shrink'
              : model.windowSize > 7
                ? `k=${model.windowSize} · first 7 shown`
                : numericWindow.every(Number.isFinite)
                  ? `k=${model.windowSize} · sum ${sum}`
                  : `k=${model.windowSize} cells`}
          </text>
          <text className="problem-depiction__callout" x={windowEnd} y="84" textAnchor="end">
            add right
          </text>
        </>
      );
    }

    if (visual === 'bubble-sort') {
      const source = model.values.map(Number);
      if (source.length === 0 || !source.every(Number.isFinite)) {
        return (
          <text className="problem-depiction__small-label" x="14" y="16">
            enter numeric values to compare neighbors
          </text>
        );
      }
      const inversion = source.findIndex(
        (value, index) => index + 1 < source.length && value > source[index + 1]!,
      );
      const displayStart = Math.max(0, Math.min(inversion - 2, source.length - 7));
      const shown = model.values.slice(displayStart, displayStart + 7);
      const shownIndexes = shown.map((_, index) => displayStart + index);
      const layout = arrayRowLayout(shown.length);
      const center = (index: number) =>
        layout.startX + index * (layout.cellWidth + layout.gap) + layout.cellWidth / 2;
      const left = inversion - displayStart;
      const right = left + 1;
      return (
        <>
          <text className="problem-depiction__small-label" x="14" y="16">
            {inversion >= 0
              ? `first inversion · indices ${inversion}–${inversion + 1}`
              : source.length > 7
                ? 'input already sorted · first 7 shown'
                : 'input already sorted'}
          </text>
          <ArraySceneRow
            values={shown}
            y={31}
            active={inversion >= 0 ? [left, right] : []}
            showIndexes
            indexLabels={shownIndexes}
            dataRow="bubble-input"
          />
          {inversion >= 0 ? (
            <path
              className="problem-depiction__motion-line"
              markerEnd={`url(#${titleId}-arrow)`}
              d={`M ${center(left)} 72 C ${center(left)} 84, ${center(right)} 84, ${center(right)} 72`}
            />
          ) : null}
          <text className="problem-depiction__callout" x="180" y="83" textAnchor="middle">
            {inversion >= 0
              ? `swap ${model.values[inversion]} and ${model.values[inversion + 1]}`
              : 'no swap needed'}
          </text>
        </>
      );
    }

    if (visual === 'selection-sort') {
      const source = model.values.map(Number);
      if (source.length === 0 || !source.every(Number.isFinite)) {
        return (
          <text className="problem-depiction__small-label" x="14" y="16">
            enter numeric values to select a minimum
          </text>
        );
      }
      const minimum = source.reduce(
        (bestIndex, value, index) => (value < source[bestIndex]! ? index : bestIndex),
        0,
      );
      const shownIndexes =
        minimum >= 7 ? [0, minimum] : model.values.slice(0, 7).map((_, index) => index);
      const shown = shownIndexes.map((index) => model.values[index]!);
      const layout = arrayRowLayout(shown.length);
      const center = (index: number) =>
        layout.startX + index * (layout.cellWidth + layout.gap) + layout.cellWidth / 2;
      const minimumShown = shownIndexes.indexOf(minimum);
      return (
        <>
          <text className="problem-depiction__small-label" x="14" y="16">
            {minimum >= 7
              ? `front and minimum · input indices 0, ${minimum}`
              : source.length > 7
                ? 'full-input minimum · first 7 shown'
                : 'scan the suffix for its minimum'}
          </text>
          <ArraySceneRow
            values={shown}
            y={31}
            active={minimum === 0 ? [0] : [0, minimumShown]}
            showIndexes
            indexLabels={shownIndexes}
            dataRow="selection-input"
          />
          <ArrayScenePointer x={center(minimumShown)} y={28} />
          {minimum !== 0 ? (
            <path
              className="problem-depiction__motion-line"
              markerEnd={`url(#${titleId}-arrow)`}
              d={`M ${center(minimumShown)} 72 C ${center(minimumShown)} 84, ${center(0)} 84, ${center(0)} 72`}
            />
          ) : null}
          <text className="problem-depiction__callout" x="180" y="83" textAnchor="middle">
            {minimum === 0 ? 'front already minimum' : `place ${shown[minimumShown]} at index 0`}
          </text>
        </>
      );
    }

    if (visual === 'insertion-sort') {
      const source = model.values.map(Number);
      if (source.length === 0 || !source.every(Number.isFinite)) {
        return (
          <text className="problem-depiction__small-label" x="14" y="16">
            enter numeric values to insert a key
          </text>
        );
      }
      const key = source.findIndex((value, index) => index > 0 && value < source[index - 1]!);
      if (key < 0) {
        return (
          <>
            <text className="problem-depiction__small-label" x="14" y="16">
              {source.length > 7 ? 'input already sorted · first 7 shown' : 'input already sorted'}
            </text>
            <ArraySceneRow
              values={model.values.slice(0, 7)}
              y={31}
              showIndexes
              dataRow="insertion-input"
            />
            <text className="problem-depiction__callout" x="180" y="83" textAnchor="middle">
              no insertion needed
            </text>
          </>
        );
      }
      let destination = key;
      while (destination > 0 && source[destination - 1]! > source[key]!) destination -= 1;
      const displayStart = Math.max(0, key - 6);
      const shownIndexes =
        destination < displayStart
          ? [destination, key]
          : model.values.slice(displayStart, key + 1).map((_, index) => displayStart + index);
      const shown = shownIndexes.map((index) => model.values[index]!);
      const layout = arrayRowLayout(shown.length);
      const center = (index: number) =>
        layout.startX + index * (layout.cellWidth + layout.gap) + layout.cellWidth / 2;
      const destinationShown = shownIndexes.indexOf(destination);
      const keyShown = shownIndexes.indexOf(key);
      return (
        <>
          <text className="problem-depiction__small-label" x="14" y="16">
            {shownIndexes.length === 2 && key - destination > 6
              ? `key and insertion point · input indices ${destination}, ${key}`
              : `sorted prefix + key · input indices ${shownIndexes[0]}–${key}`}
          </text>
          <ArraySceneRow
            values={shown}
            y={31}
            active={[destinationShown, keyShown]}
            showIndexes
            indexLabels={shownIndexes}
            dataRow="insertion-input"
          />
          <ArrayScenePointer x={center(keyShown)} y={28} />
          <path
            className="problem-depiction__motion-line"
            markerEnd={`url(#${titleId}-arrow)`}
            d={`M ${center(keyShown)} 70 C ${center(keyShown) - 34} 84, ${center(destinationShown)} 84, ${center(destinationShown)} 70`}
          />
          <text className="problem-depiction__callout" x="180" y="83" textAnchor="middle">
            {`insert ${model.values[key]} at ${destination} · shift ${key - destination}`}
          </text>
        </>
      );
    }

    if (visual === 'merge-sort') {
      const source = model.values.map(Number);
      if (source.length === 0 || !source.every(Number.isFinite)) {
        return (
          <text className="problem-depiction__small-label" x="14" y="16">
            enter numeric values to split and merge
          </text>
        );
      }
      if (source.length === 1) {
        return (
          <>
            <text className="problem-depiction__small-label" x="14" y="16">
              one value is already sorted
            </text>
            <ArraySceneRow values={model.values} y={31} dataRow="merged-output" />
          </>
        );
      }
      const splitAt = Math.ceil(source.length / 2);
      const left = source.slice(0, splitAt).sort((a, b) => a - b);
      const right = source.slice(splitAt).sort((a, b) => a - b);
      const merged: number[] = [];
      let leftIndex = 0;
      let rightIndex = 0;
      while (leftIndex < left.length || rightIndex < right.length) {
        if (
          rightIndex >= right.length ||
          (leftIndex < left.length && left[leftIndex]! <= right[rightIndex]!)
        ) {
          merged.push(left[leftIndex++]!);
        } else {
          merged.push(right[rightIndex++]!);
        }
      }
      const leftShown = left.slice(0, 4).map(String);
      const rightShown = right.slice(0, 4).map(String);
      const mergedShown = merged.slice(0, 7).map(String);
      return (
        <>
          <text className="problem-depiction__small-label" x="14" y="15">
            sort each half, then merge their fronts
          </text>
          <ArraySceneRow
            values={leftShown}
            y={26}
            cellHeight={15}
            maxWidth={122}
            centerX={94}
            label={`left sorted · ${leftShown.length}/${left.length}`}
            dataRow="left-sorted-run"
          />
          <ArraySceneRow
            values={rightShown}
            y={26}
            cellHeight={15}
            maxWidth={122}
            centerX={266}
            label={`right sorted · ${rightShown.length}/${right.length}`}
            dataRow="right-sorted-run"
          />
          <path
            className="problem-depiction__motion-line"
            markerEnd={`url(#${titleId}-arrow)`}
            d="M 105 48 C 118 57, 145 60, 164 62"
          />
          <path
            className="problem-depiction__motion-line"
            markerEnd={`url(#${titleId}-arrow)`}
            d="M 255 48 C 242 57, 215 60, 196 62"
          />
          <ArraySceneRow
            values={mergedShown}
            y={63}
            cellHeight={15}
            maxWidth={230}
            label={`merged · ${mergedShown.length}/${merged.length}`}
            dataRow="merged-output"
          />
        </>
      );
    }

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
        numbers.every(
          (number) => Number.isInteger(number) && number >= 1 && number <= full.length,
        ) &&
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
        numbers.every(
          (number) => Number.isInteger(number) && number >= 1 && number < full.length,
        ) &&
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
        jumpNumbers.length > 0 &&
        jumpNumbers.every((value) => Number.isInteger(value) && value >= 0);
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
              <text
                className="problem-depiction__callout"
                x={buyPoint.x}
                y="80"
                textAnchor="middle"
              >
                buy
              </text>
              <text
                className="problem-depiction__callout"
                x={sellPoint.x}
                y="80"
                textAnchor="middle"
              >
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
      const excerptStart =
        input.length > 7 ? Math.min(Math.max(0, pivot - 1), input.length - 7) : 0;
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
            label={
              input.length > 7 ? `before · indices ${excerptStart}–${excerptEnd - 1}` : 'before'
            }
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

    return (
      <>
        <text className="problem-depiction__small-label" x="14" y="16">
          scan one position, preserve the invariant
        </text>
        <ArraySceneRow
          values={values}
          y={31}
          active={[Math.min(2, values.length - 1)]}
          showIndexes
        />
        <ArrayScenePointer x={cellCenter(Math.min(2, values.length - 1))} y={28} />
        <path
          className="problem-depiction__motion-line"
          markerEnd={`url(#${titleId}-arrow)`}
          d="M 108 76 H 250"
        />
        <text className="problem-depiction__callout" x="180" y="84" textAnchor="middle">
          update → keep going
        </text>
      </>
    );
  })();

  return (
    <IllustrationFrame model={model} titleId={titleId}>
      <g data-array-visual={visual}>{scene}</g>
    </IllustrationFrame>
  );
}
