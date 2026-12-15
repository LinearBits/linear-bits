import { cn } from '@/lib/utils/cn';
import { LockedSection } from './lockedAffordances';
import './locked-code-preview.css';

/**
 * Generic type-along silhouette. Same on every problem so DevTools cannot
 * recover a withheld solution from the lock backdrop.
 */
export const LOCKED_CODE_GHOST_LINES = [
  'func solve(xs []int, k int) int {',
  '    acc := 0',
  '    for i, x := range xs {',
  '        if pred(x, k) {',
  '            acc += step(i, x)',
  '        }',
  '    }',
  '    return acc',
  '}',
  '',
  'func walk(cur []int, n int) []int {',
  '    out := make([]int, 0, len(cur))',
  '    for _, v := range cur {',
  '        out = append(out, fold(v, n))',
  '    }',
  '    return out',
  '}',
] as const;

/**
 * Solution-code lock sitting on faded dummy lines. The lines are published
 * chrome, never the server's answer.
 */
export function LockedCodePreview({
  title,
  description,
  className,
  source = 'locked-sample-code',
}: {
  title: string;
  description?: string;
  className?: string;
  source?: string;
}) {
  return (
    <div
      className={cn('locked-code-preview source-code-frame', className)}
      data-testid="locked-code-preview"
    >
      <pre className="locked-code-preview__ghost" aria-hidden>
        {LOCKED_CODE_GHOST_LINES.map((line, index) => (
          <span key={index} className="locked-code-preview__line">
            <span className="locked-code-preview__gutter">{index + 1}</span>
            <span className="locked-code-preview__code">{line.length > 0 ? line : ' '}</span>
          </span>
        ))}
      </pre>
      <div className="locked-code-preview__veil">
        <LockedSection title={title} description={description} source={source} />
      </div>
    </div>
  );
}
