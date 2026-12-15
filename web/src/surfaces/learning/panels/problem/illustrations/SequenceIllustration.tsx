import { countLabel } from '@/lib/utils/plural';
import type { ProblemIllustrationModel } from '../problemIllustrationModel';
import {
  ArrayScenePill,
  ArraySceneRow,
  IllustrationFrame,
  VIEW_WIDTH,
  displayValues,
} from './illustrationShared';

function StringPairIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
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

function CommonPrefixIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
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

function UniqueSubstringIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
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

function MinWindowIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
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

function ParenthesesIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
  const text = model.stringText;
  if (text === undefined) {
    return (
      <IllustrationFrame model={model} titleId={titleId}>
        <text className="problem-depiction__small-label" x="14" y="30">
          enter string s
        </text>
      </IllustrationFrame>
    );
  }

  const remove = model.stringVisual === 'min-remove-parentheses';
  const chars = [...text];
  const unmatchedOpen: number[] = [];
  const unmatchedClose: number[] = [];
  chars.forEach((char, index) => {
    if (char === '(') unmatchedOpen.push(index);
    if (char === ')') {
      if (unmatchedOpen.length > 0) unmatchedOpen.pop();
      else unmatchedClose.push(index);
    }
  });
  const marked = [...unmatchedClose, ...unmatchedOpen].sort((a, b) => a - b);
  const markedSet = new Set(marked);
  const unmatchedCloseSet = new Set(unmatchedClose);
  const result: string[] = [];
  const inserted: number[] = [];
  chars.forEach((char, index) => {
    if (remove && markedSet.has(index)) return;
    if (!remove && unmatchedCloseSet.has(index)) {
      inserted.push(result.length);
      result.push('(');
    }
    result.push(char);
  });
  if (!remove) {
    unmatchedOpen.forEach(() => {
      inserted.push(result.length);
      result.push(')');
    });
  }

  const excerptStart = (focus: number, length: number) =>
    Math.max(0, Math.min(focus - 3, length - 7));
  const inputStart = excerptStart(marked[0] ?? 0, chars.length);
  const resultStart = remove
    ? Math.min(
        chars.slice(0, inputStart).filter((_, index) => !markedSet.has(index)).length,
        Math.max(0, result.length - 7),
      )
    : excerptStart(inserted[0] ?? 0, result.length);
  const rowLabel = (name: string, start: number, length: number) =>
    length <= 7 ? name : `${name} · indices ${start}–${Math.min(start + 6, length - 1)}`;

  return (
    <IllustrationFrame model={model} titleId={titleId}>
      {chars.length > 0 ? (
        <ArraySceneRow
          values={chars.slice(inputStart, inputStart + 7)}
          y={22}
          cellHeight={17}
          maxWidth={240}
          label={rowLabel('s', inputStart, chars.length)}
          active={marked
            .filter((index) => index >= inputStart && index < inputStart + 7)
            .map((index) => index - inputStart)}
          brackets={false}
          dataRow="parentheses-input"
        />
      ) : (
        <text className="problem-depiction__small-label" x="180" y="36" textAnchor="middle">
          empty s
        </text>
      )}
      {result.length > 0 ? (
        <ArraySceneRow
          values={result.slice(resultStart, resultStart + 7)}
          y={54}
          cellHeight={17}
          maxWidth={240}
          label={rowLabel(remove ? 'result' : 'one completion', resultStart, result.length)}
          active={inserted
            .filter((index) => index >= resultStart && index < resultStart + 7)
            .map((index) => index - resultStart)}
          brackets={false}
          dataRow={remove ? 'parentheses-result' : 'parentheses-completion'}
        />
      ) : (
        <text className="problem-depiction__small-label" x="180" y="65" textAnchor="middle">
          {remove ? 'result is empty' : 'empty string is valid'}
        </text>
      )}
      <ArrayScenePill
        x={105}
        y={77}
        width={150}
        active={marked.length > 0}
        text={remove ? `${marked.length} removed` : `${marked.length} to add`}
      />
      <text className="problem-depiction__callout" x="180" y="102" textAnchor="middle">
        {remove
          ? marked.length > 0
            ? 'rebuild without marked brackets'
            : 'already valid'
          : `${unmatchedClose.length} “(” before · ${unmatchedOpen.length} “)” after`}
      </text>
    </IllustrationFrame>
  );
}

function WordBreakIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
  const text = model.stringText;
  const dictionary = model.stringWords;
  if (text === undefined || dictionary === undefined) {
    return (
      <IllustrationFrame model={model} titleId={titleId}>
        <text className="problem-depiction__small-label" x="14" y="30">
          {text === undefined ? 'enter string s' : 'enter wordDict'}
        </text>
      </IllustrationFrame>
    );
  }

  const chars = [...text];
  const words = [...new Set(dictionary.filter((word) => word.length > 0))];
  type TrieNode = { children: Map<string, TrieNode>; terminal: boolean };
  const root: TrieNode = { children: new Map(), terminal: false };
  words.forEach((word) => {
    let node = root;
    for (const char of word) {
      let next = node.children.get(char);
      if (!next) {
        next = { children: new Map(), terminal: false };
        node.children.set(char, next);
      }
      node = next;
    }
    node.terminal = true;
  });
  const reachable = Array<boolean>(chars.length + 1).fill(false);
  const previous: Array<number | undefined> = Array(chars.length + 1).fill(undefined);
  reachable[0] = true;
  for (let start = 0; start < chars.length; start += 1) {
    if (!reachable[start]) continue;
    let node = root;
    for (let end = start; end < chars.length; end += 1) {
      const next = node.children.get(chars[end]!);
      if (!next) break;
      node = next;
      if (node.terminal) {
        reachable[end + 1] = true;
        previous[end + 1] ??= start;
      }
    }
  }

  const accepted = reachable[chars.length] ?? false;
  const furthest = reachable.lastIndexOf(true);
  const parts: string[] = [];
  if (accepted) {
    let cursor = chars.length;
    while (cursor > 0) {
      const start = previous[cursor];
      if (start === undefined) break;
      parts.unshift(chars.slice(start, cursor).join(''));
      cursor = start;
    }
  }
  const focusCut = accepted ? chars.length : furthest;
  const focusStart = previous[focusCut] ?? 0;
  const inputStart = Math.max(0, Math.min(focusStart - 2, chars.length - 7));
  const inputLabel =
    chars.length <= 7
      ? 's'
      : `s · indices ${inputStart}–${Math.min(inputStart + 6, chars.length - 1)}`;
  const dictText = words.slice(0, 3).join(' · ');
  const dictionaryLabel =
    words.length === 0
      ? 'dict: empty'
      : words.length <= 3 && dictText.length <= 30
        ? `dict: ${dictText}`
        : `dict: ${countLabel(words.length, 'word')}`;
  const splitText = parts.length <= 3 ? parts.join(' | ') : '';
  const finalWord = parts.at(-1) ?? '';
  const finalPreview = `${finalWord.slice(0, 12)}${finalWord.length > 12 ? '…' : ''}`;
  const outcome =
    chars.length === 0
      ? 'dp[0] is the seed; no word used'
      : accepted
        ? splitText.length > 0 && splitText.length <= 30
          ? splitText
          : `${countLabel(parts.length, 'word')} · final ${finalPreview}`
        : `furthest reachable cut ${furthest} of ${chars.length}`;

  return (
    <IllustrationFrame model={model} titleId={titleId}>
      {chars.length > 0 ? (
        <ArraySceneRow
          values={chars.slice(inputStart, inputStart + 7)}
          y={23}
          cellHeight={18}
          maxWidth={240}
          label={inputLabel}
          active={chars
            .slice(inputStart, inputStart + 7)
            .map((_, index) => index + inputStart)
            .filter((index) => index >= focusStart && index < focusCut)
            .map((index) => index - inputStart)}
          brackets={false}
          dataRow="word-break-input"
        />
      ) : (
        <text className="problem-depiction__small-label" x="180" y="37" textAnchor="middle">
          empty s
        </text>
      )}
      <text className="problem-depiction__small-label" x="180" y="63" textAnchor="middle">
        {dictionaryLabel}
      </text>
      <ArrayScenePill
        x={105}
        y={76}
        width={150}
        active={accepted && chars.length > 0}
        text={chars.length === 0 ? 'empty prefix' : `dp[${chars.length}] = ${accepted}`}
      />
      <text className="problem-depiction__callout" x="180" y="101" textAnchor="middle">
        {outcome}
      </text>
    </IllustrationFrame>
  );
}

function WordWrapIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
  const words = model.stringWords;
  const width = model.wrapWidth;
  if (!words || width === undefined || !Number.isSafeInteger(width) || width < 0) {
    return (
      <IllustrationFrame model={model} titleId={titleId}>
        <text className="problem-depiction__small-label" x="14" y="30">
          {!words ? 'enter words' : 'enter a nonnegative maxWidth'}
        </text>
      </IllustrationFrame>
    );
  }

  const best = Array<number>(words.length + 1).fill(Infinity);
  const next = Array<number>(words.length).fill(-1);
  best[words.length] = 0;
  for (let start = words.length - 1; start >= 0; start -= 1) {
    let length = 0;
    for (let end = start; end < words.length; end += 1) {
      length += words[end]!.length + (end > start ? 1 : 0);
      if (length > width) break;
      const slack = width - length;
      const cost = (end === words.length - 1 ? 0 : slack * slack) + best[end + 1]!;
      if (cost < best[start]!) {
        best[start] = cost;
        next[start] = end + 1;
      }
    }
  }

  const lines: Array<{ text: string; cost: number; last: boolean }> = [];
  for (let start = 0; start < words.length && next[start]! > start; start = next[start]!) {
    const end = next[start]!;
    const text = words.slice(start, end).join(' ');
    const last = end === words.length;
    lines.push({ text, cost: last ? 0 : (width - text.length) ** 2, last });
  }
  const invalidWord = words.find((word) => word.length > width);
  const visibleLines =
    lines.length <= 3
      ? lines.map((line, index) => ({ line, index }))
      : [
          { line: lines[0]!, index: 0 },
          { line: lines[1]!, index: 1 },
          { line: lines.at(-1)!, index: lines.length - 1 },
        ];

  return (
    <IllustrationFrame model={model} titleId={titleId}>
      <text className="problem-depiction__small-label" x="14" y="16">
        {`width ${width} · ${countLabel(words.length, 'word')}`}
      </text>
      <ArrayScenePill
        x={238}
        y={6}
        width={108}
        active={Number.isFinite(best[0])}
        text={Number.isFinite(best[0]) ? `cost ${best[0]}` : 'no layout'}
      />
      {words.length > 0 ? (
        <ArraySceneRow
          values={words.slice(0, 6)}
          y={24}
          cellHeight={17}
          maxWidth={235}
          label={words.length > 6 ? `first 6 of ${words.length}` : 'words'}
          dataRow="word-wrap-input"
        />
      ) : (
        <text className="problem-depiction__small-label" x="14" y="43">
          empty word list
        </text>
      )}
      {invalidWord ? (
        <text className="problem-depiction__callout" x="180" y="76" textAnchor="middle">
          {`no layout · ${invalidWord.slice(0, 16)} exceeds width ${width}`}
        </text>
      ) : words.length === 0 ? (
        <text className="problem-depiction__callout" x="180" y="76" textAnchor="middle">
          no lines · cost 0
        </text>
      ) : (
        visibleLines.map(({ line, index }, row) => (
          <g key={index} data-wrap-line={index + 1}>
            <text className="problem-depiction__callout" x="14" y={56 + row * 17}>
              {`${index + 1}. ${line.text.length > 31 ? `${line.text.slice(0, 28)}…` : line.text}`}
            </text>
            <text
              className="problem-depiction__small-label"
              x="346"
              y={56 + row * 17}
              textAnchor="end"
            >
              {line.last ? 'last free · 0' : `${width - line.text.length}² = ${line.cost}`}
            </text>
          </g>
        ))
      )}
    </IllustrationFrame>
  );
}

