export { cn } from './ui/cn';
export { cx } from './ui/cx';
export { chromeText, type ChromeTextScale } from './ui/chromeTypography';
export {
  focusRing,
  measure,
  nodeIconGlyph,
  nodeText,
  nodeTextWrap,
  RADIUS_CTRL,
  RADIUS_SHELL,
} from './ui/typography';
export { difficultyTone, normalizeUiTone, TONE_CHIP, UI_TONES, type UiTone } from './ui/tone';
export {
  Chip,
  EmptyState,
  GenericSkeletonLoader,
  Meter,
  MiniBarHistogramSvg,
  Notice,
  ProgressRingSvg,
  SegmentedBarSvg,
  ShimmeringLoader,
  Skeleton,
  SkeletonText,
  SparklineSvg,
  SpotIllustration,
  type MiniBarHistogramSvgProps,
  type NoticeProps,
  type ProgressRingSvgProps,
  type SegmentedBarItem,
  type SegmentedBarSvgProps,
  type SparklineSvgProps,
  type SpotIllustrationName,
  type SpotIllustrationProps,
} from './ui/feedback';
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
} from './ui/formControls';
export { Pager } from './ui/Pager';
export {
  useToast,
  ToastContext,
  type Toast,
  type ToastAction,
  type ToastApi,
  type ToastTone,
} from './ui/toast';
export { useFocusTrap } from './ui/useFocusTrap';
export { useBodyScrollLock } from './ui/useBodyScrollLock';
export { announce } from './ui/announce';
export { FOCUSABLE_SELECTOR, listFocusables, tabWrapTarget } from './ui/focusable';
export {
  createAnimationFrameScheduler,
  type AnimationFrameScheduler,
} from './ui/animationFrameScheduler';
export { isImeComposing } from './ui/imeComposing';
export {
  useAnchoredPopover,
  computeAnchoredPopoverPosition,
  type AnchoredPopoverAlign,
  type AnchoredPopoverPlacement,
  type UseAnchoredPopoverOptions,
  type PopoverPosition,
  type AnchoredPopoverResult,
} from './ui/useAnchoredPopover';
export { usePopoverDismiss } from './ui/usePopoverDismiss';
export { ChromeLabel } from './ui/ChromeLabel';
export { relativeTime } from './ui/relativeTime';
export { ConnectionDot } from './ui/ConnectionDot';
export { SwipeHint } from './ui/SwipeHint';
export { BannerCard } from './ui/BannerCard';
export { PageHeader, type PageHeaderProps } from './ui/PageHeader';
export {
  WorkspacePageHeader,
  type WorkspaceHeaderTabItem,
  type WorkspacePageHeaderProps,
} from './ui/WorkspacePageHeader';
export {
  PageBreadcrumbs,
  PageBreadcrumbsActions,
  PageBreadcrumbsItem,
  PageBreadcrumbsSeparator,
  PageContainer,
  PageHeaderAside,
  PageHeaderDescription,
  PageHeaderIcon,
  PageHeaderMeta,
  PageHeaderSummary,
  PageHeaderTitle,
  PageNav,
  PageNavItem,
  PageSection,
  PageSectionAside,
  PageSectionContent,
  PageSectionDescription,
  PageSectionMeta,
  PageSectionSummary,
  PageSectionTitle,
  PageSplitSection,
  ScaffoldContainer,
  ScaffoldHeader,
  ScaffoldSection,
  ScaffoldSectionContent,
  ScaffoldSectionDescription,
  ScaffoldSectionTitle,
  StudioPageHeader,
  type PageBreadcrumbsActionsProps,
  type PageBreadcrumbsItemProps,
  type PageBreadcrumbsProps,
  type PageContainerProps,
  type PageContainerSize,
  type PageNavItemProps,
  type PageNavProps,
  type PageSectionProps,
  type PageSplitSectionProps,
  type ScaffoldContainerProps,
  type StudioPageHeaderProps,
} from './ui/PageLayout';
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
} from './ui/InnerSideMenu';
export {
  Admonition,
  AdmonitionTypeIcon,
  type AdmonitionLayout,
  type AdmonitionProps,
  type AdmonitionType,
} from './ui/Admonition';
export {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  CollapsibleCardSection,
  FormCard,
  FormCardContent,
  FormCardFooter,
  FormCardHeader,
  FormItemLayout,
  RadioGroupCard,
  RadioGroupCardItem,
  RadioGroupStacked,
  RadioGroupStackedItem,
  type CollapsibleCardSectionProps,
  type FormCardContentProps,
  type FormCardFooterProps,
  type FormCardProps,
  type FormItemLayoutMode,
  type FormItemLayoutProps,
  type RadioGroupCardItemProps,
  type RadioGroupProps,
  type RadioGroupStackedItemProps,
} from './ui/FormCard';
export {
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogSectionSeparator,
  SectionedDialog,
  SheetSection,
  SheetSeparator,
  SidePanel,
  TextConfirmDialog,
  type DialogHeaderProps,
  type DialogSize,
  type SectionedDialogProps,
  type SidePanelProps,
  type SidePanelSize,
  type TextConfirmDialogProps,
} from './ui/SectionedDialog';
export { CodeBlock, SimpleCodeBlock, type CodeBlockProps } from './ui/CodeBlock';
export { Toc, type TocItem, type TocProps } from './ui/Toc';
export { DataInput, type DataInputProps } from './ui/DataInput';
export {
  FilterBar,
  type FilterBarProps,
  type FilterBarValue,
  type FilterCondition,
  type FilterOption,
  type FilterProperty,
} from './ui/FilterBar';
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
} from './ui/TelemetryPrimitives';
export {
  EmptyStatePresentational,
  ErrorDisplay,
  type EmptyStatePresentationalProps,
  type ErrorDisplayProps,
} from './ui/StatePanels';
export {
  InfoTooltip,
  KeyboardShortcut,
  LoadingLine,
  ShadowScrollArea,
  type InfoTooltipProps,
  type KeyboardShortcutProps,
  type LoadingLineProps,
  type ShadowScrollAreaProps,
} from './ui/ChromePolish';
export {
  FeatureSelectorPopover,
  ToolbarSegment,
  type FeatureTone,
  type FeatureOption,
  type FeatureGroup,
  type FeatureSelectorPopoverProps,
} from './ui/FeatureSelectorPopover';
export { copyToClipboard, type CopyToClipboardOptions } from './ui/copyToClipboard';
export { prefersReducedMotion } from './ui/reducedMotion';
/* ── Supabase Studio / ui-patterns adaptations (Apache-2.0, see ATTRIBUTIONS.md) ── */
export { LiveButton, type LiveButtonProps } from './ui/LiveButton';
export { SkipToContent, type SkipToContentProps } from './ui/SkipToContent';
export { NoPermission, type NoPermissionProps } from './ui/NoPermission';
export { NoSearchResults, type NoSearchResultsProps } from './ui/NoSearchResults';
export { AlertError, formatAlertErrorDiagnostics, type AlertErrorProps } from './ui/AlertError';
export {
  BannerStack,
  BannerStackCard,
  BannerStackProvider,
  useBannerStack,
  type StackedBanner,
} from './ui/BannerStack';
export {
  Dropzone,
  formatDropzoneBytes,
  validateDropzoneFile,
  type DropzoneFileItem,
  type DropzoneProps,
} from './ui/Dropzone';
export { MultiSelect, type MultiSelectOption, type MultiSelectProps } from './ui/MultiSelect';
export {
  flattenTreeNodes,
  TreeView,
  type FlattenedTreeNode,
  type TreeNode,
  type TreeViewProps,
} from './ui/TreeView';
export {
  SteppedFlow,
  SteppedFlowHeader,
  type SteppedFlowFinalAction,
  type SteppedFlowProps,
  type SteppedFlowStep,
} from './ui/SteppedFlow';
export {
  buildTraceRows,
  formatTraceDuration,
  TraceWaterfall,
  type FlattenedTraceRow,
  type TraceSpan,
  type TraceSpanStatus,
  type TraceWaterfallProps,
} from './ui/TraceWaterfall';
export {
  AuditDiffViewer,
  computeSimpleLineDiff,
  formatDiffValue,
  type AuditDiffLine,
  type AuditDiffViewerProps,
  type DiffFieldEntry,
} from './ui/AuditDiffViewer';
export {
  ConfirmationModal,
  type ConfirmationModalAlert,
  type ConfirmationModalProps,
  type ConfirmationModalVariant,
} from './ui/ConfirmationModal';
export {
  DiscardChangesDialog,
  useConfirmOnClose,
  type ConfirmOnCloseModalProps,
  type DiscardChangesDialogProps,
  type UseConfirmOnCloseOptions,
  type UseConfirmOnCloseResult,
} from './ui/useConfirmOnClose';
export {
  ExpandingTextArea,
  resizeTextArea,
  type ExpandingTextAreaProps,
} from './ui/ExpandingTextArea';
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
} from './ui/InputGroup';
export {
  InputOTP,
  OTP_PATTERN_DIGITS,
  OTP_PATTERN_DIGITS_AND_CHARS,
  sanitizeOtp,
  type InputOTPHandle,
  type InputOTPProps,
} from './ui/InputOTP';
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
} from './ui/KeyValueFieldArray';
export {
  PASSWORD_STRENGTH_LABELS,
  PasswordStrengthBar,
  scorePasswordStrength,
  type PasswordStrengthBarProps,
  type PasswordStrengthResult,
  type PasswordStrengthScore,
} from './ui/PasswordStrengthBar';
export {
  ToggleGroup,
  ToggleGroupItem,
  useTabIndicator,
  type TabIndicator,
  type ToggleGroupItemProps,
  type ToggleGroupMultipleProps,
  type ToggleGroupProps,
  type ToggleGroupSingleProps,
} from './ui/ToggleGroup';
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
} from './ui/ShortcutTooltip';
export { SuccessCheck, type SuccessCheckProps } from './ui/SuccessCheck';
export {
  AnimatedCounter,
  interpolateCounter,
  type AnimatedCounterFormat,
  type AnimatedCounterProps,
} from './ui/AnimatedCounter';
export {
  CrossfadeIcon,
  type CrossfadeIconComponent,
  type CrossfadeIconProps,
  type CrossfadeIconSource,
} from './ui/CrossfadeIcon';
export {
  CopyButton,
  type CopyButtonProps,
  type CopyButtonSize,
  type CopyButtonVariant,
} from './ui/CopyButton';
export {
  StateDot,
  StatusIcon,
  type StateDotProps,
  type StateDotTone,
  type StatusIconProps,
  type StatusIconStatus,
} from './ui/StateDot';
export {
  LoadingOpacity,
  ShimmerLine,
  type LoadingOpacityProps,
  type ShimmerLineProps,
} from './ui/LoadingOpacity';
export {
  CountdownTimer,
  describeCountdown,
  formatCountdownCompact,
  getCountdownParts,
  type CountdownParts,
  type CountdownTimerLabels,
  type CountdownTimerProps,
} from './ui/CountdownTimer';
export {
  clampSparkValue,
  SparkBar,
  sparkBarTone,
  type SparkBarLabelPosition,
  type SparkBarProps,
} from './ui/SparkBar';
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
} from './ui/Table';
export {
  MultipleCodeBlock,
  type MultipleCodeBlockFile,
  type MultipleCodeBlockProps,
} from './ui/MultipleCodeBlock';
export {
  SelectionListState,
  type SelectionListStateKind,
  type SelectionListStateProps,
} from './ui/SelectionListState';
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
} from './ui/SidebarFrame';
export {
  Accordion,
  AccordionItem,
  type AccordionItemProps,
  type AccordionProps,
} from './ui/Accordion';
export { ButtonGroup, type ButtonGroupProps } from './ui/ButtonGroup';
export { DisableInteraction, type DisableInteractionProps } from './ui/DisableInteraction';
export { DocsButton, type DocsButtonProps } from './ui/DocsButton';
export {
  ExportMenu,
  rowsToCsv,
  rowsToMarkdown,
  toCsvCell,
  type ExportMenuProps,
  type ExportRow,
} from './ui/ExportMenu';
export { FilterPopover, type FilterPopoverProps } from './ui/FilterPopover';
export { FloatingPlate, type FloatingPlateProps } from './ui/FloatingPlate';
export { LoadMoreSentinel, type LoadMoreSentinelProps } from './ui/LoadMoreSentinel';
export { ProfileImage, type ProfileImageProps } from './ui/ProfileImage';
export { RawJsonView, type RawJsonViewProps } from './ui/RawJsonView';
export {
  ResourceItem,
  ResourceList,
  type ResourceAction,
  type ResourceItemProps,
  type ResourceListProps,
} from './ui/ResourceList';
export { SortDropdown, type SortDropdownOption, type SortDropdownProps } from './ui/SortDropdown';
export { TextLink, type TextLinkProps } from './ui/TextLink';
export {
  CANVAS_MARGIN,
  FIT_VIEW_DURATION_MS,
  MIN_VIEWPORT_HEIGHT,
  NODE_UI_SCALE,
  NODE_W,
  VIZ_EASE,
  VIZ_FLIP_EASE,
  vizPad,
  vizText,
} from './tokens';
export { VIZ_MORPH_MS } from './easing';
export { NODE_MAX_W, NODE_MIN_W, clampNodeWidth } from './nodeScale';
export { BOTTOM_RAIL_H, SIDEBAR_RAIL_W, SIDEBAR_W, SIDEBAR_WIDE_W } from './sidebarMetrics';
export { HANDLE_DOT_CLASS, RESIZE_HANDLE_CLASS, RESIZE_LINE_CLASS } from './canvasMetrics';
export {
  DialogChunkFallback,
  DifficultyChip,
  MlBadge,
  Pill,
  ProLockBadge,
  Tooltip,
} from './components/index';
