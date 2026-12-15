import { Fragment, Suspense, lazy, useMemo, useState, type ReactNode } from 'react';
import { tokenizeInlineMarkdown } from '@linearbits/shared/lessons/inlineMarkdown';
import { writeClipboardText } from '@/platform/clipboard';
import { LessonBookView, type LessonBookViewProps } from '../LessonBookView';
import type { IndexedLessonBlock } from '../lessonPagePartition';
import {
  NOTEBOOK_LESSON_CONTENT,
  notebookComicFromLessonBody,
  notebookContentFromLessonBody,
  type NotebookLessonContent,
} from './notebookLessonContent';
import { NotebookMasthead } from './NotebookMasthead';
import { lessonBookExtrasFromBody } from './lessonBookExtras';
import { NotebookAnatomyDiagram } from './NotebookAnatomyDiagram';
import { NotebookNestedCircles } from './NotebookNestedCircles';
import { NotebookVerbFlow } from './NotebookVerbFlow';
import { NotebookComic } from './NotebookComic';
import { NotebookCritter } from './NotebookScene';
import {
  protectLessonMath,
  restoreLessonMath,
  restoreLessonMathSource,
  type LessonMathSpan,
} from '../lessonMath';
import './notebook-skin.css';

const KatexMath = lazy(() => import('../KatexMath'));

/**
 * Hand-note inline markup, cut from the ONE lesson grammar in
 * @linearbits/shared/lessons/inlineMarkdown, so precedence and the link policy match
 * LessonSurface and the admin editor's markdown<->HTML round-trip instead of being a
 * fourth private regex.
 *
 * `_em_` deliberately renders as the author's literal source here. The notebook
 * corpus is prose ABOUT code and is full of snake_case identifiers (previous_one,
 * next_node, __init__, make_counter); treating `_` as an emphasis marker would
 * italicise them. Rendering the raw token keeps today's output byte-identical while
 * still using the shared tokenizer for everything else.
 */
function nbInline(text: string): ReactNode[] {
  if (!text.includes('$')) return nbTokens(text, NO_MATH);
  const { text: protectedText, spans } = protectLessonMath(text);
  return nbTokens(protectedText, spans);
}

const NO_MATH: readonly LessonMathSpan[] = [];

/** Plain text with any lifted `$…$` math put back as KaTeX (lazy, like lesson prose). */
function nbMath(text: string, spans: readonly LessonMathSpan[]): ReactNode {
  if (!spans.length) return text;
  return restoreLessonMath(text, spans).map((part, i) =>
    typeof part === 'string' ? (
      <Fragment key={i}>{part}</Fragment>
    ) : (
      <Suspense key={i} fallback={<span className="nb-code">{part.tex}</span>}>
        <KatexMath tex={part.tex} display={part.display} />
      </Suspense>
    ),
  );
}

function nbTokens(text: string, spans: readonly LessonMathSpan[]): ReactNode[] {
  return tokenizeInlineMarkdown(text).map((token, i) => {
    switch (token.kind) {
      case 'code':
        return (
          <code key={i} className="nb-code">
            {restoreLessonMathSource(token.text, spans)}
          </code>
        );
      case 'bold':
        return <strong key={i}>{nbTokens(token.text, spans)}</strong>;
      case 'mark':
        return <mark key={i}>{nbTokens(token.text, spans)}</mark>;
      case 'link':
        return (
          <a key={i} href={token.href} target="_blank" rel="noreferrer noopener">
            {nbMath(token.text, spans)}
          </a>
        );
      default:
        return <Fragment key={i}>{nbMath(token.raw, spans)}</Fragment>;
    }
  });
}

function NbDefinitionBox({
  text,
  keyword,
  examples,
}: {
  text: string;
  keyword: string;
  examples: string[];
}) {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const copyExample = (example: string, index: number) => {
    setCopiedIndex(index);
    void writeClipboardText(example).catch(() => undefined);
  };
  return (
    <div className="nb-defbox">
      <p className="nb-defbox__body">
        <span className="nb-defbox__keyword">{keyword}:</span> {nbInline(text)}
      </p>
      <div className="nb-defbox__examples">
        <span className="nb-banner nb-banner--pink">Examples</span>
        <span className="nb-defbox__example-items">
          {examples.map((example, i) => (
            <code
              key={i}
              className="nb-code cursor-pointer"
              title="Click to copy example"
              data-copied={copiedIndex === i ? 'true' : undefined}
              onClick={() => copyExample(example, i)}
            >
              {example}
            </code>
          ))}
        </span>
      </div>
    </div>
  );
}

