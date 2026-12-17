/**
 * Compact chrome tokens for admin console panels (interview-studio inspired).
 */
export const consoleChrome = {
  // `block` matters: this token is used as the caption of a `<label>`, and an
  // inline caption let the control ride up onto the same line as its label.
  metaLabel: 'block heading-meta text-[11px] text-foreground-lighter',
  badge:
    'inline-flex min-h-5 items-center rounded-[4px] border border-border-default bg-surface-200/70 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.04em] leading-none text-foreground-light',
  // `items-stretch` so the label's fill runs the full height of a chip whose
  // value wrapped to a second line, instead of floating as a half-height block.
  statusChip:
    'inline-flex min-h-6 max-w-full items-stretch overflow-hidden rounded-[var(--radius)] border border-border-default bg-surface-100 text-xs font-mono',
  statusChipLabel: 'flex shrink-0 items-center bg-surface-75 px-2 py-1 text-foreground-lighter',
  statusChipValue: 'flex min-w-0 items-center break-all px-2 py-1 tabular-nums text-ink',
  empty:
    'flex flex-col items-center justify-center gap-1 rounded-[var(--radius)] border border-dashed border-border-default bg-surface-75 px-3 py-4 text-center text-xs text-foreground-lighter',
  listRow:
    'flex min-h-8 items-center gap-2 rounded-[var(--radius)] px-2 text-xs transition-colors hover:bg-surface-200',
  ctrlTiny:
    'inline-flex h-8 items-center justify-center gap-1.5 rounded-[var(--radius)] px-2.5 text-xs font-medium',
} as const;
