import { countLabel } from '@/lib/utils/plural';
import {
  ArrayScenePill,
  ArraySceneRow,
  IllustrationFrame,
  type IllustrationProps,
} from './illustrationShared';

export function UniqueSubstringIllustration({ model, titleId }: IllustrationProps) {
  const source = model.stringText;
  if (source === undefined) {
    return (
      <IllustrationFrame model={model} titleId={titleId}>
        <text className="problem-depiction__small-label" x="14" y="30">
          enter a string s
        </text>
      </IllustrationFrame>
    );
  }
  const chars = [...source];
  if (chars.length === 0) {
    return (
      <IllustrationFrame model={model} titleId={titleId}>
        <text className="problem-depiction__small-label" x="14" y="30">
          empty string · longest length 0
        </text>
      </IllustrationFrame>
    );
  }
  const lastSeen = new Map<string, number>();
  let left = 0;
  let bestStart = 0;
  let bestLength = 0;
  for (let right = 0; right < chars.length; right += 1) {
    const previous = lastSeen.get(chars[right]!);
    if (previous !== undefined && previous >= left) left = previous + 1;
    lastSeen.set(chars[right]!, right);
    const length = right - left + 1;
    if (length > bestLength) {
      bestStart = left;
      bestLength = length;
    }
  }
  const bestEnd = bestStart + bestLength - 1;
  const displayStart =
    bestLength > 7 ? bestStart : Math.min(bestStart, Math.max(0, chars.length - 7));
  const shown = chars.slice(displayStart, displayStart + 7);
  const shownIndexes = shown.map((_, index) => displayStart + index);
  const active = shownIndexes.flatMap((index, shownIndex) =>
    index >= bestStart && index <= bestEnd ? [shownIndex] : [],
  );
  return (
    <IllustrationFrame model={model} titleId={titleId}>
      <text className="problem-depiction__small-label" x="14" y="16">
        {bestLength > 7
          ? `best unique span · first 7 of ${bestLength} shown`
          : `best unique span · indices ${bestStart}–${bestEnd}`}
      </text>
      <ArraySceneRow
        values={shown}
        y={32}
        active={active}
        showIndexes
        indexLabels={shownIndexes}
        dataRow="unique-substring-input"
      />
      <ArrayScenePill x={121} y={72} width={118} active text={`length ${bestLength}`} />
      <text className="problem-depiction__callout" x="180" y="95" textAnchor="middle">
        {`span ${bestStart}–${bestEnd}`}
      </text>
    </IllustrationFrame>
  );
}

export function MinWindowIllustration({ model, titleId }: IllustrationProps) {
  const pair = model.stringPair;
  if (!pair) {
    return (
      <IllustrationFrame model={model} titleId={titleId}>
        <text className="problem-depiction__small-label" x="14" y="30">
          enter strings s and t
        </text>
      </IllustrationFrame>
    );
  }
  const [s, t] = pair;
  const sChars = [...s];
  const tChars = [...t];
  if (tChars.length === 0) {
    return (
      <IllustrationFrame model={model} titleId={titleId}>
        <text className="problem-depiction__small-label" x="14" y="30">
          empty target · answer ""
        </text>
      </IllustrationFrame>
    );
  }
  const need = new Map<string, number>();
  const have = new Map<string, number>();
  for (const char of tChars) need.set(char, (need.get(char) ?? 0) + 1);
  let formed = 0;
  let left = 0;
  let bestStart = -1;
  let bestLength = Number.POSITIVE_INFINITY;
  for (let right = 0; right < sChars.length; right += 1) {
    const added = sChars[right]!;
    if (need.has(added)) {
      const count = (have.get(added) ?? 0) + 1;
      have.set(added, count);
      if (count === need.get(added)) formed += 1;
    }
    while (formed === need.size) {
      const length = right - left + 1;
      if (length < bestLength) {
        bestStart = left;
        bestLength = length;
      }
      const removed = sChars[left]!;
      if (need.has(removed)) {
        const count = (have.get(removed) ?? 0) - 1;
        have.set(removed, count);
        if (count < need.get(removed)!) formed -= 1;
      }
      left += 1;
    }
  }
  const found = bestStart >= 0;
  const bestEnd = found ? bestStart + bestLength - 1 : -1;
  const displayStart = found
    ? bestLength > 7
      ? bestStart
      : Math.min(bestStart, Math.max(0, sChars.length - 7))
    : 0;
  const shown = sChars.slice(displayStart, displayStart + 7);
  const active = shown.flatMap((_, index) =>
    displayStart + index >= bestStart && displayStart + index <= bestEnd ? [index] : [],
  );
  const answer = found ? sChars.slice(bestStart, bestStart + bestLength).join('') : '';
  return (
    <IllustrationFrame model={model} titleId={titleId}>
      <text className="problem-depiction__small-label" x="14" y="16">
        {!found
          ? 'no covering window'
          : bestLength > 7
            ? `best window · first 7 of ${bestLength} shown`
            : `best window · indices ${bestStart}–${bestEnd}`}
      </text>
      {shown.length > 0 ? (
        <ArraySceneRow
          values={shown}
          y={25}
          cellHeight={16}
          maxWidth={230}
          active={found ? active : []}
          label={
            sChars.length > 7
              ? `s · indices ${displayStart}–${displayStart + shown.length - 1}`
              : 's'
          }
          dataRow="min-window-s"
        />
      ) : null}
      <ArraySceneRow
        values={tChars.slice(0, 7)}
        y={54}
        cellHeight={16}
        maxWidth={230}
        label={tChars.length > 7 ? `t · first 7 of ${tChars.length}` : 't'}
        dataRow="min-window-t"
      />
      <ArrayScenePill
        x={105}
        y={75}
        width={150}
        active={found}
        text={
          found ? `answer ${answer.length > 8 ? `${answer.slice(0, 6)}…` : answer}` : 'answer ∅'
        }
      />
      <text className="problem-depiction__callout" x="180" y="96" textAnchor="middle">
        {found
          ? `length ${bestLength} · span ${bestStart}–${bestEnd}`
          : `need ${countLabel(tChars.length, 'character')}`}
      </text>
    </IllustrationFrame>
  );
}
