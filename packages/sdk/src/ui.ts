/**
 * Unified token-bound UI kit for all LinearBits modules, suites, tools, and apps.
 */
export { cn } from '@linearbits/design/ui/cn';
export { chromeText, type ChromeTextScale } from '@linearbits/design/ui/chromeTypography';
export {
  focusRing,
  measure,
  nodeIconGlyph,
  nodeText,
  nodeTextWrap,
  RADIUS_CTRL,
  RADIUS_SHELL,
} from '@linearbits/design/ui/typography';
export { normalizeUiTone, UI_TONES, type UiTone } from '@linearbits/design/ui/tone';
export {
  Chip,
  EmptyState,
  Meter,
  Notice,
  Skeleton,
  SkeletonText,
  type NoticeProps,
} from '@linearbits/design/ui/feedback';
export {
  MiniBarHistogramSvg,
  ProgressRingSvg,
  SegmentedBarSvg,
  SparklineSvg,
  SpotIllustration,
  type MiniBarHistogramSvgProps,
  type ProgressRingSvgProps,
  type SegmentedBarItem,
  type SegmentedBarSvgProps,
  type SparklineSvgProps,
  type SpotIllustrationName,
  type SpotIllustrationProps,
} from '@linearbits/design/ui/feedback';
export {
  HoverStack,
  type HoverStackItem,
  type HoverStackProps,
} from '@linearbits/design/ui/HoverStack';
export {
  Btn,
  Button,
  Field,
  Hint,
  INPUT_CLS,
  Label,
  TextArea,
  TextInput,
  type ButtonProps,
} from '@linearbits/design/ui/formControls';
export { Pager } from '@linearbits/design/ui/Pager';
export {
  useToast,
  type Toast,
  type ToastAction,
  type ToastApi,
  type ToastTone,
} from '@linearbits/design/ui/toast';
export { useFocusTrap } from '@linearbits/design/ui/useFocusTrap';
export { useBodyScrollLock } from '@linearbits/design/ui/useBodyScrollLock';
export { announce } from '@linearbits/design/ui/announce';
export { FOCUSABLE_SELECTOR } from '@linearbits/design/ui/focusable';
export {
  DataTable,
  type DataTableColumn,
  type DataTableSelection,
  type SortValue,
} from './components/DataTable';
export { ConfirmDialog, Sheet, SheetCancel } from './components/Sheet';
export type { SheetSize } from './components/Sheet';
export {
  ModuleScreenScope,
  useModuleScreen,
  type ModuleScreenInfo,
} from './components/screen';
export {
  Badge,
  Callout,
  Card,
  Select,
  StatCard,
  Tabs,
  type BadgeProps,
  type CalloutProps,
  type CardProps,
  type SelectOption,
  type SelectProps,
  type StatCardProps,
  type TabItem,
  type TabsProps,
} from './components/primitives';
export { tabPanelProps } from './components/primitives';
export type { EntityFieldOption, ModuleTone } from './module';
export { EntityTablePage, type EntityTablePageProps } from './components/EntityTablePage';
export { HEADING_CONTROL, HubLink, KpiRow, LoadFailed, NoMatches, PageColumns, PageEmpty, PageFrame, PageGrid, PageKitProvider, PagePanel, PageSection, PageStack, PageToolbar, PanelBoundary, PanelResetContext, PopupMenu, RefreshButton, ScreenLayoutKeyProvider, SearchField, SectionRegistryProvider, Segments, SplitView, Timestamp, ToggleSwitch, UpdatedAt, ViewToggle, addDays, companyTimeZone, countOf, createLocalPagePrefsStore, createSectionRegistry, currencyMinorUnits, dayAxisLabel, dayLongLabel, dayMediumLabel, dayOfMonthLabel, dayRangeLabel, dayShortLabel, dayWeekdayLabel, daysBetween, fieldDayOf, firstControl, focusLanding, focusLost, focusSectionHeading, formatAge, formatChange, formatCount, formatDate, formatDateTime, formatDecimal, formatList, formatMinorUnits, formatMoney, formatMoneyTotal, formatPercent, formatQuantity, formatTime, formatWeekday, hourLabel, isBehindModal, isIsoDay, isPopupOpen, isTypingTarget, isoDayOf, localDayOf, localDayStart, localHourOf, localIsoDay, monthEnd, monthLabel, monthStart, noMatchesEmpty, oldestRead, parsePagePrefs, readTimeOf, relativeTime, rescueFocus, sectionFoldValue, sectionIdFrom, sectionPrefKey, setCompanyTimeZone, setDefaultPageKitHost, showingOf, useExpandSection, useFocusRescue, useListCursor, usePageKeys, usePageKitHost, usePagePrefs, usePageShortcuts, useQueryParam, useQueryText, useRegisteredSections, useScreenKey, useScreenPref, useSlashFocus, useUnsavedChanges, useViewMode, weekStartOf, withScreenPrefValue } from './components/page';
export { LeaveGuard } from './components/page';
export type { DataAttributes, FocusRescueOptions, FocusTarget, PageColumnsProps, PageFrameProps, PageGridProps, PageKitHost, PagePrefs, PagePrefsStore, PageSectionProps, PageStackProps, PageToolbarProps, PanelBoundaryProps, PanelCrashDetails, RegisteredSection, ScreenPrefValue, SectionRegistry, SegmentOption, ViewToggleOption } from './components/page';
export {
  PageBreadcrumbs,
  PageBreadcrumbsActions,
  PageBreadcrumbsItem,
  PageBreadcrumbsSeparator,
  PageContainer,
  PageNav,
  PageNavItem,
  PageSectionAside,
  PageSectionContent,
  PageSectionDescription,
  PageSectionMeta,
  PageSectionSummary,
  PageSectionTitle,
  PageSplitSection,
  type PageBreadcrumbsActionsProps,
  type PageBreadcrumbsItemProps,
  type PageBreadcrumbsProps,
  type PageContainerProps,
  type PageContainerSize,
  type PageNavItemProps,
  type PageNavProps,
  type PageSplitSectionProps,
} from '@linearbits/design/ui/PageLayout';
export {
  InnerSideBarEmptyPanel,
  InnerSideBarFilterSearchInput,
  InnerSideBarFilters,
  InnerSideBarTitle,
  InnerSideMenu,
  InnerSideMenuCollapsible,
  InnerSideMenuItem,
  InnerSideMenuSeparator,
  type InnerSideBarEmptyPanelProps,
  type InnerSideBarFilterSearchInputProps,
  type InnerSideMenuCollapsibleProps,
  type InnerSideMenuItemProps,
  type InnerSideMenuProps,
} from '@linearbits/design/ui/InnerSideMenu';
export {
  Admonition,
  AdmonitionTypeIcon,
  type AdmonitionLayout,
  type AdmonitionProps,
  type AdmonitionType,
} from '@linearbits/design/ui/Admonition';
export {
  FormCard,
  FormCardContent,
  FormCardFooter,
  FormCardHeader,
  FormItemLayout,
  RadioGroupCard,
  RadioGroupCardItem,
  RadioGroupStacked,
  RadioGroupStackedItem,
  type FormCardContentProps,
  type FormCardFooterProps,
  type FormCardProps,
  type FormItemLayoutMode,
  type FormItemLayoutProps,
  type RadioGroupCardItemProps,
  type RadioGroupProps,
  type RadioGroupStackedItemProps,
} from '@linearbits/design/ui/FormCard';
export {
  DialogDiscardBar,
  DialogShortcutHint,
  DialogTemplateRail,
  DialogTemplateToggle,
  FormProgressPill,
  LivePreviewBlock,
  MultiPillChoiceGroup,
  PillChoiceGroup,
  QuickFillChips,
  SyntaxClauseChip,
  useDialogSubmitShortcut,
  type DialogDiscardBarProps,
  type DialogShortcutHintProps,
  type DialogTemplateItem,
  type DialogTemplateRailProps,
  type DialogTemplateToggleProps,
  type FormProgressPillProps,
  type LivePreviewBlockProps,
  type MultiPillChoiceGroupProps,
  type PillChoiceGroupProps,
  type PillChoiceOption,
  type QuickFillChipsProps,
  type QuickFillOption,
  type SyntaxClauseChipProps,
} from '@linearbits/design/ui/DialogStudio';
export {
  DialogStepFooter,
  DialogStepTabs,
  dialogTabPanelProps,
  useDialogTabs,
  type DialogStepFooterProps,
  type DialogStepTabItem,
  type DialogStepTabsProps,
  type DialogStepTabsSurface,
  type DialogStepTabStatus,
  type UseDialogTabsOptions,
  type UseDialogTabsResult,
} from '@linearbits/design/ui/DialogStudioTabs';
export {
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogSectionSeparator,
  SectionedDialog,
  SheetSection,
  SheetSeparator,
  TextConfirmDialog,
  type DialogHeaderProps,
  type DialogSize,
  type SectionedDialogProps,
  type TextConfirmDialogProps,
} from '@linearbits/design/ui/SectionedDialog';
export {
  SidePanel,
  type SidePanelProps,
  type SidePanelSize,
} from '@linearbits/design/ui/SectionedDialog';
export { DataInput, type DataInputProps } from '@linearbits/design/ui/DataInput';
export {
  MetricCard,
  MetricCardContent,
  MetricCardDifferential,
  MetricCardHeader,
  MetricCardIcon,
  MetricCardLabel,
  MetricCardSparkline,
  MetricCardValue,
  StatusCode,
  TimestampInfo,
  type MetricCardProps,
  type StatusCodeProps,
  type TimestampInfoProps,
} from '@linearbits/design/ui/TelemetryPrimitives';
export {
  EmptyStatePresentational,
  ErrorDisplay,
  type EmptyStatePresentationalProps,
  type ErrorDisplayProps,
} from '@linearbits/design/ui/StatePanels';
export {
  InfoTooltip,
  KeyboardShortcut,
  LoadingLine,
  ShadowScrollArea,
  type InfoTooltipProps,
  type KeyboardShortcutProps,
  type LoadingLineProps,
  type ShadowScrollAreaProps,
} from '@linearbits/design/ui/ChromePolish';
export {
  DEFAULT_SIDEBAR_BEHAVIOR,
  isSidebarBehavior,
  SIDEBAR_BEHAVIOR_OPTIONS,
  SidebarControlMenu,
  SidebarTooltip,
  useHoverExpandSidebar,
  type SidebarBehavior,
  type SidebarBehaviorOption,
  type SidebarControlMenuProps,
  type SidebarTooltipProps,
  type UseHoverExpandSidebarOptions,
  type UseHoverExpandSidebarResult,
} from '@linearbits/design/ui/SidebarControl';
export {
  SidebarCommandButton,
  SidebarFrame,
  SidebarGroup,
  sidebarRowClass,
  SidebarRowIcon,
  SidebarRowLabel,
  type SidebarCommandButtonProps,
  type SidebarFrameProps,
  type SidebarGroupProps,
  type SidebarRowStyle,
} from '@linearbits/design/ui/SidebarFrame';
export {
  WorkspacePageHeader,
  type WorkspaceHeaderTabItem,
  type WorkspacePageHeaderProps,
} from '@linearbits/design/ui/WorkspacePageHeader';
export {
  Accordion,
  AccordionItem,
  type AccordionItemProps,
  type AccordionProps,
} from '@linearbits/design/ui/Accordion';
export {
  ButtonGroup,
  type ButtonGroupProps,
} from '@linearbits/design/ui/ButtonGroup';
export {
  DisableInteraction,
  type DisableInteractionProps,
} from '@linearbits/design/ui/DisableInteraction';
export {
  ExportMenu,
  rowsToCsv,
  rowsToMarkdown,
  toCsvCell,
  type ExportMenuProps,
  type ExportRow,
} from '@linearbits/design/ui/ExportMenu';
export {
  FilterPopover,
  type FilterPopoverProps,
} from '@linearbits/design/ui/FilterPopover';
export {
  FloatingPlate,
  type FloatingPlateProps,
} from '@linearbits/design/ui/FloatingPlate';
export {
  LoadMoreSentinel,
  type LoadMoreSentinelProps,
} from '@linearbits/design/ui/LoadMoreSentinel';
export {
  ProfileImage,
  type ProfileImageProps,
} from '@linearbits/design/ui/ProfileImage';
export {
  RawJsonView,
  type RawJsonViewProps,
} from '@linearbits/design/ui/RawJsonView';
export {
  ResourceItem,
  ResourceList,
  type ResourceAction,
  type ResourceItemProps,
  type ResourceListProps,
} from '@linearbits/design/ui/ResourceList';
export {
  SortDropdown,
  type SortDropdownOption,
  type SortDropdownProps,
} from '@linearbits/design/ui/SortDropdown';
export {
  TextLink,
  type TextLinkProps,
} from '@linearbits/design/ui/TextLink';
export { LiveButton, type LiveButtonProps } from '@linearbits/design/ui/LiveButton';
export { SkipToContent, type SkipToContentProps } from '@linearbits/design/ui/SkipToContent';
export { NoPermission, type NoPermissionProps } from '@linearbits/design/ui/NoPermission';
export { NoSearchResults, type NoSearchResultsProps } from '@linearbits/design/ui/NoSearchResults';
export {
  AlertError,
  formatAlertErrorDiagnostics,
  type AlertErrorProps,
} from '@linearbits/design/ui/AlertError';
export {
  BannerStack,
  BannerStackCard,
  BannerStackProvider,
  useBannerStack,
  type StackedBanner,
} from '@linearbits/design/ui/BannerStack';
export {
  AuditDiffViewer,
  computeSimpleLineDiff,
  formatDiffValue,
  type AuditDiffLine,
  type AuditDiffViewerProps,
  type DiffFieldEntry,
} from '@linearbits/design/ui/AuditDiffViewer';
/* ── Supabase Studio / ui-patterns adaptations (Apache-2.0, see ATTRIBUTIONS.md) ── */
export {
  ConfirmationModal,
  type ConfirmationModalAlert,
  type ConfirmationModalProps,
  type ConfirmationModalVariant,
} from '@linearbits/design/ui/ConfirmationModal';
export {
  ExpandingTextArea,
  resizeTextArea,
  type ExpandingTextAreaProps,
} from '@linearbits/design/ui/ExpandingTextArea';
export {
  ToggleGroup,
  ToggleGroupItem,
  useTabIndicator,
  type TabIndicator,
  type ToggleGroupItemProps,
  type ToggleGroupMultipleProps,
  type ToggleGroupProps,
  type ToggleGroupSingleProps,
} from '@linearbits/design/ui/ToggleGroup';
export {
  ButtonTooltip,
  describeShortcut,
  detectShortcutPlatform,
  formatShortcutKeys,
  ShortcutBadge,
  ShortcutTooltip,
  toAriaKeyShortcuts,
  useShortcutPlatform,
  type ButtonTooltipProps,
  type ShortcutBadgeProps,
  type ShortcutKeys,
  type ShortcutPlatform,
  type ShortcutTooltipProps,
} from '@linearbits/design/ui/ShortcutTooltip';
export { SuccessCheck, type SuccessCheckProps } from '@linearbits/design/ui/SuccessCheck';
export {
  CrossfadeIcon,
  type CrossfadeIconComponent,
  type CrossfadeIconProps,
  type CrossfadeIconSource,
} from '@linearbits/design/ui/CrossfadeIcon';
export {
  CopyButton,
  type CopyButtonProps,
  type CopyButtonSize,
  type CopyButtonVariant,
} from '@linearbits/design/ui/CopyButton';
export {
  clampSparkValue,
  SparkBar,
  sparkBarTone,
  type SparkBarLabelPosition,
  type SparkBarProps,
} from '@linearbits/design/ui/SparkBar';
export {
  ariaSortFor,
  nextSortDirection,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableHeadSort,
  TableRow,
  TableRowEmpty,
  type TableHeadSortProps,
  type TableProps,
  type TableRowEmptyProps,
  type TableSortDirection,
} from '@linearbits/design/ui/Table';
