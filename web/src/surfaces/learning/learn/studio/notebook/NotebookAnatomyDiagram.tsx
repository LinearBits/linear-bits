import './notebook-anatomy.css';
import { useState, type CSSProperties } from 'react';
import { InkReveal, SketchArrow, toneColor } from './NotebookScene';
import type { NotebookAnatomyLine } from './notebookLessonContent';

export type NotebookAnatomyDiagramProps = {
  anatomy: {
    title: string;
    lines: NotebookAnatomyLine[];
    caption: string;
  };
};

export function NotebookAnatomyDiagram({ anatomy }: NotebookAnatomyDiagramProps) {
  const hasNotes = anatomy.lines.some((line) => Boolean(line.note));
  const [quizNotes, setQuizNotes] = useState(false);
  const [revealedLines, setRevealedLines] = useState<Set<number>>(() => new Set());

  const toggleLine = (index: number) => {
    setRevealedLines((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <InkReveal className="nb-anatomy">
      <figure className="nb-anatomy__figure">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="nb-banner nb-banner--green nb-anatomy__title">{anatomy.title}</span>
          {hasNotes ? (
            <button
              tabIndex={0}
              type="button"
              aria-pressed={quizNotes}
              data-testid="nb-anatomy-quiz-toggle"
              onClick={() => {
                setQuizNotes((current) => !current);
                setRevealedLines(new Set());
              }}
              className="rounded border border-edge bg-panel/70 px-2 py-0.5 text-[length:var(--fs-tight,11px)] font-medium text-ink2 transition-colors hover:border-accent hover:text-ink"
            >
              {quizNotes ? 'Show notes' : 'Mask notes'}
            </button>
          ) : null}
        </div>
        <div className="nb-anatomy__rows">
          {anatomy.lines.map((line, index) => {
            const isMasked = quizNotes && Boolean(line.note) && !revealedLines.has(index);
            return (
              <div
                key={index}
                className={line.note ? 'nb-anatomy__row' : 'nb-anatomy__row nb-anatomy__row--bare'}
                style={{ '--nb-anatomy-delay': `${index * 90}ms` } as CSSProperties}
                onClick={quizNotes && line.note ? () => toggleLine(index) : undefined}
              >
                <code className="nb-anatomy__code">{line.code}</code>
                {line.note ? (
                  <span className="nb-anatomy__note" style={{ color: toneColor(line.tone) }}>
                    <SketchArrow
                      {...(line.tone ? { tone: line.tone } : {})}
                      length={44}
                      className="nb-anatomy__arrow"
                    />
                    {quizNotes ? (
                      <button
                        tabIndex={0}
                        type="button"
                        aria-pressed={!isMasked}
                        className="nb-anatomy__note-text text-left"
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleLine(index);
                        }}
                      >
                        {isMasked ? 'Reveal note' : line.note}
                      </button>
                    ) : (
                      <span className="nb-anatomy__note-text">{line.note}</span>
                    )}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
        <figcaption className="nb-anatomy__caption">{anatomy.caption}</figcaption>
      </figure>
    </InkReveal>
  );
}
