import type { ReactNode } from 'react';

export { funcLineTone, pieceHasEntrySignature } from './snippetMeta';
export { highlightSnippetShiki } from './shikiSnippet';

import { highlightSnippetPlain } from './shikiSnippet';

/**
 * Syntax-colored markup for small reassemble snippets.
 * Prefer HighlightedCode (async Shiki); this sync export uses plain text until Shiki resolves.
 */
export function highlightSnippet(
  code: string,
  lang = 'go',
  opts?: { gutter?: boolean },
): ReactNode {
  return highlightSnippetPlain(code, lang.trim() || 'go', opts);
}
