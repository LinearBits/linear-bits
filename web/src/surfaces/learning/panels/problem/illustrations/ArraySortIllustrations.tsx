import type { ReactNode } from 'react';
import {
  arrayRowLayout,
  ArraySceneRow,
  ArrayScenePill,
  ArrayScenePointer,
} from './illustrationShared';
import type { ArrayIllustrationContext } from './arrayIllustrationContext';

export function renderArraySortIllustration(ctx: ArrayIllustrationContext): ReactNode {
  const {
    model,
    titleId,
    visual,
    allValues,
    values,
    mainLayout,
    cellCenter,
    pair,
    pairIndexes,
    pairValues,
    pairCellCenter,
    pairLeft,
    pairRight,
    pairLabel,
  } = ctx;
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
      const displayStart = k > 7 ? bestStart : Math.min(bestStart, Math.max(0, source.length - 7));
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

  return null;
}
