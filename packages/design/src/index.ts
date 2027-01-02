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
  PageSectionAside,
  PageSectionContent,
  PageSectionDescription,
  PageSectionMeta,
  PageSectionSummary,
  PageSectionTitle,
  PageSplitSection,
  StudioPageHeader,
  type PageBreadcrumbsActionsProps,
  type PageBreadcrumbsItemProps,
  type PageBreadcrumbsProps,
  type PageContainerProps,
  type PageContainerSize,
  type PageNavItemProps,
  type PageNavProps,
  type PageSplitSectionProps,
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
  HoverStack,
  type HoverStackItem,
  type HoverStackProps,
} from './ui/HoverStack.js';
export {
  DialogDiscardBar,
  DialogShortcutHint,
  DialogStepFooter,
  DialogStepTabs,
  DialogTemplateRail,
  DialogTemplateToggle,
  dialogTabPanelProps,
  FormProgressPill,
  LivePreviewBlock,
  MultiPillChoiceGroup,
  PillChoiceGroup,
  QuickFillChips,
  SyntaxClauseChip,
  useDialogSubmitShortcut,
  useDialogTabs,
  type DialogDiscardBarProps,
  type DialogShortcutHintProps,
  type DialogStepFooterProps,
  type DialogStepTabItem,
  type DialogStepTabsProps,
  type DialogStepTabsSurface,
  type DialogStepTabStatus,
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
  type UseDialogTabsOptions,
  type UseDialogTabsResult,
} from './ui/DialogStudio';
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
export { DataInput, type DataInputProps } from './ui/DataInput';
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
  ExpandingTextArea,
  resizeTextArea,
  type ExpandingTextAreaProps,
} from './ui/ExpandingTextArea';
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
  ErrorBoundary,
  type ErrorBoundaryFallback,
  type ErrorBoundaryFallbackProps,
  type ErrorBoundaryProps,
} from './ui/ErrorBoundary';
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
