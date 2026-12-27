/**
 * The page kit: frames, sections, toolbars, panel error boundaries, focus
 * rescue, page shortcuts, remembered layout choices and formatting helpers for
 * module screens. Host services come from `PageKitProvider`.
 */
export {
  PageKitProvider,
  ScreenLayoutKeyProvider,
  createLocalPagePrefsStore,
  parsePagePrefs,
  setDefaultPageKitHost,
  usePageKitHost,
  usePagePrefs,
  useScreenKey,
  useScreenPref,
  useViewMode,
  withScreenPrefValue,
} from './pagePrefs';
export type {
  PageFrameProps,
  PageKitHost,
  PagePrefs,
  PagePrefsStore,
  PanelCrashDetails,
  ScreenPrefValue,
} from './pagePrefs';
export { PageFrame, PagePanel } from './PageFrame';
export { PageColumns, PageEmpty, PageGrid, PageStack, PageToolbar } from './PageKitLayout';
export type {
  PageColumnsProps,
  PageGridProps,
  PageStackProps,
  PageToolbarProps,
} from './PageKitLayout';
export {
  PageSection,
  SectionRegistryProvider,
  createSectionRegistry,
  focusSectionHeading,
  sectionFoldValue,
  sectionIdFrom,
  sectionPrefKey,
  useExpandSection,
  useRegisteredSections,
} from './PageKitSection';
export type {
  DataAttributes,
  PageSectionProps,
  RegisteredSection,
  SectionRegistry,
} from './PageKitSection';
export { SplitView, ToggleSwitch, ViewToggle } from './PageKitControls';
export type { ViewToggleOption } from './PageKitControls';
export { PanelBoundary } from './PanelBoundary';
export type { PanelBoundaryProps } from './PanelBoundary';
export { PanelResetContext } from './panelReset';
export {
  HEADING_CONTROL,
  firstControl,
  focusLanding,
  focusLost,
  rescueFocus,
  useFocusRescue,
} from './focusRescue';
export type { FocusRescueOptions, FocusTarget } from './focusRescue';
export {
  isBehindModal,
  isPopupOpen,
  isTypingTarget,
  useListCursor,
  usePageKeys,
  usePageShortcuts,
  useSlashFocus,
} from './pageKeys';
export { HubLink, KpiRow, LoadFailed, NoMatches, SearchField, noMatchesEmpty } from './HubParts';
export { PopupMenu } from './PopupMenu';
export { Segments } from './Segments';
export type { SegmentOption } from './Segments';
export { useUnsavedChanges } from './UnsavedChanges';
export { LeaveGuard } from './UnsavedChanges';
export { RefreshButton, UpdatedAt } from './RefreshButton';
export { Timestamp } from './Timestamp';
export { useQueryParam, useQueryText } from './useQueryParam';
export {
  countOf,
  currencyMinorUnits,
  formatAge,
  formatChange,
  formatCount,
  formatDate,
  formatDateTime,
  formatDecimal,
  formatList,
  formatMinorUnits,
  formatMoney,
  formatMoneyTotal,
  formatPercent,
  formatQuantity,
  formatTime,
  formatWeekday,
  hourLabel,
  monthLabel,
  oldestRead,
  readTimeOf,
  relativeTime,
  showingOf,
} from './format';
export {
  addDays,
  companyTimeZone,
  dayAxisLabel,
  dayLongLabel,
  dayMediumLabel,
  dayOfMonthLabel,
  dayRangeLabel,
  dayShortLabel,
  dayWeekdayLabel,
  daysBetween,
  fieldDayOf,
  isIsoDay,
  isoDayOf,
  localDayOf,
  localDayStart,
  localHourOf,
  localIsoDay,
  monthEnd,
  monthStart,
  setCompanyTimeZone,
  weekStartOf,
} from './days';
