import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  highlightSnippetPlain,
  highlightSnippetShiki,
  peekSnippetShiki,
} from '@/lib/editor/shikiSnippet';
import { cn } from '@/lib/utils/cn';

export interface HighlightedCodeProps {
  code: string;
  lang?: string;
  wrap?: boolean;
  /** VS Code-style per-line gutter numbers inside the cell. */
  gutter?: boolean;
  className?: string;
}

/** Read-only syntax-colored snippet sized to its content (lazy Shiki). */
export function HighlightedCode({
  code,
  lang = 'go',
  wrap = false,
  gutter = false,
  className,
}: HighlightedCodeProps) {
  const [content, setContent] = useState<ReactNode>(
    () => peekSnippetShiki(code, lang, { gutter }) ?? highlightSnippetPlain(code, lang, { gutter }),
  );
  // Inputs `content` currently renders, so the mount pass skips a redundant plain reset.
  const shownFor = useRef({ code, lang, gutter });

  useEffect(() => {
    const shown = shownFor.current;
    const fresh = shown.code !== code || shown.lang !== lang || shown.gutter !== gutter;
    shownFor.current = { code, lang, gutter };
    // A remount (or a switch back) to an already-highlighted snippet paints it
    // at once instead of flashing plain text while the async call resolves.
    const cached = peekSnippetShiki(code, lang, { gutter });
    if (cached !== undefined) {
      setContent(cached);
      return;
    }
    let cancelled = false;
    if (fresh) setContent(highlightSnippetPlain(code, lang, { gutter }));
    void highlightSnippetShiki(code, lang, { gutter })
      .then((node) => {
        if (!cancelled) setContent(node);
      })
      .catch(() => {
        if (!cancelled) setContent(highlightSnippetPlain(code, lang, { gutter }));
      });
    return () => {
      cancelled = true;
    };
  }, [code, lang, gutter]);

  return (
    <div
      role="code"
      data-lang={lang}
      className={cn(
        'piece-code',
        'highlighted-code',
        wrap && 'piece-code-wrap',
        gutter && 'piece-code-guttered',
        className,
      )}
    >
      {content}
    </div>
  );
}
