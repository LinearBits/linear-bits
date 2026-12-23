import { Fragment, Suspense, lazy, type ReactNode } from 'react';
import { tokenizeInlineMarkdown } from '@linearbits/shared/lessons/inlineMarkdown';
import {
  protectLessonMath,
  restoreLessonMath,
  restoreLessonMathSource,
  type LessonMathSpan,
} from './lessonMath';

const KatexMath = lazy(() => import('./KatexMath'));

/**
 * Safe inline markdown: **bold**, _em_, `code`, ==highlight==, [label](url), and TeX
 * math in `$…$` or `$$…$$`. No raw HTML.
 */
export function renderLessonInline(text: string): ReactNode[] {
  if (!text.includes('$')) return renderMarkdown(text, NO_MATH);
  const { text: protectedText, spans } = protectLessonMath(text);
  return renderMarkdown(protectedText, spans);
}

const NO_MATH: readonly LessonMathSpan[] = [];

function renderMath(text: string, spans: readonly LessonMathSpan[]): ReactNode {
  if (!spans.length) return text;
  return restoreLessonMath(text, spans).map((part, i) =>
    typeof part === 'string' ? (
      <Fragment key={i}>{part}</Fragment>
    ) : (
      <Suspense key={i} fallback={<span className="font-mono text-[0.9em]">{part.tex}</span>}>
        <KatexMath tex={part.tex} display={part.display} />
      </Suspense>
    ),
  );
}

function renderMarkdown(text: string, spans: readonly LessonMathSpan[]): ReactNode[] {
  return tokenizeInlineMarkdown(text).map((token, i) => {
    switch (token.kind) {
      case 'bold':
        return (
          <strong key={i} className="font-semibold text-ink">
            {renderMarkdown(token.text, spans)}
          </strong>
        );
      case 'em':
        return <em key={i}>{renderMarkdown(token.text, spans)}</em>;
      case 'code':
        return (
          <code
            key={i}
            className="rounded bg-panel2 px-1 py-0.5 font-mono text-[0.85em] text-accent"
          >
            {restoreLessonMathSource(token.text, spans)}
          </code>
        );
      case 'mark':
        return (
          <mark
            key={i}
            className="rounded-sm bg-warn/25 px-0.5 text-ink [box-decoration-break:clone]"
          >
            {renderMarkdown(token.text, spans)}
          </mark>
        );
      case 'link':
        return (
          <a
            key={i}
            href={token.href}
            target="_blank"
            rel="noreferrer noopener"
            className="text-accent underline underline-offset-2"
          >
            {renderMath(token.text, spans)}
          </a>
        );
      default:
        return <Fragment key={i}>{renderMath(token.text, spans)}</Fragment>;
    }
  });
}

export function tableToMarkdown(rows: string[][], withHeadings?: boolean): string {
  if (!rows.length) return '';
  const escapeCell = (cell: string) => cell.replaceAll('|', '\\|').trim();
  const formatRow = (row: string[]) => `| ${row.map(escapeCell).join(' | ')} |`;
  if (withHeadings && rows.length > 1) {
    const head = rows[0]!;
    const divider = `| ${head.map(() => '---').join(' | ')} |`;
    return [formatRow(head), divider, ...rows.slice(1).map(formatRow)].join('\n');
  }
  return rows.map(formatRow).join('\n');
}
