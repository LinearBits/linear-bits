import type { CSSProperties } from 'react';
import './PencilRing.css';

type PencilRingStyle = CSSProperties & {
  '--memory-pencil-accent'?: string;
};

export type PencilRingProps = {
  active: boolean;
  accent?: string;
  className?: string;
};

export function PencilRing({ active, accent, className }: PencilRingProps) {
  const style: PencilRingStyle | undefined = accent
    ? { '--memory-pencil-accent': accent }
    : undefined;

  return (
    <svg
      aria-hidden="true"
      className={['memory-pencil-ring', className].filter(Boolean).join(' ')}
      data-active={active ? 'true' : 'false'}
      data-memory-pencil-ring=""
      focusable="false"
      preserveAspectRatio="none"
      style={style}
      viewBox="0 0 100 60"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M5 31C4 13 22 4 49 4C77 3 96 14 95 31C96 48 76 57 50 56C23 58 4 49 5 31Z"
        pathLength={1}
      />
      <path
        d="M7 29C9 11 28 6 52 5C79 6 93 16 92 33C90 50 70 54 47 55C22 54 8 46 7 29Z"
        pathLength={1}
      />
    </svg>
  );
}
