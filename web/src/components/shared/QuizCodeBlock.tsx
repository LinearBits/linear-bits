import { cn } from '@/lib/utils/cn';

interface QuizCodeBlockProps {
  readonly code: string;
  readonly language?: string | undefined;
  /** Compact choice body vs larger prompt block. */
  readonly size?: 'prompt' | 'choice';
  readonly className?: string | undefined;
}

/** Mono code block for quiz prompts and code-sample choices. */
export function QuizCodeBlock({ code, language, size = 'prompt', className }: QuizCodeBlockProps) {
  const trimmed = code.replace(/\n$/, '');
  if (!trimmed) return null;

  return (
    <div
      className={cn(
        'quiz-code-block relative overflow-x-auto rounded-md border border-edge/80 bg-panel font-mono text-ink',
        size === 'prompt'
          ? 'mt-2.5 px-3 py-2.5 text-[12.5px] leading-relaxed'
          : 'mt-1.5 px-2.5 py-2 text-[12px] leading-snug',
        className,
      )}
    >
      {language ? (
        <span className="absolute right-2 top-1.5 text-[10px] font-sans font-semibold uppercase tracking-wide text-ink3/70">
          {language}
        </span>
      ) : null}
      <pre className={cn('m-0 whitespace-pre', language && 'pr-8')}>
        <code>{trimmed}</code>
      </pre>
    </div>
  );
}
