/**
 * Hand-drawn arrows for the landing's margin notes. Each variant is one loose
 * stroke plus its head; `pathLength={1}` lets CSS draw it in (`.lp-draw`).
 */
const PATHS = {
  'down-left': { body: 'M58 4 C 62 22, 44 38, 12 44', head: 'M20 36 L 11 44 L 22 49' },
  'down-right': { body: 'M6 4 C 2 22, 20 38, 52 44', head: 'M44 36 L 53 44 L 42 49' },
  'up-right': { body: 'M6 48 C 4 30, 22 12, 52 8', head: 'M42 3 L 53 8 L 44 16' },
  'up-left': { body: 'M58 48 C 60 30, 42 12, 12 8', head: 'M22 3 L 11 8 L 20 16' },
  down: { body: 'M30 3 C 22 18, 38 30, 30 46', head: 'M22 38 L 30 47 L 37 37' },
} as const;

export type HandArrowVariant = keyof typeof PATHS;

export function HandArrow({
  variant,
  className,
}: {
  variant: HandArrowVariant;
  className?: string;
}) {
  const path = PATHS[variant];
  return (
    <svg
      className={`lp-arrow lp-arrow--${variant}${className ? ` ${className}` : ''}`}
      viewBox="0 0 64 52"
      width={64}
      height={52}
      aria-hidden
    >
      <path className="lp-draw" d={path.body} pathLength={1} />
      <path className="lp-draw lp-draw--head" d={path.head} pathLength={1} />
    </svg>
  );
}
