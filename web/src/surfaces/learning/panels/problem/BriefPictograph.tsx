import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import { splitBriefMathExpressions } from '@/lib/problem/briefMathExpressions';
import {
  pictographForWord,
  splitBriefPictographs,
  twemojiUrl,
  type BriefPictograph,
  type BriefPictographSize,
} from '@/lib/problem/briefPictographs';

const PICTOGRAPH_PRECONNECT_ID = 'linear-pictograph-preconnect';

/**
 * Pictographs come from a third-party CDN. Warm that connection when the problem
 * surface's module loads, so the first brief icon does not pay DNS + TLS itself.
 */
function preconnectPictographOrigin(): void {
  if (typeof document === 'undefined' || document.getElementById(PICTOGRAPH_PRECONNECT_ID)) return;
  try {
    const link = document.createElement('link');
    link.id = PICTOGRAPH_PRECONNECT_ID;
    link.rel = 'preconnect';
    link.href = new URL(twemojiUrl('1f600')).origin;
    document.head.appendChild(link);
  } catch {
    // A malformed URL only costs the hint.
  }
}

preconnectPictographOrigin();

function BriefPictographIcon({
  pictograph,
  title,
  size = 'md',
}: {
  pictograph: BriefPictograph;
  title?: string;
  size?: BriefPictographSize;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const label = title ?? pictograph.label;
  return (
    <span
      className={cn(
        'brief-pictograph',
        `brief-pictograph--${size}`,
        `brief-pictograph--${pictograph.id}`,
      )}
      aria-label={label}
      role="img"
    >
      {imageFailed ? (
        <span className="brief-pictograph__fallback" aria-hidden>
          {pictograph.emoji}
        </span>
      ) : (
        <img
          className="brief-pictograph__img"
          src={twemojiUrl(pictograph.twemoji)}
          alt=""
          draggable={false}
          loading="lazy"
          decoding="async"
          onError={() => setImageFailed(true)}
        />
      )}
    </span>
  );
}

/** Render prose with mnemonic nouns swapped for big animated icons. */
export function BriefPictographText({
  text,
  size = 'md',
  highlightMath = false,
}: {
  text: string;
  size?: BriefPictographSize;
  highlightMath?: boolean;
}): ReactNode {
  if (highlightMath) {
    return splitBriefMathExpressions(text).map((segment, index) =>
      segment.expression ? (
        <span className="problem-brief-inline-math" key={index}>
          {segment.text}
        </span>
      ) : (
        <BriefPictographText text={segment.text} size={size} key={index} />
      ),
    );
  }
  const segments = splitBriefPictographs(text);
  if (segments.every((segment) => segment.kind === 'text')) {
    return text;
  }
  return segments.map((segment, index) => {
    if (segment.kind === 'text') {
      return <span key={`t-${index}`}>{segment.text}</span>;
    }
    return (
      <BriefPictographIcon
        key={`p-${index}-${segment.pictograph.id}`}
        pictograph={segment.pictograph}
        title={segment.text}
        size={size}
      />
    );
  });
}

/** Replace a single guided-mode token when it is a pictograph noun. */
export function briefTokenContent(text: string, size: BriefPictographSize = 'md'): ReactNode {
  const pictograph = pictographForWord(text);
  if (!pictograph) return text;
  return <BriefPictographIcon pictograph={pictograph} title={text} size={size} />;
}
