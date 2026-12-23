import { Fragment, Suspense, lazy, memo, useState, type ReactNode } from 'react';
import {
  ArrowRightIcon,
  CheckIcon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  ExternalLinkIcon,
  RotateCcwIcon,
} from 'lucide-react';
import type { LessonBlock } from '@/content/lessons/types';
import { useLiveCatalog } from '@/content/catalogStore';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { studioChrome } from '@/shell/studioChrome';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { apiUrl } from '@linearbits/shared/api/request';
import {
  isHttpsUrl,
  isLessonImageUrl,
  isLessonMediaUrl,
  isSafeEmbedUrl,
  sanitizeLessonHtml,
} from '@linearbits/shared/lessons/media';
import { tokenizeInlineMarkdown } from '@linearbits/shared/lessons/inlineMarkdown';
import {
  protectLessonMath,
  restoreLessonMath,
  restoreLessonMathSource,
  type LessonMathSpan,
} from './lessonMath';

const TypeAlongSnippet = lazy(() =>
  import('@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet').then(
    (module) => ({
      default: module.TypeAlongSnippet,
    }),
  ),
);
const LessonRunnableSnippet = lazy(() =>
  import('@/surfaces/learning/learn/studio/components/runner/LessonRunnableSnippet').then(
    (module) => ({
      default: module.LessonRunnableSnippet,
    }),
  ),
);
const KatexMath = lazy(() => import('./KatexMath'));
const GoLessonVisual = lazy(() =>
  import('@/surfaces/learning/learn/studio/go-tiny/GoLessonVisual').then((module) => ({
    default: module.GoLessonVisual,
  })),
);

const CALLOUT_TONE: Record<string, string> = {
  note: 'border-accent/30 bg-accent/5 text-ink',
  remember: 'border-good/30 bg-goodbg text-ink',
  warn: 'border-warn/40 bg-warnbg text-ink',
};

/**
 * One lesson block, memoized: block objects keep their identity for as long as
 * the lesson does, so the surface's loading, completion, appearance and catalog
 * re-renders skip re-tokenizing every paragraph, list item and table cell.
 */
