import { useMemo } from 'react';
import { diffOutputLines, highlightSegments, searchOutput } from './lessonRunnerModel';

export function OutputCard({
  label,
  value,
  tone,
  query,
}: {
  label: string;
  value: string;
  tone?: 'good' | 'bad' | 'neutral';
  query: string;
}) {
  const search = useMemo(() => searchOutput(value, query), [value, query]);
  const filtering = query.trim() !== '';

  return (
    <div className="lesson-runner__output-card" data-tone={tone ?? 'neutral'}>
      <span>
        {label}
        {filtering ? (
          <em className="lesson-runner__match-count">
            {search.matches} {search.matches === 1 ? 'match' : 'matches'}
          </em>
        ) : null}
      </span>
      {filtering ? (
        search.rows.length ? (
          <ol className="lesson-runner__search-rows">
            {search.rows.map((row) => (
              <li key={`${label}-${row.line}`}>
                <span className="lesson-runner__search-line">{row.line}</span>
                <code>
                  {highlightSegments(row.text, query).map((segment, index) =>
                    segment.match ? (
                      <mark key={index}>{segment.text}</mark>
                    ) : (
                      <span key={index}>{segment.text}</span>
                    ),
                  )}
                </code>
              </li>
            ))}
          </ol>
        ) : (
          <p className="lesson-runner__no-match">No lines match “{query.trim()}”.</p>
        )
      ) : (
        <pre>{value}</pre>
      )}
    </div>
  );
}

export function OutputDiffView({ actual, expected }: { actual: string; expected: string }) {
  const diff = useMemo(() => diffOutputLines(actual, expected), [actual, expected]);
  if (diff.identical) return null;

  return (
    <div className="lesson-runner__diff" aria-label="Difference between your output and expected">
      <div className="lesson-runner__diff-head">
        <span>Difference</span>
        <small>
          {diff.firstMismatch !== null ? `first at line ${diff.firstMismatch} · ` : ''}
          {diff.extraLines} extra · {diff.missingLines} missing
        </small>
      </div>
      <ol className="lesson-runner__diff-rows">
        {diff.rows.map((row, index) => (
          <li key={`${row.mark}-${row.line}-${index}`} data-mark={row.mark}>
            <span aria-hidden className="lesson-runner__diff-sign">
              {row.mark === 'actual' ? '+' : row.mark === 'expected' ? '−' : ' '}
            </span>
            <code>{row.text === '' ? ' ' : row.text}</code>
          </li>
        ))}
      </ol>
      <p className="lesson-runner__diff-key">
        <b>+</b> lines your program printed · <b>−</b> lines the lesson expected
      </p>
    </div>
  );
}
