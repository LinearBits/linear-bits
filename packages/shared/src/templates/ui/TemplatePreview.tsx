import { cn } from '@linearbits/design/ui/cn';
import { focusRing } from '@linearbits/design/ui/typography';
import type { TemplateSegment } from '../types';

interface Piece {
  readonly segment: TemplateSegment;
  readonly strong: boolean;
}

/** The words without their marks: `**` turns bold on and off, and `#` starts a heading line. */
function readMarks(segments: readonly TemplateSegment[], headings: boolean): readonly Piece[] {
  const pieces: Piece[] = [];
  let bold = false;
  let heading = false;
  let lineStart = true;
  for (const segment of segments) {
    if (segment.kind !== 'text') {
      pieces.push({ segment, strong: bold || heading });
      lineStart = false;
      continue;
    }
    for (const part of segment.text.split(/(\*\*|\n|(?<![^\n])#{1,3} )/)) {
      if (part === '**') bold = !bold;
      else if (headings && lineStart && /^#{1,3} $/.test(part)) heading = true;
      else if (part) {
        pieces.push({ segment: { kind: 'text', text: part }, strong: bold || heading });
        lineStart = part === '\n';
        if (lineStart) heading = false;
      }
    }
  }
  return pieces;
}

/** The finished text as it will read. Filled values are tinted, and a gap is a button to its field. */
export function TemplateText({
  segments,
  onPickGap,
  className,
  formatted = false,
}: {
  readonly segments: readonly TemplateSegment[];
  /** The text is sent with its `**bold**` and `# Heading` marks applied, or only the bold ones. */
  readonly formatted?: boolean | 'bold' | undefined;
  readonly onPickGap?: ((key: string) => void) | undefined;
  readonly className?: string | undefined;
}) {
  const pieces = formatted
    ? readMarks(segments, formatted !== 'bold')
    : segments.map((segment) => ({ segment, strong: false }));
  return (
    <div
      className={cn(
        'min-w-0 whitespace-pre-wrap text-[13px] leading-relaxed text-ink wrap-anywhere',
        className,
      )}
    >
      {pieces.map(({ segment, strong }, index) => {
        const weight = strong ? 'font-semibold' : undefined;
        if (segment.kind === 'text') {
          return (
            <span key={index} className={weight}>
              {segment.text}
            </span>
          );
        }
        if (segment.kind === 'value') {
          return (
            <mark key={index} className={cn('rounded-sm bg-accent/12 px-0.5 text-ink', weight)}>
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
