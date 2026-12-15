import { cn } from '@/lib/utils/cn';
import { useItemTags } from '@/store/persistence/problemTags';
import './problem-marks.css';

/** Read-only tag chips for dense rows: first `max` tags plus a "+n" marker. */
export function ProblemTagChips({
  itemId,
  max = 2,
  className,
}: {
  itemId: string;
  max?: number;
  className?: string;
}) {
  const tags = useItemTags(itemId);
  if (tags.length === 0) return null;
  const shown = tags.slice(0, max);
  const extra = tags.length - shown.length;

  return (
    <span className={cn('pmk-tags', className)} aria-label={`Tags: ${tags.join(', ')}`}>
      {shown.map((tag) => (
        <span key={tag} className="pmk-chip">
          <span className="pmk-chip__text">{tag}</span>
        </span>
      ))}
      {extra > 0 ? <span className="pmk-chip pmk-chip--more">+{extra}</span> : null}
    </span>
  );
}
