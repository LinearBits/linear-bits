import type { ComponentType } from 'react';
import type { ProblemIllustrationModel } from '../problemIllustrationModel';
import {
  IllustrationFrame,
  VIEW_WIDTH,
  displayValues,
  type IllustrationProps,
} from './illustrationShared';
import { CommonPrefixIllustration, StringPairIllustration } from './StringComparisonIllustrations';
import { MinWindowIllustration, UniqueSubstringIllustration } from './StringWindowIllustrations';
import { ParenthesesIllustration } from './ParenthesesIllustration';
import { WordBreakIllustration, WordWrapIllustration } from './WordIllustrations';

type StringVisual = NonNullable<ProblemIllustrationModel['stringVisual']>;

const stringIllustrations = {
  anagram: StringPairIllustration,
  isomorphic: StringPairIllustration,
  'common-prefix': CommonPrefixIllustration,
  'unique-substring': UniqueSubstringIllustration,
  'min-window': MinWindowIllustration,
  'min-remove-parentheses': ParenthesesIllustration,
  'min-add-parentheses': ParenthesesIllustration,
  'word-break': WordBreakIllustration,
  'word-wrap': WordWrapIllustration,
} satisfies Record<StringVisual, ComponentType<IllustrationProps>>;

export function SequenceIllustration({ model, titleId }: IllustrationProps) {
  if (model.stringVisual) {
    const Illustration = stringIllustrations[model.stringVisual];
    return <Illustration model={model} titleId={titleId} />;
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
