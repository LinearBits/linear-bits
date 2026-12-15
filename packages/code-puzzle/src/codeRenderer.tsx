import type { ComponentType } from 'react';
import { cn } from '@linearbits/design/ui/cn';

export interface HighlightedCodeProps {
  code: string;
  lang?: string;
  wrap?: boolean;
  gutter?: boolean;
  className?: string;
}

const DefaultHighlightedCode: ComponentType<HighlightedCodeProps> = ({
  code,
  lang = 'go',
  wrap = false,
  gutter = false,
  className,
}) => (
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
    <pre className="piece-code-text">
      <code>{code}</code>
    </pre>
  </div>
);

let activeRenderer: ComponentType<HighlightedCodeProps> = DefaultHighlightedCode;

/** Register a custom syntax highlighter (e.g. lazy Shiki) for puzzle pieces. */
export function setCodePuzzleHighlighter(
  renderer: ComponentType<HighlightedCodeProps> | null,
): void {
  activeRenderer = renderer ?? DefaultHighlightedCode;
}

export function HighlightedCode(props: HighlightedCodeProps) {
  const Renderer = activeRenderer;
  return <Renderer {...props} />;
}
