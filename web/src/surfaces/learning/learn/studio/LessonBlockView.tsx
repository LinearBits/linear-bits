import { Suspense, lazy, memo } from 'react';
import { ArrowRightIcon, CheckIcon, CopyIcon, ExternalLinkIcon } from 'lucide-react';
import type { LessonBlock } from '@/content/lessons/types';
import { useLiveCatalog } from '@/content/catalogStore';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { cn } from '@/lib/utils/cn';
import { apiUrl } from '@linearbits/shared/api/request';
import {
  isHttpsUrl,
  isLessonImageUrl,
  isLessonMediaUrl,
  isSafeEmbedUrl,
  sanitizeLessonHtml,
} from '@linearbits/shared/lessons/media';
import { renderLessonInline } from './lessonInlineRender';
import { LessonKeyPoints, LessonSteps, LessonTable } from './LessonInteractiveBlocks';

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
      return <p className="lesson-prose">{renderLessonInline(block.text)}</p>;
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
              {renderLessonInline(it)}
            </li>
          ))}
        </ol>
      ) : (
        <ul className="mb-3 ml-5 list-disc space-y-1 text-ink2 marker:text-ink3">
          {(block.items ?? []).map((it, i) => (
            <li key={i} className="leading-relaxed">
              {renderLessonInline(it)}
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
        <p>{renderLessonInline(block.text)}</p>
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
