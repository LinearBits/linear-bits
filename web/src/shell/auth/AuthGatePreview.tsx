import type { ReactNode } from 'react';

export type AuthGatePreviewRow = {
  icon: ReactNode;
  title: string;
  subtitle: string;
  /** Decorative trailing accent in the preview window. */
  trailing?: 'bars' | 'timer' | 'pulse';
  /** Label shown when `trailing` is `timer` (e.g. `45:00`, `×7`). */
  timerLabel?: string;
};

/** Decorative right-column mock used by product sign-in gates. */
export function AuthGatePreview({
  eyebrow,
  eyebrowIcon,
  progressWidth,
  rows,
}: {
  eyebrow: string;
  eyebrowIcon: ReactNode;
  /** Fill width for the mock progress bar, e.g. `42%`. */
  progressWidth: string;
  rows: AuthGatePreviewRow[];
}) {
  return (
    <>
      <div className="product-auth-gate__preview-top">
        <span>{eyebrow}</span>
        {eyebrowIcon}
      </div>
      <div className="product-auth-gate__progress">
        <span className="product-auth-gate__progress-fill" style={{ width: progressWidth }} />
      </div>
      <div className="product-auth-gate__mini-list">
        {rows.map((row) => (
          <div key={row.title} className="product-auth-gate__mini-row">
            <span className="product-auth-gate__mini-glyph" aria-hidden="true">
              {row.icon}
            </span>
            <span className="product-auth-gate__mini-copy">
              <strong>{row.title}</strong>
              <em>{row.subtitle}</em>
            </span>
            {row.trailing === 'bars' ? (
              <span className="product-auth-gate__mini-meta" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            ) : null}
            {row.trailing === 'timer' && row.timerLabel ? (
              <span className="product-auth-gate__mini-timer" aria-hidden="true">
                {row.timerLabel}
              </span>
            ) : null}
            {row.trailing === 'pulse' ? (
              <span className="product-auth-gate__mini-pulse" aria-hidden="true" />
            ) : null}
          </div>
        ))}
      </div>
    </>
  );
}
