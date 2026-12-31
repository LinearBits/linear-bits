import { countLabel } from '@/lib/utils/plural';
import {
  ArrayScenePill,
  ArraySceneRow,
  IllustrationFrame,
  type IllustrationProps,
} from './illustrationShared';

export function WordBreakIllustration({ model, titleId }: IllustrationProps) {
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

export function WordWrapIllustration({ model, titleId }: IllustrationProps) {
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
