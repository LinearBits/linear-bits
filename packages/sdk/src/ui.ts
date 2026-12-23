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
export { ConfirmDialog, Sheet } from './components/Sheet';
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
export { DataInput, type DataInputProps } from '@linearbits/design/ui/DataInput';
export {
  FilterBar,
  type FilterBarProps,
  type FilterBarValue,
  type FilterCondition,
  type FilterOption,
  type FilterProperty,
} from '@linearbits/design/ui/FilterBar';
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
  DocsButton,
  type DocsButtonProps,
} from '@linearbits/design/ui/DocsButton';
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
  Dropzone,
  formatDropzoneBytes,
  validateDropzoneFile,
  type DropzoneFileItem,
  type DropzoneProps,
} from '@linearbits/design/ui/Dropzone';
export {
  MultiSelect,
  type MultiSelectOption,
  type MultiSelectProps,
} from '@linearbits/design/ui/MultiSelect';
export {
  flattenTreeNodes,
  TreeView,
  type FlattenedTreeNode,
  type TreeNode,
  type TreeViewProps,
} from '@linearbits/design/ui/TreeView';
export {
  SteppedFlow,
  SteppedFlowHeader,
  type SteppedFlowFinalAction,
  type SteppedFlowProps,
  type SteppedFlowStep,
} from '@linearbits/design/ui/SteppedFlow';
export {
  buildTraceRows,
  formatTraceDuration,
  TraceWaterfall,
  type FlattenedTraceRow,
  type TraceSpan,
  type TraceSpanStatus,
  type TraceWaterfallProps,
} from '@linearbits/design/ui/TraceWaterfall';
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
  DiscardChangesDialog,
  useConfirmOnClose,
  type ConfirmOnCloseModalProps,
  type DiscardChangesDialogProps,
  type UseConfirmOnCloseOptions,
  type UseConfirmOnCloseResult,
} from '@linearbits/design/ui/useConfirmOnClose';
export {
  ExpandingTextArea,
  resizeTextArea,
  type ExpandingTextAreaProps,
} from '@linearbits/design/ui/ExpandingTextArea';
export {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  type InputGroupAddonAlign,
  type InputGroupAddonProps,
  type InputGroupButtonProps,
  type InputGroupInputProps,
  type InputGroupProps,
} from '@linearbits/design/ui/InputGroup';
export {
  InputOTP,
  OTP_PATTERN_DIGITS,
  OTP_PATTERN_DIGITS_AND_CHARS,
  sanitizeOtp,
  type InputOTPHandle,
  type InputOTPProps,
} from '@linearbits/design/ui/InputOTP';
export {
  createFieldRow,
  createSingleValueRow,
  findDuplicateKeys,
  KeyValueFieldArray,
  SingleValueFieldArray,
  type FieldRow,
  type KeyValueFieldArrayProps,
  type SingleFieldRow,
  type SingleValueFieldArrayProps,
} from '@linearbits/design/ui/KeyValueFieldArray';
export {
  PASSWORD_STRENGTH_LABELS,
  PasswordStrengthBar,
  scorePasswordStrength,
  type PasswordStrengthBarProps,
  type PasswordStrengthResult,
  type PasswordStrengthScore,
} from '@linearbits/design/ui/PasswordStrengthBar';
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
  AnimatedCounter,
  interpolateCounter,
  type AnimatedCounterFormat,
  type AnimatedCounterProps,
} from '@linearbits/design/ui/AnimatedCounter';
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
  StateDot,
  StatusIcon,
  type StateDotProps,
  type StateDotTone,
  type StatusIconProps,
  type StatusIconStatus,
} from '@linearbits/design/ui/StateDot';
export {
  LoadingOpacity,
  ShimmerLine,
  type LoadingOpacityProps,
  type ShimmerLineProps,
} from '@linearbits/design/ui/LoadingOpacity';
export {
  CountdownTimer,
  describeCountdown,
  formatCountdownCompact,
  getCountdownParts,
  type CountdownParts,
  type CountdownTimerLabels,
  type CountdownTimerProps,
} from '@linearbits/design/ui/CountdownTimer';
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
export {
  MultipleCodeBlock,
  type MultipleCodeBlockFile,
  type MultipleCodeBlockProps,
} from '@linearbits/design/ui/MultipleCodeBlock';
export {
  SelectionListState,
  type SelectionListStateKind,
  type SelectionListStateProps,
} from '@linearbits/design/ui/SelectionListState';
