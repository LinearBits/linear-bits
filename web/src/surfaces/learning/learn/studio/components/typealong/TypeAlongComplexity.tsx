export function TypeAlongComplexity({
  time,
  space,
}: {
  time: string | undefined;
  space: string | undefined;
}) {
  return (
    <div className="tal-complexity" role="group" aria-label="Selected solution complexity">
      <span
        className="tal-complexity__badge"
        title={time ? `Time complexity: ${time}` : 'Time complexity unavailable'}
      >
        Time <strong>{time || '—'}</strong>
      </span>
      <span
        className="tal-complexity__badge"
        title={space ? `Space complexity: ${space}` : 'Space complexity unavailable'}
      >
        Space <strong>{space || '—'}</strong>
      </span>
    </div>
  );
}
