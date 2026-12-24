import type { CSSProperties, ReactNode } from 'react';
import { chromeText } from './chromeTypography';
import { cx } from './cx';

interface ChromeLabelProps {
  children: ReactNode;
  className?: string;
  mono?: boolean;
  size?: 'sm' | 'xs';
  uppercase?: boolean;
  style?: CSSProperties;
}

/** Small label for shell chrome (dock tabs, section headers). */
export function ChromeLabel({
  children,
  className,
  mono,
  size = 'sm',
  uppercase = true,
  style,
}: ChromeLabelProps) {
  return (
    <span
      style={style}
      className={cx(
        size === 'xs' ? chromeText.xs : chromeText.sm,
        'chrome-label font-medium leading-[var(--lh-tight,1.25)] text-ink3',
        uppercase && !mono && 'uppercase tracking-wide',
        mono && 'chrome-label--mono font-mono normal-case tracking-normal tabular-nums',
        className,
      )}
    >
      {children}
    </span>
  );
}