function NbCheatSheet({ rows }: { rows: string[][] }) {
  const body = rows.slice(1);
  const [copiedRow, setCopiedRow] = useState<number | null>(null);
  return (
    <div className="nb-cheatsheet">
      <span className="nb-banner nb-banner--blue">Quick syntax</span>
      <ul className="nb-cheatsheet__list">
        {body.map((row, i) => {
          const snippet = (row[0] ?? '').replaceAll('`', '');
          return (
            <li key={i}>
              <span className="nb-cheatsheet__num" aria-hidden="true">
                {i + 1}
              </span>
              <code
                className="nb-code cursor-pointer"
                title="Click to copy syntax"
                data-copied={copiedRow === i ? 'true' : undefined}
                onClick={() => {
                  setCopiedRow(i);
                  void writeClipboardText(snippet).catch(() => undefined);
                }}
              >
                {snippet}
              </code>
              <span className="nb-cheatsheet__meaning">{nbInline(row[1] ?? '')}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Notebook overrides for individual blocks; null falls through to the standard renderer. */
function renderNotebookBlock(
  entry: IndexedLessonBlock,
  content: NotebookLessonContent | undefined,
  definitionIndex: number | undefined,
  comicIndex: number | undefined,
  renderStandard: (entry: IndexedLessonBlock) => ReactNode,
): ReactNode | null {
  const { block, index } = entry;
  if (index === definitionIndex && block.kind === 'prose' && content?.definition) {
    // The box holds the definition paragraph; any further paragraphs or lists
    // in the same block read on below it in the standard renderer.
    const split = block.text.indexOf('\n\n');
    const definition = split === -1 ? block.text : block.text.slice(0, split);
    const rest = split === -1 ? '' : block.text.slice(split + 2).trim();
    return (
      <Fragment key={index}>
        <div className="lesson-block lesson-block--prose lesson-block--nb-defbox">
          <NbDefinitionBox
            text={definition}
            keyword={content.definition.keyword}
            examples={content.definition.examples}
          />
          <NotebookCritter mood="smug" className="nb-defbox-mascot" flip />
        </div>
        {rest ? renderStandard({ index, block: { ...block, text: rest } }) : null}
      </Fragment>
    );
  }
  if (
    block.kind === 'table' &&
    content?.anatomy &&
    block.rows[0]?.[0]?.trim().toLowerCase().endsWith(' shape')
  ) {
    return (
      <div key={index} className="lesson-block lesson-block--table lesson-block--nb-figures">
        <NotebookAnatomyDiagram anatomy={content.anatomy} />
        {content.nestedCircles ? <NotebookNestedCircles circles={content.nestedCircles} /> : null}
        <NbCheatSheet rows={block.rows} />
      </div>
    );
  }
  if (index === comicIndex && block.kind === 'callout' && content?.comic) {
    return (
      <div key={index} className="lesson-block lesson-block--callout lesson-block--nb-comic">
        <NotebookComic comic={content.comic} />
        <div className="lesson-callout lesson-callout--warn nb-comic-moral">
          <div>
            {block.title ? <strong>{block.title}</strong> : null}
            <p>{nbInline(block.text)}</p>
          </div>
        </div>
      </div>
    );
  }
  return null;
}

/**
 * Post-decoration of standard output: a taped graph-paper scrap around code,
 * and the verb-flow figure once, after the lesson's first code block.
 */
function decorateNotebookBlock(
  entry: IndexedLessonBlock,
  rendered: ReactNode,
  content: NotebookLessonContent | undefined,
  verbFlowIndex: number | undefined,
): ReactNode {
  if (entry.block.kind === 'code') {
    return (
      <Fragment key={entry.index}>
        <div className="nb-scrap">
          <span className="nb-scrap__tape nb-scrap__tape--left" aria-hidden="true" />
          <span className="nb-scrap__tape nb-scrap__tape--right" aria-hidden="true" />
          {rendered}
        </div>
        {content?.verbFlow && entry.index === verbFlowIndex ? (
          <NotebookVerbFlow flow={content.verbFlow} />
        ) : null}
      </Fragment>
    );
  }
  return rendered;
}

/** Big Fat Notebook skin: wraps the standard book view with hand-drawn dressing. */
export default function NotebookLessonView({
  lessonBody,
  ...props
}: LessonBookViewProps & { lessonBody?: unknown }) {
  const { bookId } = props;
  // Validated once per body, not on every surface re-render (run output, prefs).
  const content = useMemo(() => {
    const authored = NOTEBOOK_LESSON_CONTENT[bookId];
    const serverContent = notebookContentFromLessonBody(lessonBody);
    const serverComic = notebookComicFromLessonBody(lessonBody);
    return serverContent || serverComic
      ? { ...authored, ...serverContent, ...(serverComic ? { comic: serverComic } : {}) }
      : authored;
  }, [bookId, lessonBody]);

  // Page-number corner tabs anchor after the last block of each leaf.
  const { left, right } = props;
  const cornerAnchors = useMemo(
    () => ({
      leftLast: left[left.length - 1]?.index,
      rightLast: right[right.length - 1]?.index,
    }),
    [left, right],
  );
  // The definition box wraps the lesson's first paragraph, after any opening heading.
  const definitionIndex = useMemo(
    () =>
      [...left, ...right]
        .filter((entry) => entry.block.kind === 'prose')
        .reduce<number | undefined>(
          (first, entry) => (first === undefined || entry.index < first ? entry.index : first),
          undefined,
        ),
    [left, right],
  );
  // The comic is drawn over the lesson's first warn callout only.
  const comicIndex = useMemo(
    () =>
      [...left, ...right]
        .filter((entry) => entry.block.kind === 'callout' && entry.block.tone === 'warn')
        .reduce<number | undefined>(
          (first, entry) => (first === undefined || entry.index < first ? entry.index : first),
          undefined,
        ),
    [left, right],
  );
  const extras = useMemo(
    () =>
      lessonBookExtrasFromBody(
        lessonBody,
        [...left, ...right].sort((a, b) => a.index - b.index).map(({ block }) => block),
      ),
    [lessonBody, left, right],
  );
  const firstCodeIndex = useMemo(() => {
    let first: number | undefined;
    for (const entry of [...left, ...right]) {
      if (entry.block.kind === 'code' && (first === undefined || entry.index < first)) {
        first = entry.index;
      }
    }
    return first;
  }, [left, right]);

  const pageCorner = (entry: IndexedLessonBlock): ReactNode | null => {
    if (entry.index === cornerAnchors.leftLast) {
      return (
        <span className="nb-page-corner nb-page-corner--left" aria-hidden="true">
          1
        </span>
      );
    }
    if (entry.index === cornerAnchors.rightLast) {
      return (
        <span className="nb-page-corner nb-page-corner--right" aria-hidden="true">
          2
        </span>
      );
    }
    return null;
  };

  const renderBlock = (entry: IndexedLessonBlock) => {
    const rendered =
      renderNotebookBlock(entry, content, definitionIndex, comicIndex, props.renderBlock) ??
      decorateNotebookBlock(entry, props.renderBlock(entry), content, firstCodeIndex);
    const corner = pageCorner(entry);
    return corner ? (
      <Fragment key={`nb-corner-${entry.index}`}>
        {rendered}
        {corner}
      </Fragment>
    ) : (
      rendered
    );
  };

  return (
    <LessonBookView
      {...props}
      renderBlock={renderBlock}
      masthead={
        <NotebookMasthead
          titleId={props.titleId}
          title={props.title}
          {...(props.summary ? { summary: props.summary } : {})}
          {...(props.topicTitle ? { topicTitle: props.topicTitle } : {})}
          {...(props.microLanguage ? { microLanguage: props.microLanguage } : {})}
          {...(props.bookId.startsWith('pattern-')
            ? { eyebrowLabel: 'Algorithm Patterns' }
            : props.isMicroCodingLesson
              ? {}
              : { eyebrowLabel: props.courseTitle ?? 'Lesson' })}
          {...(props.minutes ? { minutes: props.minutes } : {})}
          {...(props.position ? { position: props.position } : {})}
          lessonId={props.bookId}
          {...(content?.quiz ? { quiz: content.quiz.questions } : {})}
          extras={extras}
          {...(props.tags ? { tags: props.tags } : {})}
          done={props.done}
          {...(props.typeAlongPending ? { typeAlongPending: true } : {})}
          onToggleComplete={props.onToggleComplete}
        />
      }
    />
  );
}
