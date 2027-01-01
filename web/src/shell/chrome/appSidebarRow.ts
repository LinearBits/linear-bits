export const ROW =
  'app-sidebar__row flex min-w-0 flex-1 items-center gap-1 text-start transition-colors';
export const ROW_IDLE = 'text-ink2 hover:bg-panel2/80 hover:text-ink';
/** Ancestor on the path to the current page — ink comes from appSidebar.css, no pill. */
export const ROW_TRAIL = 'font-medium';
/** Current destination — pill + ink come from appSidebar.css via aria-current. */
export const ROW_CURRENT = 'font-medium';
export const TWISTY =
  'app-sidebar__twisty grid shrink-0 place-items-center self-stretch transition-colors';
export const GROUP_LABEL = 'app-sidebar__group-label min-w-0 flex-1 truncate';