export function SequenceIllustration({
  model,
  titleId,
}: {
  model: ProblemIllustrationModel;
  titleId: string;
}) {
  if (model.stringVisual) {
    if (model.stringVisual === 'word-wrap') {
      return <WordWrapIllustration model={model} titleId={titleId} />;
    }
    if (model.stringVisual === 'word-break') {
      return <WordBreakIllustration model={model} titleId={titleId} />;
    }
    if (
      model.stringVisual === 'min-remove-parentheses' ||
      model.stringVisual === 'min-add-parentheses'
    ) {
      return <ParenthesesIllustration model={model} titleId={titleId} />;
    }
    if (model.stringVisual === 'min-window') {
      return <MinWindowIllustration model={model} titleId={titleId} />;
    }
    if (model.stringVisual === 'unique-substring') {
      return <UniqueSubstringIllustration model={model} titleId={titleId} />;
    }
    if (model.stringVisual === 'common-prefix') {
      return <CommonPrefixIllustration model={model} titleId={titleId} />;
    }
    return <StringPairIllustration model={model} titleId={titleId} />;
  }
  if (model.kind === 'string' && model.values.length === 0) {
    return (
      <IllustrationFrame model={model} titleId={titleId}>
        <text className="problem-depiction__small-label" x="14" y="30">
          no characters to display
        </text>
      </IllustrationFrame>
    );
  }
  const values = displayValues(model).slice(0, 9);
  const gap = 4;
  const bracketGutter = 14;
  const cellWidth = Math.min(
    32,
    (300 - bracketGutter * 2 - gap * Math.max(0, values.length - 1)) / values.length,
  );
  const totalWidth = values.length * cellWidth + (values.length - 1) * gap;
  const startX = (VIEW_WIDTH - totalWidth) / 2;
  const cellY = 34;
  const cellH = 28;
  const valueY = cellY + 18;
  const indexY = cellY + cellH + 9;
  const calloutY = indexY + 12;
  const pointerY = cellY - 5;
  const windowWidth = Math.max(
    1,
    Math.min(values.length, model.windowSize ?? Math.min(3, values.length)),
  );
  const windowStart = Math.min(
    Math.max(0, Math.floor((values.length - windowWidth) / 2)),
    values.length - 1,
  );
  const windowEnd = Math.min(values.length - 1, windowStart + windowWidth - 1);
  const targetIndex = model.target ? values.findIndex((value) => value === model.target) : -1;
  const midpoint = Math.floor((values.length - 1) / 2);
  const scanIndex = targetIndex >= 0 ? targetIndex : Math.min(2, values.length - 1);

  const isActive = (index: number) => {
    if (model.kind === 'sliding-window') return index >= windowStart && index <= windowEnd;
    if (model.kind === 'binary-search')
      return index >= 1 && index <= Math.max(1, values.length - 2);
    if (model.kind === 'two-pointers') return index === 0 || index === values.length - 1;
    if (model.kind === 'dynamic-programming') return index <= Math.min(3, values.length - 1);
    return index === targetIndex;
  };

  return (
    <IllustrationFrame model={model} titleId={titleId}>
      {model.kind === 'string' && model.values.length > values.length ? (
        <text className="problem-depiction__small-label" x="14" y="16">
          {`first ${values.length} of ${model.values.length} characters shown`}
        </text>
      ) : null}
      {model.kind === 'sliding-window' ? (
        <>
          <path
            className="problem-depiction__accent-line"
            d={`M ${startX + windowStart * (cellWidth + gap)} ${cellY - 9} v -6 h ${
              windowWidth * cellWidth + (windowWidth - 1) * gap
            } v 6`}
          />
          <text
            className="problem-depiction__small-label"
            x={
              startX +
              windowStart * (cellWidth + gap) +
              (windowWidth * cellWidth + (windowWidth - 1) * gap) / 2
            }
            y={cellY - 16}
            textAnchor="middle"
          >
            {`k=${windowWidth} window`}
          </text>
          <path
            className="problem-depiction__motion-line"
            markerEnd={`url(#${titleId}-arrow)`}
            d={`M ${startX + windowStart * (cellWidth + gap)} ${indexY + 10} H ${
              startX + windowEnd * (cellWidth + gap) + cellWidth
            }`}
          />
          <text
            className="problem-depiction__callout"
            x={startX + windowStart * (cellWidth + gap)}
            y={calloutY}
            textAnchor="start"
          >
            remove left
          </text>
          <text
            className="problem-depiction__callout"
            x={startX + windowEnd * (cellWidth + gap) + cellWidth}
            y={calloutY}
            textAnchor="end"
          >
            add right
          </text>
        </>
      ) : null}
      {model.kind === 'binary-search' ? (
        <path
          className="problem-depiction__accent-line"
          d={`M ${startX + cellWidth + gap} ${cellY - 10} h ${
            Math.max(1, values.length - 2) * cellWidth + Math.max(0, values.length - 3) * gap
          }`}
        />
      ) : null}
      <text
        className="problem-depiction__bracket"
        x={startX - bracketGutter + 2}
        y={valueY}
        textAnchor="middle"
      >
        [
      </text>
      <g>
        {values.map((value, index) => {
          const x = startX + index * (cellWidth + gap);
          const active = isActive(index);
          return (
            <g key={`${value}-${index}`}>
              <rect
                className={
                  active
                    ? 'problem-depiction__cell problem-depiction__cell--active'
                    : 'problem-depiction__cell'
                }
                x={x}
                y={cellY}
                width={cellWidth}
                height={cellH}
                rx="6"
              />
              <text
                className="problem-depiction__value"
                x={x + cellWidth / 2}
                y={valueY}
                textAnchor="middle"
              >
                {value}
              </text>
              <text
                className="problem-depiction__index"
                x={x + cellWidth / 2}
                y={indexY}
                textAnchor="middle"
              >
                {index}
              </text>
            </g>
          );
        })}
      </g>
      <text
        className="problem-depiction__bracket"
        x={startX + totalWidth + bracketGutter - 2}
        y={valueY}
        textAnchor="middle"
      >
        ]
      </text>
      {model.kind === 'two-pointers' ? (
        <>
          <path
            className="problem-depiction__pointer"
            d={`M ${startX + cellWidth / 2} ${pointerY} l -6 -8 h 12 z`}
          />
          <text
            className="problem-depiction__small-label"
            x={startX + cellWidth / 2}
            y={calloutY}
            textAnchor="middle"
          >
            left
          </text>
          <path
            className="problem-depiction__pointer"
            d={`M ${startX + (values.length - 1) * (cellWidth + gap) + cellWidth / 2} ${pointerY} l -6 -8 h 12 z`}
          />
          <text
            className="problem-depiction__small-label"
            x={startX + (values.length - 1) * (cellWidth + gap) + cellWidth / 2}
            y={calloutY}
            textAnchor="middle"
          >
            right
          </text>
        </>
      ) : null}
      {model.kind === 'binary-search' ? (
        <>
          <text
            className="problem-depiction__callout"
            x={startX + cellWidth / 2}
            y={calloutY}
            textAnchor="middle"
          >
            low
          </text>
          <path
            className="problem-depiction__pointer"
            d={`M ${startX + midpoint * (cellWidth + gap) + cellWidth / 2} ${pointerY} l -6 -8 h 12 z`}
          />
          <text
            className="problem-depiction__callout"
            x={startX + midpoint * (cellWidth + gap) + cellWidth / 2}
            y={calloutY}
            textAnchor="middle"
          >
            mid
          </text>
          <text
            className="problem-depiction__callout"
            x={startX + (values.length - 1) * (cellWidth + gap) + cellWidth / 2}
            y={calloutY}
            textAnchor="middle"
          >
            high
          </text>
        </>
      ) : null}
      {model.kind === 'array' || model.kind === 'string' ? (
        <>
          <path
            className="problem-depiction__pointer"
            d={`M ${startX + scanIndex * (cellWidth + gap) + cellWidth / 2} ${pointerY} l -6 -8 h 12 z`}
          />
          <text
            className="problem-depiction__callout"
            x={startX + scanIndex * (cellWidth + gap) + cellWidth / 2}
            y={calloutY}
            textAnchor="middle"
          >
            scan here
          </text>
        </>
      ) : null}
      {model.kind === 'dynamic-programming' ? (
        <>
          <text
            className="problem-depiction__callout"
            x={startX + cellWidth / 2}
            y={calloutY}
            textAnchor="middle"
          >
            base
          </text>
          <path
            className="problem-depiction__flow-line"
            markerEnd={`url(#${titleId}-arrow)`}
            d={`M ${startX + cellWidth} ${calloutY - 5} C 130 ${calloutY + 8}, 205 ${calloutY + 8}, ${
              startX + Math.min(3, values.length - 1) * (cellWidth + gap)
            } ${calloutY - 5}`}
          />
          <text
            className="problem-depiction__callout"
            x={startX + Math.min(3, values.length - 1) * (cellWidth + gap) + cellWidth / 2}
            y={calloutY + 11}
            textAnchor="middle"
          >
            reuse → store
          </text>
        </>
      ) : null}
      {model.target ? (
        <g className="problem-depiction__target">
          <circle cx="326" cy="24" r="9" />
          <text x="326" y="27" textAnchor="middle">
            {model.target}
          </text>
        </g>
      ) : null}
    </IllustrationFrame>
  );
}
