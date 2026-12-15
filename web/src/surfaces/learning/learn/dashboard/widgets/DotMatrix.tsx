import type { CSSProperties } from 'react';

/**
 * One dot matrix behind every "how much is lit" reading on the dashboard: the
 * 48-square memory-room strip in Reviews and the 12-square due chip in the
 * band. `lights` is the same 0–4 ladder `roomLights` already produces — 0 is
 * dark (due now), 4 is fully lit.
 *
 * Without a `label` the matrix is decoration beside a number that already
 * says it, so it goes `aria-hidden`; with one it is the reading itself and
 * becomes an image.
 */
export function DotMatrix({
  lights,
  columns,
  label,
  className,
}: {
  lights: readonly number[];
  columns: number;
  label?: string;
  className?: string;
}) {
  if (lights.length === 0) return null;

  return (
    <div
      className={className ? `lw-dots ${className}` : 'lw-dots'}
      style={{ '--lw-cols': columns } as CSSProperties}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {lights.map((light, index) => (
        <i key={index} data-lit={light} {...(light === 0 ? { 'data-due': 'true' } : {})} />
      ))}
    </div>
  );
}
