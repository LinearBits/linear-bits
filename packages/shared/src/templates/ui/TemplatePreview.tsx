import { cn } from '@linearbits/design/ui/cn';
import { focusRing } from '@linearbits/design/ui/typography';
import type { TemplateSegment } from '../types';

/** The finished text as it will read. Filled values are tinted, and a gap is a button to its field. */
export function TemplateText({
  segments,
  onPickGap,
  className,
}: {
  readonly segments: readonly TemplateSegment[];
  readonly onPickGap?: ((key: string) => void) | undefined;
  readonly className?: string | undefined;
}) {
  return (
    <div
      className={cn(
        'min-w-0 whitespace-pre-wrap text-[13px] leading-relaxed text-ink wrap-anywhere',
        className,
      )}
    >
      {segments.map((segment, index) => {
        if (segment.kind === 'text') return <span key={index}>{segment.text}</span>;
        if (segment.kind === 'value') {
          return (
            <mark key={index} className="rounded-sm bg-accent/12 px-0.5 text-ink">
              {segment.text}
            </mark>
          );
        }
        const label = segment.text.replace(/^\[\[|\]\]$/g, '');
        const gapCls =
          'rounded-sm border border-dashed border-border-warning bg-warnbg px-1 font-medium text-warn';
        const { key } = segment;
        return onPickGap && key ? (
          <button
            tabIndex={0}
            key={index}
            type="button"
            onClick={() => onPickGap(key)}
            aria-label={`Add ${label.toLowerCase()}`}
            className={cn(focusRing, gapCls, 'cursor-pointer text-start hover:border-solid')}
          >
            {label}
          </button>
        ) : (
          <span key={index} className={gapCls}>
            {label}
          </span>
        );
      })}
    </div>
  );
}