export const LessonBlockView = memo(function LessonBlockView({
  block,
  lessonId,
  lessonTitle,
  topicId,
  microVisual,
  microLanguage,
  blockIndex,
  onOpenProblem,
  headingId,
}: {
  block: LessonBlock;
  lessonId: string;
  lessonTitle: string;
  topicId: string;
  microVisual: boolean;
  microLanguage: string | null;
  blockIndex: number;
  onOpenProblem: (id: string) => void;
  headingId?: string;
}) {
  switch (block.kind) {
    case 'heading':
      return block.level === 2 ? (
        <h2 id={headingId} className="lesson-heading lesson-heading--primary">
          {block.text}
        </h2>
      ) : (
        <h3 id={headingId} className="lesson-heading lesson-heading--secondary">
          {block.text}
        </h3>
      );
    case 'prose':
      return <p className="lesson-prose">{renderInline(block.text)}</p>;
    case 'callout':
      return <LessonCallout block={block} />;
    case 'code': {
      const snippetItemId = `lesson-${lessonId}-${block.id?.trim() || blockIndex}`;
      return (
        <figure className="mb-4">
          <Suspense
            fallback={
              <div
                className="min-h-32 animate-pulse rounded-lg border border-edge bg-panel2/40"
                aria-hidden="true"
              />
            }
          >
            {block.run ? (
              <LessonRunnableSnippet
                code={block.code}
                lang={block.lang}
                run={block.run}
                itemId={snippetItemId}
                curriculumItemId={lessonId}
              />
            ) : (
              <TypeAlongSnippet
                code={block.code}
                lang={block.lang}
                itemId={snippetItemId}
                curriculumItemId={lessonId}
              />
            )}
          </Suspense>
          {block.caption && (
            <figcaption className="mt-1 text-xs text-ink3">{block.caption}</figcaption>
          )}
        </figure>
      );
    }
    case 'list':
      return block.ordered ? (
        <ol className="mb-3 ml-5 list-decimal space-y-1 text-ink2 marker:text-ink3">
          {(block.items ?? []).map((it, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(it)}
            </li>
          ))}
        </ol>
      ) : (
        <ul className="mb-3 ml-5 list-disc space-y-1 text-ink2 marker:text-ink3">
          {(block.items ?? []).map((it, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(it)}
            </li>
          ))}
        </ul>
      );
    case 'steps':
      return <LessonSteps block={block} />;
    case 'keyPoints':
      return <LessonKeyPoints block={block} />;
    case 'problemRef':
      return <LessonProblemRef block={block} onOpenProblem={onOpenProblem} />;
    case 'divider':
      return <hr className="my-6 border-0 border-t border-edge" />;
    case 'image':
      return <LessonImage block={block} />;
    case 'media':
      return <LessonMedia block={block} />;
    case 'table':
      return microVisual &&
        block.withHeadings &&
        block.rows[0]?.[0]?.trim().toLowerCase().endsWith(' shape') ? (
        <Suspense
          fallback={
            <div
              className="mb-4 min-h-48 animate-pulse rounded-lg border border-edge bg-panel2/40"
              aria-hidden="true"
            />
          }
        >
          <GoLessonVisual
            lessonId={lessonId}
            topicId={topicId}
            title={lessonTitle}
            rows={block.rows}
            languageLabel={microLanguage ?? 'Code'}
          />
        </Suspense>
      ) : (
        <LessonTable block={block} />
      );
    case 'embed':
      return <LessonEmbed block={block} />;
    case 'html': {
      const html = sanitizeLessonHtml(block.html);
      if (!html) return null;
      return (
        <div
          className="lesson-html mb-4 overflow-x-auto rounded-lg border border-edge bg-panel2/40 px-3 py-2.5 text-sm leading-relaxed text-ink2 [&_a]:text-accent [&_a]:underline [&_code]:rounded [&_code]:bg-panel2 [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:text-accent [&_h2]:mb-2 [&_h2]:mt-3 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-ink [&_h3]:mb-1.5 [&_h3]:mt-2 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-ink [&_li]:my-0.5 [&_ol]:ml-5 [&_ol]:list-decimal [&_p]:mb-2 [&_ul]:ml-5 [&_ul]:list-disc"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }
  }
});

/** Subscribes to catalog swaps itself, since the memoized block above does not re-render for them. */
function LessonProblemRef({
  block,
  onOpenProblem,
}: {
  block: Extract<LessonBlock, { kind: 'problemRef' }>;
  onOpenProblem: (id: string) => void;
}) {
  const target = useLiveCatalog().getItem(block.itemId);
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={() => onOpenProblem(block.itemId)}
      className="mb-4 flex w-full items-center gap-2 rounded-lg border border-edge bg-panel2 px-3 py-2 text-left transition-colors hover:border-accent"
    >
      <ArrowRightIcon className="h-4 w-4 shrink-0 text-accent" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-ink">
          {target?.title ?? block.itemId}
        </span>
        {block.note && <span className="block text-xs text-ink3">{block.note}</span>}
      </span>
    </button>
  );
}

