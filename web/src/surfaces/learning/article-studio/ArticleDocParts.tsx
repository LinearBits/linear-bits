import { useRef, type ReactNode } from 'react';
import { CodeBlock } from '@linearbits/design/ui/CodeBlock';
import { copyText } from '@/platform/clipboard';
import {
  CheckIcon,
  FlaskConicalIcon,
  KeyRoundIcon,
  LightbulbIcon,
  Link2Icon,
  ListChecksIcon,
  NotebookPenIcon,
  ShieldAlertIcon,
  XIcon,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  type ArticleCalloutTone,
  calloutFromDocBlock,
  htmlToPlainText,
  htmlToSpans,
} from './articleDocFormat';
import { safeArticleAssetSrc } from './shared';
import { useFlash } from './viewerHooks';
import type { ArticleDocBlock, InlineSpan } from './types';

/** Inline marks, rendered as elements: block HTML never reaches the page as markup. */
export function Inline({ spans }: { spans: readonly InlineSpan[] }): ReactNode {
  return spans.map((span, index) => {
    if (span.kind === 'strong') return <strong key={index}>{span.text}</strong>;
    if (span.kind === 'em') return <em key={index}>{span.text}</em>;
    if (span.kind === 'code') return <code key={index}>{span.text}</code>;
    if (span.kind === 'link') {
      // Same scheme rule as the prerendered page (rejecting protocol-relative `//`): anything else is plain text.
      if (!/^(https?:\/\/|\/(?!\/|\\)|#)/.test(span.href))
        return <span key={index}>{span.text}</span>;
      const external = /^https?:\/\//.test(span.href);
      return (
        <a
          key={index}
          href={span.href}
          {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        >
          {span.text}
        </a>
      );
    }
    return <span key={index}>{span.text}</span>;
  });
}

export function Html({ html }: { html: string }) {
  return <Inline spans={htmlToSpans(html)} />;
}

const CALLOUT_ICONS: Readonly<Record<ArticleCalloutTone, LucideIcon>> = {
  key: KeyRoundIcon,
  summary: ListChecksIcon,
  try: LightbulbIcon,
  myth: ShieldAlertIcon,
  evidence: FlaskConicalIcon,
  note: NotebookPenIcon,
};

const CALLOUT_LABELS: Readonly<Record<ArticleCalloutTone, string>> = {
  key: 'Key idea',
  summary: 'Summary',
  try: 'Try it',
  myth: 'Myth check',
  evidence: 'Evidence',
  note: 'Note',
};

export function HeadingAnchor({ id, label }: { id: string; label: string }) {
  const [copied, flashCopied] = useFlash(1600);
  return (
    <button
      tabIndex={0}
      type="button"
      className="article-doc__anchor"
      aria-label={copied ? `Link to “${label}” copied` : `Copy link to “${label}”`}
      onClick={() => {
        const url = new URL(window.location.href);
        url.hash = id;
        void copyText(url.toString()).then((ok) => {
          if (ok) flashCopied();
        });
      }}
    >
      {copied ? (
        <CheckIcon size={15} aria-hidden="true" />
      ) : (
        <Link2Icon size={15} aria-hidden="true" />
      )}
    </button>
  );
}

export function CodeFigure({ block }: { block: ArticleDocBlock }) {
  const text = htmlToPlainText(block.content);
  const language = typeof block.props?.language === 'string' ? block.props.language : '';
  return (
    <CodeBlock
      code={text}
      language={language && language !== 'plain' ? language : 'code'}
      className="my-[1.8em]"
    />
  );
}

export function Figure({ block }: { block: ArticleDocBlock }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const src = safeArticleAssetSrc(typeof block.props?.url === 'string' ? block.props.url : '');
  if (!src) return null;
  const caption = htmlToPlainText(block.content);
  const alt =
    (typeof block.props?.alt === 'string' && block.props.alt.trim()) ||
    caption ||
    'Article illustration';
  const width =
    typeof block.props?.intrinsicWidth === 'number' ? block.props.intrinsicWidth : undefined;
  const height =
    typeof block.props?.intrinsicHeight === 'number' ? block.props.intrinsicHeight : undefined;
  return (
    <figure className="article-doc__figure">
      <button
        tabIndex={0}
        type="button"
        className="article-doc__figure-zoom"
        onClick={() => dialogRef.current?.showModal()}
        aria-label={`Enlarge figure: ${alt}`}
      >
        <img src={src} alt={alt} loading="lazy" decoding="async" width={width} height={height} />
      </button>
      {caption ? <figcaption>{caption}</figcaption> : null}
      <dialog
        ref={dialogRef}
        className="article-doc__lightbox"
        aria-label={alt}
        onClick={(event) => {
          if (event.target === dialogRef.current) dialogRef.current.close();
        }}
      >
        <button
          tabIndex={0}
          type="button"
          className="article-doc__lightbox-close"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close"
        >
          <XIcon size={18} aria-hidden="true" />
        </button>
        <img src={src} alt={alt} loading="lazy" decoding="async" />
        {caption ? <p>{caption}</p> : null}
      </dialog>
    </figure>
  );
}

export function Callout({ block, id }: { block: ArticleDocBlock; id: string }) {
  const callout = calloutFromDocBlock(block);
  const Icon = CALLOUT_ICONS[callout.tone];
  return (
    <aside className={`article-doc__callout article-doc__callout--${callout.tone}`} id={id}>
      <div className="article-doc__callout-head">
        <span className="article-doc__callout-icon" aria-hidden="true">
          <Icon size={16} />
        </span>
        <span className="article-doc__callout-label">{CALLOUT_LABELS[callout.tone]}</span>
      </div>
      <h3>{callout.title}</h3>
      {callout.paragraphs.map((paragraph, index) => (
        <p key={index}>
          <Inline spans={paragraph} />
        </p>
      ))}
      {callout.items.length ? (
        <ul>
          {callout.items.map((item, index) => (
            <li key={index}>
              <Inline spans={item} />
            </li>
          ))}
        </ul>
      ) : null}
    </aside>
  );
}
