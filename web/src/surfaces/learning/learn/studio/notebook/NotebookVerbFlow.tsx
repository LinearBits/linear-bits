import { useState, type CSSProperties } from 'react';
import './notebook-verbflow.css';
import type { NotebookTone } from './notebookLessonContent';
import { InkReveal, SketchArrow, toneColor } from './NotebookScene';

export type NotebookVerbFlowProps = {
  flow: {
    title: string;
    format: string;
    verbs: { verb: string; value: string; render: string; tone: NotebookTone }[];
    output: string;
    caption: string;
  };
};

type FlowSegment = { text: string; tone?: NotebookTone };

/** Split `source` into plain-text and tone-tagged segments by matching each
    piece in order (cursor advances so repeated verbs map to their own occurrence). */
function splitByPieces(
  source: string,
  pieces: { piece: string; tone: NotebookTone }[],
): FlowSegment[] {
  const segments: FlowSegment[] = [];
  let cursor = 0;
  for (const { piece, tone } of pieces) {
    if (!piece) continue;
    const at = source.indexOf(piece, cursor);
    if (at === -1) continue;
    if (at > cursor) segments.push({ text: source.slice(cursor, at) });
    segments.push({ text: piece, tone });
    cursor = at + piece.length;
  }
  if (cursor < source.length) segments.push({ text: source.slice(cursor) });
  return segments;
}

function toneStyle(tone: NotebookTone): CSSProperties {
  return { '--vf-tone': toneColor(tone) } as CSSProperties;
}

export function NotebookVerbFlow({ flow }: NotebookVerbFlowProps) {
  const [activeVerbIndex, setActiveVerbIndex] = useState<number | null>(null);
  const formatSegments = splitByPieces(
    flow.format,
    flow.verbs.map((verb) => ({ piece: verb.verb, tone: verb.tone })),
  );
  const outputSegments = splitByPieces(
    flow.output,
    flow.verbs.map((verb) => ({ piece: verb.render, tone: verb.tone })),
  );
  const activeVerb = activeVerbIndex !== null ? flow.verbs[activeVerbIndex] : undefined;

  return (
    <section className="nb-verbflow">
      <span className="nb-banner nb-banner--blue nb-verbflow__banner">{flow.title}</span>

      <InkReveal className="nb-verbflow__stage nb-verbflow__stage--format">
        <code className="nb-verbflow__format">
          {formatSegments.map((segment, index) =>
            segment.tone ? (
              <span key={index} className="nb-verbflow__fverb" style={toneStyle(segment.tone)}>
                {segment.text}
              </span>
            ) : (
              <span key={index}>{segment.text}</span>
            ),
          )}
        </code>
      </InkReveal>

      <InkReveal className="nb-verbflow__stage nb-verbflow__stage--verbs">
        <ul className="nb-verbflow__cards">
          {flow.verbs.map((verb, index) => (
            <li
              key={index}
              className="nb-verbflow__card cursor-pointer"
              data-active-verb={activeVerbIndex === index ? 'true' : undefined}
              onClick={() => setActiveVerbIndex((current) => (current === index ? null : index))}
              style={toneStyle(verb.tone)}
            >
              <button
                tabIndex={0}
                type="button"
                aria-pressed={activeVerbIndex === index}
                className="nb-verbflow__verb"
                onClick={(event) => {
                  event.stopPropagation();
                  setActiveVerbIndex((current) => (current === index ? null : index));
                }}
              >
                {verb.verb}
              </button>
              <SketchArrow tone={verb.tone} length={44} className="nb-verbflow__card-arrow" />
              <code className="nb-verbflow__value">{verb.value}</code>
              <span className="nb-verbflow__render">{verb.render}</span>
            </li>
          ))}
        </ul>
        {activeVerb ? (
          <p className="mt-2 text-xs text-ink2" data-testid="nb-verbflow-inspector">
            Verb <code>{activeVerb.verb}</code> formats <code>{activeVerb.value}</code> as{' '}
            <code>{activeVerb.render}</code>
          </p>
        ) : null}
      </InkReveal>

      <InkReveal className="nb-verbflow__stage nb-verbflow__stage--output">
        <div className="nb-verbflow__output-row">
          <span className="nb-verbflow__output-label">output</span>
          <code className="nb-verbflow__output">
            {outputSegments.map((segment, index) =>
              segment.tone ? (
                <span key={index} className="nb-verbflow__opiece" style={toneStyle(segment.tone)}>
                  {segment.text}
                </span>
              ) : (
                <span key={index}>{segment.text}</span>
              ),
            )}
          </code>
        </div>
        <p className="nb-verbflow__caption">
          <SketchArrow tone="orange" length={44} className="nb-verbflow__caption-arrow" />
          <span>{flow.caption}</span>
        </p>
      </InkReveal>
    </section>
  );
}
