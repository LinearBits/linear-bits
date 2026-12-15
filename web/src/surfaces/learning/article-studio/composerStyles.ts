/** The composer's chrome, drawn from the app theme tokens so it reads in light and dark. */
export const PANEL = 'rounded-lg border border-edge bg-panel p-3 sm:p-4';
export const PANEL_TITLE = 'text-sm font-semibold text-ink';
export const PANEL_HINT = 'text-xs leading-relaxed text-ink2';
export const FIELD_LABEL = 'text-xs font-medium text-ink2';
export const FIELD =
  'w-full rounded-md border border-edge bg-bg px-3 py-2 text-sm text-ink placeholder:text-ink3 focus:border-accent pointer-coarse:min-h-11 pointer-coarse:text-base';
const BUTTON_FACE =
  'inline-flex min-h-9 items-center justify-center pointer-coarse:min-h-11 gap-1.5 rounded-md border border-edge bg-panel2 px-3 font-medium text-ink hover:bg-panelup disabled:cursor-not-allowed disabled:opacity-50';
export const BUTTON = `${BUTTON_FACE} py-1.5 text-sm`;
export const BUTTON_SMALL = `${BUTTON_FACE} py-1.5 text-xs`;
export const BUTTON_TALL = `${BUTTON_FACE} py-2 text-sm`;
const PRIMARY_FACE =
  'inline-flex min-h-9 items-center justify-center pointer-coarse:min-h-11 gap-1.5 rounded-md bg-accent px-4 py-2 font-semibold text-accent-ink shadow-sm hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50';
export const PRIMARY_BUTTON = `${PRIMARY_FACE} text-sm`;
export const PRIMARY_BUTTON_SMALL = `${PRIMARY_FACE} text-xs`;
export const DANGER_BUTTON =
  'inline-flex min-h-9 items-center justify-center pointer-coarse:min-h-11 gap-1.5 rounded-md border border-bad/40 bg-badbg px-3 py-2 text-sm text-bad hover:border-bad disabled:cursor-not-allowed disabled:opacity-50';
export const CHIP =
  'inline-flex min-h-8 items-center justify-center pointer-coarse:min-h-11 gap-1 rounded-md border border-edge bg-bg px-2.5 py-1 text-xs text-ink2 hover:bg-panelup hover:text-ink';
export const ROOM_CHIP =
  'inline-flex min-h-9 items-center justify-center pointer-coarse:min-h-11 gap-1.5 rounded-md border border-warn/40 bg-warnbg px-3 py-1.5 text-xs font-semibold text-warn hover:border-warn';
export const SIMULATOR_CHIP =
  'inline-flex min-h-9 items-center justify-center pointer-coarse:min-h-11 gap-1.5 rounded-md border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300';
export const GOOD_CHIP =
  'inline-flex min-h-9 items-center justify-center pointer-coarse:min-h-11 gap-1.5 rounded-md border border-good/40 bg-goodbg px-3 py-1.5 text-xs font-semibold text-good hover:border-good';
