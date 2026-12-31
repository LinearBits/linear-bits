import {
  ArrayScenePill,
  ArraySceneRow,
  IllustrationFrame,
  type IllustrationProps,
} from './illustrationShared';

export function ParenthesesIllustration({ model, titleId }: IllustrationProps) {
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
