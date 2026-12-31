import {
  ArrayScenePill,
  ArraySceneRow,
  IllustrationFrame,
  type IllustrationProps,
} from './illustrationShared';

export function StringPairIllustration({ model, titleId }: IllustrationProps) {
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
  const sameLength = sChars.length === tChars.length;
  let valid = sameLength;
  let note = sameLength ? '' : `length ${sChars.length} vs ${tChars.length}`;
  let conflictIndex = -1;
  if (model.stringVisual === 'anagram') {
    const sCounts = new Map<string, number>();
    const tCounts = new Map<string, number>();
    for (const char of sChars) sCounts.set(char, (sCounts.get(char) ?? 0) + 1);
    for (const char of tChars) tCounts.set(char, (tCounts.get(char) ?? 0) + 1);
    const mismatch = [...new Set([...sCounts.keys(), ...tCounts.keys()])]
      .sort()
      .find((char) => sCounts.get(char) !== tCounts.get(char));
    valid = sameLength && mismatch === undefined;
    if (sameLength) {
      note =
        mismatch === undefined
          ? 'all letter counts cancel'
          : `count ${mismatch}: ${sCounts.get(mismatch) ?? 0} vs ${tCounts.get(mismatch) ?? 0}`;
    }
  } else if (sameLength) {
    const forward = new Map<string, string>();
    const reverse = new Map<string, string>();
    note = 'two-way mappings agree';
    for (let index = 0; index < sChars.length; index += 1) {
      const from = sChars[index]!;
      const to = tChars[index]!;
      const priorTo = forward.get(from);
      const priorFrom = reverse.get(to);
      if (priorTo !== undefined && priorTo !== to) {
        valid = false;
        conflictIndex = index;
        note = `${from} maps to ${priorTo}, then ${to}`;
        break;
      }
      if (priorFrom !== undefined && priorFrom !== from) {
        valid = false;
        conflictIndex = index;
        note = `${to} already paired with ${priorFrom}`;
        break;
      }
      forward.set(from, to);
      reverse.set(to, from);
    }
  }
  const displayStart =
    conflictIndex >= 7 ? Math.min(conflictIndex - 3, Math.max(0, sChars.length - 7)) : 0;
  const rowLabel = (name: string, length: number) =>
    length <= 7
      ? name
      : displayStart === 0
        ? `${name} · first 7 of ${length}`
        : `${name} · indices ${displayStart}–${Math.min(displayStart + 6, length - 1)}`;
  const active =
    conflictIndex >= displayStart && conflictIndex < displayStart + 7
      ? [conflictIndex - displayStart]
      : [];
  const visual = model.stringVisual;
  return (
    <IllustrationFrame model={model} titleId={titleId}>
      {sChars.length > 0 ? (
        <ArraySceneRow
          values={sChars.slice(displayStart, displayStart + 7)}
          y={22}
          cellHeight={16}
          maxWidth={230}
          label={rowLabel('s', sChars.length)}
          active={active}
          dataRow={`${visual}-s`}
        />
      ) : null}
      {tChars.length > 0 ? (
        <ArraySceneRow
          values={tChars.slice(displayStart, displayStart + 7)}
          y={51}
          cellHeight={16}
          maxWidth={230}
          label={rowLabel('t', tChars.length)}
          active={active}
          dataRow={`${visual}-t`}
        />
      ) : null}
      {sChars.length === 0 && tChars.length === 0 ? (
        <text className="problem-depiction__small-label" x="180" y="52" textAnchor="middle">
          both strings empty
        </text>
      ) : null}
      <ArrayScenePill
        x={110}
        y={73}
        width={140}
        active={valid}
        text={
          visual === 'anagram'
            ? valid
              ? 'true · anagram'
              : 'false · not anagram'
            : valid
              ? 'true · isomorphic'
              : 'false · not isomorphic'
        }
      />
      <text className="problem-depiction__callout" x="180" y="96" textAnchor="middle">
        {note}
      </text>
    </IllustrationFrame>
  );
}

export function CommonPrefixIllustration({ model, titleId }: IllustrationProps) {
  const words = model.stringWords;
  if (!words) {
    return (
      <IllustrationFrame model={model} titleId={titleId}>
        <text className="problem-depiction__small-label" x="14" y="30">
          enter an array of strings
        </text>
      </IllustrationFrame>
    );
  }
  let prefix = words[0] ?? '';
  let decisiveWord = 0;
  for (let index = 1; index < words.length; index += 1) {
    const previousLength = prefix.length;
    const word = words[index]!;
    let shared = 0;
    while (shared < prefix.length && shared < word.length && prefix[shared] === word[shared]) {
      shared += 1;
    }
    prefix = prefix.slice(0, shared);
    if (prefix.length < previousLength) decisiveWord = index;
  }
  const shownIndexes =
    words.length <= 3
      ? words.map((_, index) => index)
      : [0, 1, decisiveWord > 2 ? decisiveWord : 2];
  const displayedPrefix = prefix.length > 8 ? `${prefix.slice(0, 6)}…` : prefix || '∅';
  return (
    <IllustrationFrame model={model} titleId={titleId}>
      <text className="problem-depiction__small-label" x="345" y="16" textAnchor="end">
        {`prefix ${displayedPrefix} · ${prefix.length} chars`}
      </text>
      {words.length === 0 ? (
        <text className="problem-depiction__small-label" x="14" y="45">
          no words to compare
        </text>
      ) : null}
      {shownIndexes.map((sourceIndex, rowIndex) => {
        const word = words[sourceIndex]!;
        const y = 24 + rowIndex * 26;
        return word.length === 0 ? (
          <text key={sourceIndex} className="problem-depiction__small-label" x="70" y={y + 11}>
            {`word ${sourceIndex} · empty`}
          </text>
        ) : (
          <ArraySceneRow
            key={sourceIndex}
            values={[...word].slice(0, 7)}
            y={y}
            cellHeight={14}
            maxWidth={220}
            active={Array.from({ length: Math.min(prefix.length, 7) }, (_, index) => index)}
            label={
              word.length > 7
                ? `word ${sourceIndex} · first 7 of ${word.length}`
                : `word ${sourceIndex}`
            }
            dataRow={`prefix-word-${sourceIndex}`}
          />
        );
      })}
    </IllustrationFrame>
  );
}
