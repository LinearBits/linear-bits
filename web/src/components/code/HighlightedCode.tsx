import { useQuery } from '@tanstack/react-query';
import {
  highlightSnippetPlain,
  highlightSnippetShiki,
  peekSnippetShiki,
} from '@/lib/editor/shikiSnippet';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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
  const runtime = useAppRuntime();
  // A remount (or a switch back) to an already-highlighted snippet paints it
  // at once instead of flashing plain text while the async call resolves.
  const cached = peekSnippetShiki(code, lang, { gutter });
  const { data } = useQuery(
    {
      queryKey: ['shiki-snippet', lang, gutter, code],
      queryFn: () =>
        highlightSnippetShiki(code, lang, { gutter }).catch(() =>
          highlightSnippetPlain(code, lang, { gutter }),
        ),
      initialData: cached,
      enabled: cached === undefined,
      staleTime: Infinity,
    },
    runtime.queryClient,
  );
  const content = data ?? cached ?? highlightSnippetPlain(code, lang, { gutter });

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