function LessonImage({ block }: { block: Extract<LessonBlock, { kind: 'image' }> }) {
  if (!isLessonImageUrl(block.src)) return null;
  const alt = block.alt || block.caption || '';
  return (
    <figure
      className={cn(
        'mb-5 overflow-hidden',
        block.withBackground && 'rounded-xl bg-panel2 p-3',
        block.stretched && '-mx-1',
      )}
    >
      <img
        src={block.src.startsWith('/api/') ? apiUrl(block.src) : block.src}
        alt={alt}
        loading="lazy"
        decoding="async"
        // Intrinsic dimensions, when the block has them: the browser reserves
        // this aspect ratio during layout before the (lazy) image loads, instead
        // of shifting the lesson text under it. CSS below still controls the
        // actual displayed size (h-auto/object-contain), these only inform the
        // reservation.
        {...(block.width && block.height ? { width: block.width, height: block.height } : {})}
        className={cn(
          'mx-auto h-auto max-h-[28rem] w-full object-contain transition-opacity',
          block.withBorder && 'rounded-lg border border-edge',
          !block.withBorder && 'rounded-lg',
          block.stretched ? 'max-w-none' : 'max-w-full',
        )}
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).style.opacity = '0.35';
        }}
      />
      {block.caption ? (
        <figcaption className="mt-2 text-center text-xs leading-relaxed text-ink3">
          {block.caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

function LessonMedia({ block }: { block: Extract<LessonBlock, { kind: 'media' }> }) {
  if (!isLessonMediaUrl(block.src)) return null;
  const src = block.src.startsWith('/uploads/') ? apiUrl(block.src) : block.src;
  return (
    <figure className="mb-5">
      {block.mediaType === 'video' ? (
        <video
          controls
          preload="metadata"
          src={src}
          className="max-h-[32rem] w-full rounded-xl border border-edge bg-black"
        />
      ) : (
        <audio controls preload="metadata" src={src} className="w-full" />
      )}
      {block.caption ? (
        <figcaption className="mt-2 text-center text-xs text-ink3">{block.caption}</figcaption>
      ) : null}
    </figure>
  );
}

function LessonCallout({ block }: { block: Extract<LessonBlock, { kind: 'callout' }> }) {
  const { copied, copy } = useCopyFeedback();
  const takeawayText = block.title ? `${block.title}: ${block.text}` : block.text;
  return (
    <div
      className={cn('lesson-callout', `lesson-callout--${block.tone}`, CALLOUT_TONE[block.tone])}
    >
      <span className="lesson-callout__mark" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {block.title ? <strong>{block.title}</strong> : null}
        <p>{renderInline(block.text)}</p>
        {(block.tone === 'remember' || block.tone === 'warn') && block.text.trim() ? (
          <div className="mt-1.5 flex justify-end">
            <button
              tabIndex={0}
              type="button"
              onClick={() => void copy(takeawayText)}
              aria-label={copied ? 'Callout copied' : 'Copy callout takeaway'}
              className="inline-flex items-center gap-1 rounded border border-edge/70 bg-panel/60 px-2 py-0.5 text-[length:var(--fs-tight,11px)] font-medium text-ink3 transition-colors hover:border-accent hover:text-ink"
            >
              {copied ? (
                <CheckIcon className="h-3 w-3 text-good" aria-hidden="true" />
              ) : (
                <CopyIcon className="h-3 w-3" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied' : 'Copy takeaway'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function LessonSteps({ block }: { block: Extract<LessonBlock, { kind: 'steps' }> }) {
  const steps = block.steps ?? [];
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const interactive = steps.length >= 2;
  return (
    <div className="mb-4" data-testid="lesson-steps-block">
      {interactive ? (
        <div className="mb-2 flex items-center justify-between gap-2 text-xs text-ink3">
          <span>
            {activeStep !== null
              ? `Tracing step ${activeStep + 1} of ${steps.length}`
              : `${countLabel(steps.length, 'step')} — click a step to trace`}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              tabIndex={0}
              type="button"
              onClick={() =>
                setActiveStep((current) => (current === null ? 0 : (current + 1) % steps.length))
              }
              className="rounded border border-edge bg-panel2 px-2 py-0.5 text-[length:var(--fs-tight,11px)] font-medium text-ink2 transition-colors hover:border-accent hover:text-ink"
            >
              {activeStep === null ? 'Trace steps' : 'Next step'}
            </button>
            {activeStep !== null ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => setActiveStep(null)}
                aria-label="Reset step trace"
                className="inline-flex items-center gap-1 rounded border border-edge bg-panel2 px-1.5 py-0.5 text-[length:var(--fs-tight,11px)] text-ink3 transition-colors hover:border-accent hover:text-ink"
              >
                <RotateCcwIcon className="h-3 w-3" aria-hidden="true" />
                Reset
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      <ol className="space-y-2">
        {steps.map((s, i) => {
          const isCurrent = activeStep === i;
          const isDimmed = activeStep !== null && activeStep !== i;
          return (
            <li
              key={i}
              data-active-step={isCurrent ? 'true' : undefined}
              onClick={interactive ? () => setActiveStep(isCurrent ? null : i) : undefined}
              className={cn(
                'flex gap-3 rounded-lg px-2 py-1.5 transition-colors',
                interactive && 'cursor-pointer hover:bg-panel2/50',
                isCurrent && 'bg-accent/10 ring-1 ring-accent/40',
                isDimmed && 'opacity-55',
              )}
            >
              <span
                className={cn(
                  'mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors',
                  isCurrent ? 'bg-accent text-accent-contrast' : 'bg-accent/10 text-accent',
                )}
              >
                {i + 1}
              </span>
              <span className="leading-relaxed text-ink2">
                {s.title && <span className="font-semibold text-ink">{s.title} — </span>}
                {renderInline(s.caption)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function LessonKeyPoints({ block }: { block: Extract<LessonBlock, { kind: 'keyPoints' }> }) {
  const points = block.points ?? [];
  const [selfCheck, setSelfCheck] = useState(false);
  const [revealed, setRevealed] = useState<Set<number>>(() => new Set());

  const toggleSelfCheck = () => {
    setSelfCheck((current) => !current);
    setRevealed(new Set());
  };

  const togglePoint = (index: number) => {
    setRevealed((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <div className="mb-4 rounded-lg border border-edge bg-panel2 px-3 py-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className={cn(studioChrome.metaLabel)}>Key points</div>
        {points.length > 0 ? (
          <div className="flex items-center gap-2">
            {selfCheck ? (
              <span
                className="text-[length:var(--fs-tight,11px)] font-medium text-ink3"
                data-testid="keypoints-recall-count"
              >
                {revealed.size}/{points.length} recalled
              </span>
            ) : null}
            <button
              tabIndex={0}
              type="button"
              aria-pressed={selfCheck}
              onClick={toggleSelfCheck}
              className="inline-flex items-center gap-1 rounded border border-edge bg-panel/70 px-2 py-0.5 text-[length:var(--fs-tight,11px)] font-medium text-ink2 transition-colors hover:border-accent hover:text-ink"
            >
              {selfCheck ? (
                <>
                  <EyeIcon className="h-3 w-3" aria-hidden="true" />
                  <span>Show all</span>
                </>
              ) : (
                <>
                  <EyeOffIcon className="h-3 w-3" aria-hidden="true" />
                  <span>Self-check</span>
                </>
              )}
            </button>
          </div>
        ) : null}
      </div>
      <ul className="ml-4 list-disc space-y-1 text-sm text-ink2 marker:text-accent">
        {points.map((p, i) => {
          const isMasked = selfCheck && !revealed.has(i);
          return (
            <li key={i}>
              {isMasked ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => togglePoint(i)}
                  className="rounded bg-panel px-2 py-0.5 text-left text-xs font-medium text-accent underline-offset-2 hover:underline"
                >
                  Reveal key point {i + 1}
                </button>
              ) : (
                <span
                  onClick={selfCheck ? () => togglePoint(i) : undefined}
                  className={cn(selfCheck && 'cursor-pointer')}
                >
                  {renderInline(p)}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function tableToMarkdown(rows: string[][], withHeadings?: boolean): string {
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

function LessonTable({ block }: { block: Extract<LessonBlock, { kind: 'table' }> }) {
  const rows = block.rows;
  const { copied, copy } = useCopyFeedback();
  const [filterQuery, setFilterQuery] = useState('');
  if (!rows.length) return null;
  const head = block.withHeadings ? rows[0] : null;
  const body = block.withHeadings ? rows.slice(1) : rows;
  const query = filterQuery.trim().toLowerCase();
  const filteredBody = query
    ? body.filter((row) => row.some((cell) => cell.toLowerCase().includes(query)))
    : body;
  const showFilter = body.length >= 3;

  return (
    <div className="mb-5 overflow-x-auto rounded-xl border border-edge shadow-[inset_0_1px_0_color-mix(in_srgb,var(--border)_40%,transparent)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge/60 bg-panel2/40 px-3 py-1.5">
        {showFilter ? (
          <input
            type="search"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter rows…"
            aria-label="Filter table rows"
            className="h-6 rounded border border-edge bg-panel px-2 text-xs text-ink placeholder:text-ink3 focus:border-accent focus:outline-none"
          />
        ) : (
          <span />
        )}
        <button
          tabIndex={0}
          type="button"
          onClick={() => void copy(tableToMarkdown(rows, block.withHeadings))}
          aria-label={copied ? 'Table copied' : 'Copy table as Markdown'}
          className="inline-flex items-center gap-1 rounded border border-edge bg-panel px-2 py-0.5 text-[length:var(--fs-tight,11px)] font-medium text-ink3 transition-colors hover:border-accent hover:text-ink"
        >
          {copied ? (
            <CheckIcon className="h-3 w-3 text-good" aria-hidden="true" />
          ) : (
            <CopyIcon className="h-3 w-3" aria-hidden="true" />
          )}
          <span>{copied ? 'Copied' : 'Copy table'}</span>
        </button>
      </div>
      <table className="w-full min-w-[20rem] border-collapse text-left text-sm">
        {head ? (
          <thead>
            <tr className="border-b border-edge bg-panel2/80">
              {head.map((cell, i) => (
                <th
                  key={i}
                  className="px-3 py-2.5 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-[0.08em] text-ink3"
                >
                  {renderInline(cell)}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {filteredBody.map((row, ri) => (
            <tr
              key={ri}
              className={cn(
                'border-b border-edge/70 last:border-0',
                ri % 2 === 1 && 'bg-panel2/35',
              )}
            >
              {row.map((cell, ci) => (
                <td key={ci} className="px-3 py-2 align-top leading-relaxed text-ink2">
                  {renderInline(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LessonEmbed({ block }: { block: Extract<LessonBlock, { kind: 'embed' }> }) {
  if (!isSafeEmbedUrl(block.embedUrl, block.provider)) return null;
  const ratio =
    block.width && block.height && block.width > 0 ? (block.height / block.width) * 100 : 56.25;
  return (
    <figure className="mb-5">
      <div
        className="relative w-full overflow-hidden rounded-xl border border-edge bg-panel2 shadow-sm"
        style={{ paddingBottom: `${ratio}%` }}
      >
        <iframe
          src={block.embedUrl}
          title={block.caption || `${block.provider} embed`}
          className="absolute inset-0 h-full w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          sandbox="allow-scripts allow-presentation"
        />
      </div>
      <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink3">
        <span>{block.caption || block.provider}</span>
        {isHttpsUrl(block.source) ? (
          <a
            href={block.source}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 text-accent hover:underline"
          >
            Open source
            <ExternalLinkIcon className="h-3 w-3" aria-hidden />
          </a>
        ) : null}
      </figcaption>
    </figure>
  );
}

/**
 * Safe inline markdown: **bold**, _em_, `code`, ==highlight==, [label](url), and TeX
 * math in `$…$` or `$$…$$`. No raw HTML.
 *
 * The grammar and the link policy live in @linearbits/shared/lessons/inlineMarkdown so
 * this renderer, the admin editor's markdown<->HTML round-trip and the notebook skin
 * cannot disagree about them. They used to: this renderer accepted https only, so a
 * plain-http link an author placed in the editor reached the learner as literal
 * square-bracket text.
 */
function renderInline(text: string): ReactNode[] {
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
