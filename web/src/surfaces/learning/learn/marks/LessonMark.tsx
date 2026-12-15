import { forwardRef, useId, type ReactNode } from 'react';
import type { LucideProps } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import './lesson-mark.css';

export function isLessonKind(kind: string | undefined | null): boolean {
  return kind === 'reading';
}

export function isProblemKind(kind: string | undefined | null): boolean {
  return kind === 'problem';
}

const LETTER: Readonly<Record<'L' | 'P', string>> = {
  L: 'M8.15 6.05 V17.05 H16.35',
  P: 'M8.35 17.05 V6.05 H13.15 C16.1 6.05 17.2 7.8 17.2 10.05 C17.2 12.3 16.1 14.05 13.15 14.05 H8.35',
};

type GoldLetter = keyof typeof LETTER;

type GoldLetterMarkProps = LucideProps & {
  letter: GoldLetter;
  testId: string;
};

/**
 * Same gold disc as the Jumble J: amber → orange plate, dark letter, top sheen.
 */
const GoldLetterMark = forwardRef<SVGSVGElement, GoldLetterMarkProps>(function GoldLetterMark(
  {
    letter,
    testId,
    className,
    size = 16,
    color: _color,
    strokeWidth: _sw,
    absoluteStrokeWidth: _abs,
    ...props
  },
  ref,
) {
  const rawId = useId().replace(/:/g, '');
  const plate = `${rawId}-plate`;
  const sheen = `${rawId}-sheen`;

  return (
    <svg
      ref={ref}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
      focusable="false"
      data-testid={testId}
      className={cn('kind-mark', className)}
      {...props}
    >
      <defs>
        <linearGradient id={plate} x1="5" y1="2" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#f97316" />
        </linearGradient>
        <radialGradient id={sheen} cx="38%" cy="28%" r="58%">
          <stop offset="0" stopColor="#fff" stopOpacity="0.42" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle className={`${testId}__disc`} cx="12" cy="12" r="11" fill={`url(#${plate})`} />
      <circle cx="12" cy="12" r="11" fill={`url(#${sheen})`} />
      <circle
        className={`${testId}__rim`}
        cx="12"
        cy="12"
        r="10.35"
        stroke="rgb(255 255 255 / 0.38)"
        strokeWidth="1.1"
      />
      <path
        className={`${testId}__letter`}
        d={LETTER[letter]}
        stroke="#281507"
        strokeWidth="2.55"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
});

export const LessonMark = forwardRef<SVGSVGElement, LucideProps>(function LessonMark(
  { className, ...props },
  ref,
) {
  return (
    <GoldLetterMark
      ref={ref}
      letter="L"
      testId="lesson-mark"
      className={cn('lesson-mark', className)}
      {...props}
    />
  );
});
LessonMark.displayName = 'LessonMark';

export const ProblemMark = forwardRef<SVGSVGElement, LucideProps>(function ProblemMark(
  { className, ...props },
  ref,
) {
  return (
    <GoldLetterMark
      ref={ref}
      letter="P"
      testId="problem-mark"
      className={cn('problem-mark', className)}
      {...props}
    />
  );
});
ProblemMark.displayName = 'ProblemMark';

function catalogKindMark(kind: string | undefined | null) {
  if (isLessonKind(kind)) return LessonMark;
  if (isProblemKind(kind)) return ProblemMark;
  return null;
}

export function KindMark({
  kind,
  className,
  size,
}: {
  kind: string | undefined | null;
  className?: string | undefined;
  size?: LucideProps['size'] | undefined;
}) {
  const Mark = catalogKindMark(kind);
  return Mark ? <Mark className={className} {...(size === undefined ? {} : { size })} /> : null;
}

function NameWithMark({
  children,
  className,
  markClassName,
  size,
  Mark,
}: {
  children: ReactNode;
  className?: string | undefined;
  markClassName?: string | undefined;
  size?: LucideProps['size'] | undefined;
  Mark: typeof LessonMark;
}) {
  return (
    <span className={cn('kind-name', className)}>
      <Mark
        className={cn('kind-name__mark', markClassName)}
        {...(size === undefined ? {} : { size })}
      />
      <span className="kind-name__text">{children}</span>
    </span>
  );
}

export function LessonName({
  children,
  className,
  markClassName,
  size,
}: {
  children: ReactNode;
  className?: string | undefined;
  markClassName?: string | undefined;
  size?: LucideProps['size'] | undefined;
}) {
  return (
    <NameWithMark
      className={cn('lesson-name', className)}
      markClassName={markClassName}
      size={size}
      Mark={LessonMark}
    >
      {children}
    </NameWithMark>
  );
}

export function ProblemName({
  children,
  className,
  markClassName,
  size,
}: {
  children: ReactNode;
  className?: string | undefined;
  markClassName?: string | undefined;
  size?: LucideProps['size'] | undefined;
}) {
  return (
    <NameWithMark
      className={cn('problem-name', className)}
      markClassName={markClassName}
      size={size}
      Mark={ProblemMark}
    >
      {children}
    </NameWithMark>
  );
}
