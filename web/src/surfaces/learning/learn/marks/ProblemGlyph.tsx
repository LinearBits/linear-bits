import type { CSSProperties } from 'react';
import { sanitizeSvg } from '@linearbits/shared/ui/sanitizeSvg';
import type { Item } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import { glyphFor } from '@/content/problemShape';

/**
 * Sanitized markup per glyph string. Sanitizing parses the SVG every time and a
 * course page draws hundreds of glyphs per render; the set of distinct glyphs
 * is small (bespoke ids plus ten shapes), so the cache stays bounded.
 */
const sanitized = new Map<string, string>();

function safeGlyph(item: Item): string {
  const raw = glyphFor(item);
  let clean = sanitized.get(raw);
  if (clean === undefined) {
    clean = sanitizeSvg(raw);
    sanitized.set(raw, clean);
  }
  return clean;
}

/**
 * The little mnemonic picture for a problem, drawn the exact same way the topic
 * board and home page draw it (0 0 48 48 viewBox, currentColor strokes).
 */
export function ProblemGlyph({
  item,
  className,
  style,
  strokeWidth = 1.7,
}: {
  item: Item;
  className?: string;
  style?: CSSProperties;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={cn('problem-glyph', className)}
      style={style}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-hidden
      dangerouslySetInnerHTML={{ __html: safeGlyph(item) }}
    />
  );
}
