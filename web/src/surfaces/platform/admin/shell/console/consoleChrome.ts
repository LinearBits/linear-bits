/**
 * Compact chrome tokens for admin console panels (interview-studio inspired).
 */
export const consoleChrome = {
  // `block` matters: this token is used as the caption of a `<label>`, and an
  // inline caption let the control ride up onto the same line as its label.
  metaLabel: 'block font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-ink3',
  badge:
    'inline-flex min-h-6 items-center rounded-full border border-edge px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] leading-none text-ink3',
  // `items-stretch` so the label's fill runs the full height of a chip whose
  // value wrapped to a second line, instead of floating as a half-height block.
  statusChip:
    'inline-flex min-h-6 max-w-full items-stretch overflow-hidden rounded-lg border border-edge text-xs font-mono',
  statusChipLabel: 'flex shrink-0 items-center bg-panel2 px-2 py-1 text-ink3',
  statusChipValue: 'flex min-w-0 items-center break-all px-2 py-1 tabular-nums text-ink',
  empty:
    'flex flex-col items-center justify-center gap-1 rounded-md border border-dashed border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-3 py-4 text-center text-xs text-ink3',
  listRow:
    'flex min-h-8 items-center gap-2 rounded-lg px-2 text-xs transition-colors hover:bg-panel2',
  ctrlTiny:
    'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold',
} as const;
