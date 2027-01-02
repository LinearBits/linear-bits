// Public API report for @linearbits/sdk. Generated; do not edit by hand.
// Regenerate with: node scripts/check-linearbits-sdk-api.mjs --update

// --- addon.d.ts ---
/**
 * Add-on contract (`@linearbits/sdk/addon`): pure data, template, locale, and
 * industry-preset bundles that augment an owning platform module without
 * registering standalone routes or side effects.
 */
export type AddonKind = 'templates' | 'locale' | 'industry-preset';
export declare const ADDON_KINDS: readonly AddonKind[];
export interface AddonManifest<TPayload = unknown> {
    /** Kebab-case unique identifier (e.g. `label-templates`, `locale-egypt`, `industry-packs`). */
    readonly id: string;
    readonly kind: AddonKind;
    /** Owning platform module ID (e.g. `price-tags`, `finance`, `erp`). */
    readonly targetModule: string;
    /** Semantic version matching the package version. */
    readonly version: string;
    readonly title: string;
    readonly description?: string;
    readonly payload: TPayload;
}
export interface AddonValidationResult {
    readonly ok: boolean;
    readonly errors: readonly string[];
}
export declare function defineAddon<TPayload>(manifest: AddonManifest<TPayload>): AddonManifest<TPayload>;
export declare function validateAddon(candidate: unknown): AddonValidationResult;
export interface AddonRegistryEntry<TPayload = unknown> {
    readonly source: string;
    readonly addon: AddonManifest<TPayload>;
}
export declare function buildAddonRegistry(entries: readonly AddonRegistryEntry[]): {
    addons: AddonManifest<unknown>[];
    get: (id: string) => AddonManifest<unknown> | undefined;
    forModule: (targetModule: string) => AddonManifest<unknown>[];
    byKind: (kind: AddonKind) => AddonManifest<unknown>[];
};
//# sourceMappingURL=addon.d.ts.map

// --- components/ConfirmDialog.d.ts ---
import { type ReactNode, type RefObject } from 'react';
import { type AdmonitionType } from '@linearbits/design/ui/Admonition';
/**
 * A centred confirmation. `tone` draws the confirm button as `danger` (the
 * default) or `primary` for a step that destroys nothing. `cancelLabel`,
 * `busyLabel`, and `dir` localise it.
 */
export declare function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel, busyLabel, tone, alert, dir, busy, restoreFocusTo, onConfirm, onClose, }: {
    readonly open: boolean;
    readonly title: string;
    readonly body: string;
    readonly confirmLabel: string;
    readonly cancelLabel?: string | undefined;
    readonly busyLabel?: string | undefined;
    readonly tone?: 'danger' | 'primary' | undefined;
    /** Optional edge-to-edge Admonition band below the dialog header. */
    readonly alert?: {
        readonly type?: AdmonitionType | undefined;
        readonly title?: ReactNode;
        readonly description?: ReactNode;
    } | undefined;
    readonly dir?: 'ltr' | 'rtl' | 'auto' | undefined;
    readonly busy?: boolean;
    /** Focus lands here on close when the trigger is gone or disabled. */
    readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
    readonly onConfirm: () => void;
    readonly onClose: () => void;
}): import("react").JSX.Element;
//# sourceMappingURL=ConfirmDialog.d.ts.map

// --- components/DataTable.d.ts ---
import { type ReactNode } from 'react';
import { type SpotIllustrationName } from '@linearbits/design/ui/feedback';
export interface DataTableColumn<Row> {
    readonly key: string;
    readonly header: string;
    readonly render: (row: Row) => ReactNode;
    /** Applied to the column header and its body cells. */
    readonly className?: string | undefined;
    readonly align?: 'left' | 'right' | undefined;
    readonly sortable?: boolean | undefined;
    /** Header read by screen readers only (an actions column). */
    readonly headerHidden?: boolean | undefined;
    /** Let long cell text wrap instead of staying on one line. */
    readonly wrap?: boolean | undefined;
    /** Pin this column floating at the trailing right edge while scrolling horizontally. */
    readonly sticky?: 'right' | undefined;
}
/** Row ticks for bulk actions; keys come from `rowKey`. */
export interface DataTableSelection {
    readonly selected: ReadonlySet<string>;
    /** `range` is true for a shift-click (tick everything since the last tick). */
    readonly onToggle: (key: string, index: number, range: boolean) => void;
    readonly onToggleAll: () => void;
}
/** `field` ascending, `-field` descending. */
export type SortValue = string | undefined;
/**
 * The ERP's list table on Learn tokens: sticky header, sortable columns, row
 * activation by click or Enter, a skeleton while loading, optional persistent
 * column hide/show picker, and a designed SVG empty state.
 * `sortClearable` lets a third click on the sorted column clear the sort.
 */
export declare function DataTable<Row>({ label, columns, rows, rowKey, loading, empty, sort, onSort, onRowActivate, failed, footer, selection, activeKey, sortClearable, hideableColumns, persistKey, }: {
    readonly label: string;
    readonly columns: readonly DataTableColumn<Row>[];
    readonly rows: readonly Row[];
    readonly rowKey: (row: Row, index: number) => string;
    readonly loading?: boolean;
    readonly empty: {
        readonly icon?: ReactNode;
        readonly illustration?: SpotIllustrationName | undefined;
        readonly title: string;
        readonly hint?: string;
        readonly action?: ReactNode;
    };
    readonly sort?: SortValue;
    readonly onSort?: ((next: SortValue) => void) | undefined;
    readonly onRowActivate?: ((row: Row) => void) | undefined;
    /** A load error is showing above the table: no "nothing here" claim. */
    readonly failed?: boolean;
    /** Totals row(s), rendered as the table's `<tfoot>`. */
    readonly footer?: ReactNode;
    /** A tick column for bulk actions. */
    readonly selection?: DataTableSelection | undefined;
    /** The keyboard cursor's row (`j` / `k`), highlighted and scrolled into view. */
    readonly activeKey?: string | null | undefined;
    /** Ascending, descending, then unsorted (`onSort(undefined)`) on the same column. */
    readonly sortClearable?: boolean | undefined;
    /** Show an inline header popover to hide/show individual columns. */
    readonly hideableColumns?: boolean | undefined;
    /** Persist hidden columns under `lb:dt-cols:<persistKey>`. */
    readonly persistKey?: string | undefined;
}): import("react").JSX.Element;
//# sourceMappingURL=DataTable.d.ts.map

// --- components/EntityFormSheet.d.ts ---
import { type RefObject } from 'react';
import type { EntityApi, PlatformHost } from '../host';
import type { EntityRecord, EntitySurface } from '../module';
import { type SdkRowInputProps } from './EntityRowsField';
export declare function SdkFieldInput({ host, field, value, onChange, disabled, 'aria-describedby': describedBy, 'aria-invalid': invalid, 'aria-required': ariaRequired, nested, }: SdkRowInputProps & {
    readonly host: PlatformHost | null;
    readonly nested?: boolean;
}): import("react").JSX.Element;
export declare function EntityFormSheet<R extends EntityRecord>({ mode, surface, record, api, host, restoreFocusTo, onClose, onSaved, onError, }: {
    readonly mode: 'create' | 'edit';
    readonly surface: EntitySurface;
    readonly record?: R | undefined;
    readonly api: EntityApi<R>;
    readonly host: PlatformHost | null;
    readonly restoreFocusTo?: RefObject<HTMLButtonElement | null> | undefined;
    readonly onClose: () => void;
    readonly onSaved: (record: R, verb: 'created' | 'updated') => void;
    readonly onError: (message: string) => void;
}): import("react").JSX.Element;
//# sourceMappingURL=EntityFormSheet.d.ts.map

// --- components/EntityRefPicker.d.ts ---
import type { PlatformHost } from '../host';
import type { EntityField, EntityRecord } from '../module';
export interface EntityRefPickerProps {
    readonly host: PlatformHost;
    readonly entity: string;
    readonly filter?: Readonly<Record<string, string | number | boolean>> | undefined;
    readonly value: string;
    readonly onChange: (id: string) => void;
    readonly name: string;
    readonly label?: string | undefined;
    readonly required?: boolean | undefined;
    readonly disabled?: boolean | undefined;
    readonly placeholder?: string | undefined;
    readonly 'aria-describedby'?: string | undefined;
    readonly 'aria-invalid'?: boolean | undefined;
    readonly 'aria-required'?: boolean | undefined;
}
/**
 * Searchable combobox picking a record of `entity` via `host.entityApi(entity)`,
 * narrowed by `filter` (`EntityField.refFilter`) when declared.
 */
export declare function EntityRefPicker({ host, entity, filter, value, onChange, name, label, required, disabled, placeholder, 'aria-describedby': describedBy, 'aria-invalid': invalid, 'aria-required': ariaRequired, }: EntityRefPickerProps): import("react").JSX.Element;
/**
 * Resolves human labels for all referenced record IDs across `records` (including
 * `ref` sub-fields inside `rows` fields) using `host.entityApi(refEntity)`.
 */
export declare function useSdkRefLabels(host: PlatformHost | null, fields: readonly EntityField[], records: readonly EntityRecord[]): ReadonlyMap<string, string>;
//# sourceMappingURL=EntityRefPicker.d.ts.map

// --- components/EntityRowsField.d.ts ---
import { type ComponentType, type ReactNode } from 'react';
import type { EntityField, EntityRecord } from '../module';
export interface SdkRowInputProps {
    readonly field: EntityField;
    readonly value: string | boolean;
    readonly onChange: (value: string | boolean) => void;
    readonly disabled?: boolean | undefined;
    readonly 'aria-describedby'?: string | undefined;
    readonly 'aria-invalid'?: boolean | undefined;
    readonly 'aria-required'?: boolean | undefined;
}
/** Structured list-of-objects editor for `json` fields declaring `EntityField.rows`. */
export declare function EntityRowsField({ field, value, onChange, Input, disabled, hint, error, }: {
    readonly field: EntityField;
    readonly value: string;
    readonly onChange: (value: string) => void;
    readonly Input: ComponentType<SdkRowInputProps>;
    readonly disabled?: boolean | undefined;
    readonly hint?: string | undefined;
    readonly error?: string | undefined;
}): import("react").JSX.Element | null;
/** Compact read-only table rendering a `rows` field inside detail views. */
export declare function EntityRowsTable({ field, value, renderSub, formatSub, }: {
    readonly field: EntityField;
    readonly value: unknown;
    readonly renderSub: (sub: EntityField, row: EntityRecord) => ReactNode;
    readonly formatSub: (sub: EntityField, row: EntityRecord) => string;
}): import("react").JSX.Element;
//# sourceMappingURL=EntityRowsField.d.ts.map

// --- components/EntityTablePage.d.ts ---
import { type ReactNode } from 'react';
import { type EntityApi, type NotifyTone } from '../host';
import type { EntityRecord, EntitySurface } from '../module';
import type { EntityActionContext } from '../module';
export interface EntityTablePageProps<R extends EntityRecord = EntityRecord> {
    /** Declarative surface metadata created via `defineEntitySurface(...)`. */
    readonly surface: EntitySurface;
    /** Optional entity client; defaults to `host.entityApi(surface.entity)`. */
    readonly api?: EntityApi<R> | undefined;
    /** Optional permission predicate (`resource:action`); defaults to `host.can` or allow-all. */
    readonly can?: ((permission: string) => boolean) | undefined;
    /** Optional notification callback; falls back to `host.notify` or ToastProvider. */
    readonly onNotify?: ((message: string, tone?: NotifyTone) => void) | undefined;
    /** Initial rows per page (default 15). */
    readonly pageSize?: number | undefined;
    /** Optional extra buttons rendered alongside Export in the page header. */
    readonly headerActions?: ReactNode;
    /** Override row click behavior instead of opening the built-in detail sheet. */
    readonly onOpenRecord?: ((record: R) => void) | undefined;
    /** Override "+ New" action instead of opening the built-in create sheet. */
    readonly onCreateRecord?: (() => void) | undefined;
    /** Who is acting, for the surface actions' `when`. */
    readonly actionContext?: Omit<EntityActionContext, 'now'> | undefined;
}
/**
 * Ready-made CRUD list + search + filter + sortable table + detail/edit Sheet
 * driven solely by `EntitySurface` and `EntityApi`. Works out-of-the-box with
 * `host.entityApi`, `createStateEntityApi`, or `createRestEntityApi`.
 */
export declare function EntityTablePage<R extends EntityRecord = EntityRecord>({ surface, api, can, onNotify, pageSize, headerActions, onOpenRecord, onCreateRecord, actionContext, }: EntityTablePageProps<R>): import("react").JSX.Element;
//# sourceMappingURL=EntityTablePage.d.ts.map

// --- components/Overlay.d.ts ---
import { type ReactNode, type RefObject } from 'react';
/**
 * Right-hand side sheet (record detail, create / edit forms) and the centred
 * confirm dialog. Both trap focus, close on Escape, and restore focus to the
 * trigger — Learn's dialog behaviour, drawn in ERP proportions. When the
 * trigger is removed or disabled by what the dialog did, focus goes to
 * `restoreFocusTo` instead of the page body.
 */
export declare function Overlay({ open, onClose, labelledBy, describedBy, className, role, dir, restoreFocusTo, children, }: {
    readonly open: boolean;
    readonly onClose: () => void;
    readonly labelledBy: string;
    readonly describedBy?: string | undefined;
    readonly className: string;
    readonly role?: 'dialog' | 'alertdialog';
    readonly dir?: 'ltr' | 'rtl' | 'auto' | undefined;
    readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
    readonly children: ReactNode;
}): import("react").ReactPortal | null;
//# sourceMappingURL=Overlay.d.ts.map

// --- components/RecordReview.d.ts ---
import { type KeyboardEvent, type ReactNode, type RefObject } from 'react';
export declare function moveReviewFocus(event: KeyboardEvent<HTMLButtonElement>): void;
export declare function RecordInspector({ docked, trigger, record, title, subtitle, onClose, children, footer, }: {
    readonly docked: boolean;
    readonly trigger: RefObject<HTMLButtonElement | null>;
    readonly record: object;
    readonly title: string;
    readonly subtitle: string;
    readonly onClose: () => void;
    readonly children: ReactNode;
    readonly footer: ReactNode;
}): import("react").JSX.Element;
//# sourceMappingURL=RecordReview.d.ts.map

// --- components/SdkFieldInput.d.ts ---
import type { PlatformHost } from '../host';
import type { EntityField } from '../module';
import { type SdkRowInputProps } from './EntityRowsField';
export declare function fieldClauseChip(field: EntityField): import("react").JSX.Element | undefined;
export declare function fieldQuickFill(field: EntityField, value: string | boolean, onChange: (next: string | boolean) => void, disabled: boolean): import("react").JSX.Element | undefined;
export declare function pillEnumOptions(field: EntityField, value: string | boolean): import("..").EntityFieldOption[] | null;
export declare function SdkFieldInputInner({ host, field, value, onChange, disabled, id, 'aria-describedby': describedBy, 'aria-invalid': invalid, 'aria-required': ariaRequired, nested, }: SdkRowInputProps & {
    readonly host: PlatformHost | null;
    readonly id?: string | undefined;
    readonly nested?: boolean;
}): import("react").JSX.Element;
//# sourceMappingURL=SdkFieldInput.d.ts.map

// --- components/Sheet.d.ts ---
import { type ReactNode, type RefObject } from 'react';
import { type BtnSize } from '@linearbits/design/ui/formControls';
export { ConfirmDialog } from './ConfirmDialog';
/**
 * The Cancel button of a `Sheet`: it closes the way Escape does, so a `dirty`
 * sheet asks first and a `busy` one stays open. `onLeave` runs in place of
 * closing, for a Back button that drops the form but keeps the sheet.
 */
export declare function SheetCancel({ size, onLeave, children, }: {
    readonly size?: BtnSize | undefined;
    readonly onLeave?: (() => void) | undefined;
    readonly children?: ReactNode;
}): import("react").JSX.Element;
export type SheetSize = 'md' | 'lg' | 'xl';
/**
 * A side panel. Give it `dirty` when it holds a form: Escape, the backdrop, the
 * close icon and `SheetCancel` then ask before the edits are dropped. `busy`
 * keeps it open while a save runs.
 */
export declare function Sheet({ open, onClose, title, subtitle, leading, headerActions, tabs, scrollResetKey, footer, shortcutHint, size, sideRail, sideRailOpen: controlledRailOpen, defaultSideRailOpen, onSideRailOpenChange, sideRailToggleLabel, sideRailCount, sideRailPersistKey, onSubmitShortcut, loading, dirty, discardBody, busy, restoreFocusTo, children, }: {
    readonly open: boolean;
    readonly onClose: () => void;
    readonly title: string;
    readonly subtitle?: string | undefined;
    readonly leading?: ReactNode;
    readonly headerActions?: ReactNode;
    /** Optional flush tab bar rendered sticky directly below the header (e.g. `DialogStepTabs`). */
    readonly tabs?: ReactNode;
    /** Changing this value scrolls the sheet body back to the top (e.g. active tab id). */
    readonly scrollResetKey?: unknown;
    readonly footer?: ReactNode;
    readonly shortcutHint?: ReactNode;
    /** Base panel width preset (`md` = 34rem, `lg` = 52rem, `xl` = 62rem). */
    readonly size?: SheetSize | undefined;
    /** Optional collapsible side-by-side rail (e.g. searchable `DialogTemplateRail`). */
    readonly sideRail?: ReactNode;
    readonly sideRailOpen?: boolean | undefined;
    readonly defaultSideRailOpen?: boolean | undefined;
    readonly onSideRailOpenChange?: ((open: boolean) => void) | undefined;
    readonly sideRailToggleLabel?: string | undefined;
    readonly sideRailCount?: number | undefined;
    readonly sideRailPersistKey?: string | undefined;
    /** Triggered by `⌘/Ctrl+Enter` or `⌘/Ctrl+S` (IME-safe). */
    readonly onSubmitShortcut?: (() => void) | undefined;
    /** Subtle top-edge progress bar while saving or refreshing panel content. */
    readonly loading?: boolean | undefined;
    /** The form inside has edits that are not saved. */
    readonly dirty?: boolean | undefined;
    /** What the "Discard changes?" question says is lost. */
    readonly discardBody?: string | undefined;
    /** A save is running: closing waits for it. */
    readonly busy?: boolean | undefined;
    /** Focus lands here on close when the trigger is gone or disabled. */
    readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
    readonly children: ReactNode;
}): import("react").JSX.Element;
//# sourceMappingURL=Sheet.d.ts.map

// --- components/entityFormSections.d.ts ---
import type { DialogStepTabItem } from '@linearbits/design/ui/DialogStudioTabs';
import type { EntityField } from '../module';
export interface SdkFormSection {
    readonly id: string;
    readonly label: string;
    readonly fields: readonly EntityField[];
}
export declare function isSdkFieldFilled(field: EntityField, value: string | boolean | undefined): boolean;
export declare function buildSdkFormSections(editableFields: readonly EntityField[]): readonly SdkFormSection[];
export declare function summarizeSdkFormSections(sections: readonly SdkFormSection[], draft: Readonly<Record<string, string | boolean>>, errors: Readonly<Record<string, string>>): readonly DialogStepTabItem<string>[];
//# sourceMappingURL=entityFormSections.d.ts.map

// --- components/entityRows.d.ts ---
import type { EntityField, EntityRecord, EntityRowField, EntityRows } from '../module';
export type RowDraft = Readonly<Record<string, unknown>>;
export interface RowProblems {
    readonly fields: Readonly<Record<string, string>>;
    readonly row: string | null;
}
export interface RowsCheck {
    readonly rows: readonly (RowProblems | null)[];
    readonly list: string | null;
    readonly message: string | null;
    readonly value: readonly unknown[] | null;
}
export declare function rowsSpec(field: EntityField): EntityRows | null;
export declare function rowsNoun(spec: EntityRows, plural?: boolean): string;
export declare function rowName(spec: EntityRows, index: number): string;
export declare function storedItems(value: unknown): readonly unknown[];
export declare function rowFromItem(spec: EntityRows, item: unknown): RowDraft;
export declare function blankRow(spec: EntityRows): RowDraft;
export declare function rowsFromValue(field: EntityField, value: unknown): readonly RowDraft[];
export declare function rowsDraftText(field: EntityField, value: unknown): string;
export declare function parseRowsDraft(text: string): readonly RowDraft[];
export declare function visibleRowFields(spec: EntityRows, row: RowDraft): readonly EntityRowField[];
export declare function checkRows(field: EntityField, rows: readonly RowDraft[]): RowsCheck;
/** Human-readable label for a referenced record. */
export declare function pickRecordLabel(record: EntityRecord): string;
export declare function formatRowsPlainText(field: EntityField, value: unknown, formatSub: (sub: EntityField, row: EntityRecord) => string): string;
//# sourceMappingURL=entityRows.d.ts.map

// --- components/entityTableDialogs.d.ts ---
import type { RefObject } from 'react';
import type { EntityApi, NotifyTone, PlatformHost } from '../host';
import type { EntityAction, EntityRecord, EntitySurface } from '../module';
export declare function EntityRecordFieldsGrid<R extends EntityRecord>({ surface, record, refLabels, }: {
    readonly surface: EntitySurface;
    readonly record: R;
    readonly refLabels: ReadonlyMap<string, string>;
}): import("react").JSX.Element;
export interface EntityTableDialogsProps<R extends EntityRecord> {
    readonly surface: EntitySurface;
    readonly sheet: {
        readonly kind: 'closed';
    } | {
        readonly kind: 'detail';
        readonly record: R;
    } | {
        readonly kind: 'create';
    } | {
        readonly kind: 'edit';
        readonly record: R;
    };
    readonly effectiveApi: EntityApi<R> | undefined;
    readonly host: PlatformHost | null;
    readonly newButtonRef: RefObject<HTMLButtonElement | null>;
    readonly deleteTarget: R | null;
    readonly deleting: boolean;
    readonly pendingAction: {
        readonly action: EntityAction;
        readonly record: R;
    } | null;
    readonly actionBusy: boolean;
    readonly recordLabel: (record: R) => string;
    readonly notify: (message: string, tone?: NotifyTone) => void;
    readonly onCloseSheet: () => void;
    readonly onSaved: (saved: R, verb: string) => void;
    readonly onConfirmDelete: () => void;
    readonly onCloseDelete: () => void;
    readonly onConfirmAction: () => void;
    readonly onCloseAction: () => void;
}
export declare function EntityTableDialogs<R extends EntityRecord>({ surface, sheet, effectiveApi, host, newButtonRef, deleteTarget, deleting, pendingAction, actionBusy, recordLabel, notify, onCloseSheet, onSaved, onConfirmDelete, onCloseDelete, onConfirmAction, onCloseAction, }: EntityTableDialogsProps<R>): import("react").JSX.Element;
//# sourceMappingURL=entityTableDialogs.d.ts.map

// --- components/entityTableHelpers.d.ts ---
import type { ReactNode } from 'react';
import type { EntityField, EntityRecord, EntitySurface } from '../module';
export declare function downloadCsv(filename: string, fields: readonly EntityField[], rows: readonly EntityRecord[], refLabels?: ReadonlyMap<string, string>): void;
export declare function formatPlainValue(field: EntityField, record: EntityRecord, refLabels?: ReadonlyMap<string, string>): string;
export declare function renderFieldCell(field: EntityField, record: EntityRecord, refLabels?: ReadonlyMap<string, string>, mode?: 'cell' | 'detail'): ReactNode;
export declare function buildInitialDraft(surface: EntitySurface, mode: 'create' | 'edit', record?: EntityRecord): Record<string, string | boolean>;
export declare function parseFieldPayload(fields: readonly EntityField[], draft: Readonly<Record<string, string | boolean>>, mode: 'create' | 'edit', currentStatus: string): {
    values: Record<string, unknown>;
    errors: Record<string, string>;
};
export declare function isRecordLocked(surface: EntitySurface, record: EntityRecord): boolean;
export declare function canEditRecord(surface: EntitySurface, record: EntityRecord, canPerm: (p: string) => boolean): boolean;
export declare function canDeleteRecord(surface: EntitySurface, record: EntityRecord, canPerm: (p: string) => boolean): boolean;
//# sourceMappingURL=entityTableHelpers.d.ts.map

// --- components/page/HubParts.d.ts ---
import { type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { type LucideIcon } from 'lucide-react';
import type { ModuleHue } from '../../hues';
import { type FocusTarget } from './focusRescue';
/**
 * Small pieces the hub and report screens share: the KPI row, a door to
 * another screen, a load failure with retry, a filtered-empty state, and a
 * search box.
 */
/**
 * The headline tiles on top of a hub or report (`StatTile` children). The
 * viewer can hide every summary row from the view options (Shift K); a hidden
 * row leaves a one-line way to bring them back.
 */
export declare function KpiRow({ label, children, className, busy, live, essential, id, ref, }: {
    readonly label: string;
    readonly children: ReactNode;
    readonly className?: string | undefined;
    /** The figures are being fetched again (aria-busy). */
    readonly busy?: boolean | undefined;
    /** Announce changes politely (a live preview row). */
    readonly live?: boolean | undefined;
    /** The figures are the screen's content (an end-of-day report): the summary-tiles toggle leaves them. */
    readonly essential?: boolean | undefined;
    readonly id?: string | undefined;
    /**
     * The row (`tabIndex={-1}`, with the focus ring), so a page can move focus
     * onto the figures after an action.
     */
    readonly ref?: Ref<HTMLDListElement> | undefined;
}): import("react").JSX.Element;
/** A card linking to another screen: hued icon, title, one line of context. */
export declare function HubLink({ to, icon: Icon, title, hint, meta, hue, }: {
    readonly to: string;
    readonly icon: LucideIcon;
    readonly title: string;
    readonly hint?: string | undefined;
    /** A short figure on the right (a count). */
    readonly meta?: string | undefined;
    readonly hue?: ModuleHue | undefined;
}): import("react").JSX.Element;
/**
 * A screen or panel that could not load, with a way to try again. `bare`
 * drops the frame inside a section body or inspector; `quiet` makes it a
 * status instead of an alert (not announced on arrival), for a panel whose
 * page already raised the same failure. Leave out `onRetry` when another card
 * on the page already retries the same read, so one failure shows one retry.
 */
export declare function LoadFailed({ title, error, hint, onRetry, retryLabel, action, bare, quiet, className, }: {
    readonly title: string;
    readonly error?: string | null | undefined;
    /** Shown when there is no error message (a render failure, reassurance). */
    readonly hint?: string | undefined;
    readonly onRetry?: (() => void) | undefined;
    readonly retryLabel?: string | undefined;
    /** A second way out beside the retry ("Back to workflows"). */
    readonly action?: ReactNode;
    readonly bare?: boolean | undefined;
    readonly quiet?: boolean | undefined;
    readonly className?: string | undefined;
}): import("react").JSX.Element;
interface NoMatchesOptions {
    /** The search text, quoted in the title when there is one. */
    readonly query?: string | undefined;
    /** Clears the search and every filter. */
    readonly onClear: () => void;
    readonly clearLabel?: string | undefined;
    /** Replaces "No matches" / "No matches for “q”" (a filter-specific or translated title). */
    readonly title?: string | undefined;
    /** Replaces "Try fewer filters or a different search." */
    readonly hint?: string | undefined;
    /** Replaces the crossed-out search icon. */
    readonly icon?: ReactNode;
    /** A second way out beside Clear ("Ask a question", "Show all services"). */
    readonly action?: ReactNode;
    /**
     * Where focus goes once Clear has removed this block: an element, a ref, a
     * function, or a CSS selector (looked up nearest first). By default the
     * nearest search box that remains, else the nearest section heading, else
     * the first control around the block (the first row now shown).
     */
    readonly focusAfterClear?: FocusTarget | string;
}
/**
 * The filtered-empty state as `DataTable`'s `empty` prop: "No matches" with a
 * way to clear the search and filters. The first-run empty state (nothing
 * created yet, with its create action) is a different message.
 */
export declare function noMatchesEmpty({ query, onClear, clearLabel, title, hint, icon, action, focusAfterClear, }: NoMatchesOptions): {
    readonly icon: ReactNode;
    readonly title: string;
    readonly hint: string;
    readonly action: ReactNode;
};
/**
 * A search or filter that left nothing to show, with a way back ("Clear
 * filters"). Announces its title politely through `announce()` when it
 * appears and when the query changes. A list that already keeps a live
 * result count uses `noMatchesEmpty` instead, so the outcome is not read
 * twice. `bare` drops the frame inside a section body.
 */
export declare function NoMatches({ bare, className, ...options }: NoMatchesOptions & {
    readonly bare?: boolean | undefined;
    readonly className?: string | undefined;
}): import("react").JSX.Element;
type SearchInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange' | 'type' | 'className' | 'size' | 'placeholder' | 'aria-label' | 'children' | 'dangerouslySetInnerHTML'>;
/**
 * A search input with its icon and an accessible name. `slashFocus` makes `/`
 * jump to it from anywhere on the page (one per page: the main search). Other
 * input attributes pass through (an id, `onKeyDown`, combobox ARIA, `data-*`).
 * Off paper, except inside an `PageToolbar print="params"`, where a box with
 * text prints as a report parameter: `Label: “text”` (`printLabel` replaces
 * the label there).
 */
export declare function SearchField({ value, onChange, label, placeholder, className, inputRef, slashFocus, size, onClear, clearLabel, printLabel, ...inputProps }: SearchInputProps & {
    readonly value: string;
    readonly onChange: (value: string) => void;
    readonly label: string;
    readonly placeholder?: string | undefined;
    readonly className?: string | undefined;
    readonly inputRef?: Ref<HTMLInputElement> | undefined;
    readonly slashFocus?: boolean | undefined;
    /** `lg` for a hero search at the top of a help or catalogue screen. */
    readonly size?: 'md' | 'lg' | undefined;
    /** Shows a clear button while there is text. */
    readonly onClear?: (() => void) | undefined;
    readonly clearLabel?: string | undefined;
    /** Names the search on paper ("Search"), where the label would read awkwardly. */
    readonly printLabel?: string | undefined;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=HubParts.d.ts.map

// --- components/page/PageFrame.d.ts ---
import { type PageSectionProps } from './PageKitSection';
import { type PageFrameProps } from './pagePrefs';
/**
 * The frame a module screen draws itself in: one header (module tile, title,
 * lede, actions) over a body. Inside a host that supplies its own frame (the
 * ERP shell adds breadcrumbs, density, view options and pinning) that frame is
 * drawn instead.
 */
export declare function PageFrame(props: PageFrameProps): import("react").JSX.Element;
/**
 * A titled panel inside a page body. A titled panel folds away like a
 * `PageSection` (remembered per screen); pass `collapsible={false}` to keep it open.
 */
export declare function PagePanel({ title, collapsible, ...rest }: Omit<PageSectionProps, 'title'> & {
    readonly title?: string | undefined;
}): import("react").JSX.Element;
//# sourceMappingURL=PageFrame.d.ts.map

// --- components/page/PageKitControls.d.ts ---
import { type ReactNode, type Ref } from 'react';
import { type LucideIcon } from 'lucide-react';
import type { DataAttributes } from './PageKitSection';
export interface ViewToggleOption<T extends string> {
    readonly value: T;
    readonly label: string;
    readonly icon: LucideIcon;
}
/** Icon segments for switching a screen's view (list, grid, board…). */
export declare function ViewToggle<T extends string>({ label, options, value, onChange, className, }: {
    readonly label: string;
    readonly options: readonly ViewToggleOption<T>[];
    readonly value: T;
    readonly onChange: (value: T) => void;
    readonly className?: string | undefined;
}): import("react").JSX.Element;
/**
 * An on/off switch with its label (and an optional hint) beside it. Clicking
 * the label toggles it too. Without a hint the label and switch sit on one
 * centred line, ready for toolbars and section actions.
 */
export declare function ToggleSwitch({ checked, onChange, label, hint, disabled, busy, accessibleLabel, className, id, ref, ...dataAttributes }: DataAttributes & {
    readonly checked: boolean;
    readonly onChange: (checked: boolean) => void;
    readonly label: ReactNode;
    readonly hint?: ReactNode;
    readonly disabled?: boolean | undefined;
    /** The change is being saved: the switch waits (aria-busy) and ignores clicks. */
    readonly busy?: boolean | undefined;
    /** The accessible name when the visible label carries extras (a "Beta" chip). */
    readonly accessibleLabel?: string | undefined;
    readonly className?: string | undefined;
    /** DOM id of the switch button. */
    readonly id?: string | undefined;
    /** The switch button, to hand focus back to it after an action. */
    readonly ref?: Ref<HTMLButtonElement> | undefined;
}): import("react").JSX.Element;
/**
 * A main area with an inspector beside it on wide screens (below it on narrow
 * ones). The viewer can hide the inspector; the choice is kept per screen.
 */
export declare function SplitView({ children, inspector, inspectorTitle, inspectorWhat, inspectorActions, prefKey, scope, open: controlledOpen, onOpenChange, defaultOpen, width, closeOnEscape, inspectorResetKeys, inspectorPrint, className, }: {
    readonly children: ReactNode;
    readonly inspector: ReactNode;
    readonly inspectorTitle: string;
    /**
     * Names the inspector inside a sentence ("the preview"), for its failure
     * card "Could not show the preview."; without it the card reads
     * "<inspectorTitle> could not be shown."
     */
    readonly inspectorWhat?: string | undefined;
    /** Controls beside the hide button in the inspector header. */
    readonly inspectorActions?: ReactNode;
    readonly prefKey?: string | undefined;
    /** Shares the open state across screens (see `useScreenPref`). */
    readonly scope?: string | undefined;
    /** Controls the inspector from outside (a URL flag) instead of the remembered preference. */
    readonly open?: boolean | undefined;
    readonly onOpenChange?: ((open: boolean) => void) | undefined;
    readonly defaultOpen?: boolean | undefined;
    /** Inspector width on wide screens (any CSS length). */
    readonly width?: string | undefined;
    /**
     * Escape hides the open inspector while focus is inside it or on no control
     * (never while typing, behind a dialog, or from the main area).
     */
    readonly closeOnEscape?: boolean | undefined;
    /** Retries a failed inspector when any of these changes (the selected record or day). */
    readonly inspectorResetKeys?: readonly unknown[] | undefined;
    /** `hide` keeps a screen-only inspector (a lookup, an index) off paper; the main area takes the width. */
    readonly inspectorPrint?: 'show' | 'hide' | undefined;
    readonly className?: string | undefined;
}): import("react").JSX.Element;
//# sourceMappingURL=PageKitControls.d.ts.map

// --- components/page/PageKitLayout.d.ts ---
import { type ComponentProps, type FormHTMLAttributes, type HTMLAttributes, type ReactNode, type Ref } from 'react';
import { EmptyState } from './base';
export interface PageToolbarProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'aria-label'> {
    readonly label: string;
    readonly start?: ReactNode;
    readonly end?: ReactNode;
    readonly children?: ReactNode;
    /**
     * Floats the bar over the scrolling page body: at the top (`true`), at the
     * bottom for a form's save bar (`'bottom'`), or below the page's top-sticky
     * bar for a bar nested in a section (`'below'`, which adds no offset of its own).
     */
    readonly sticky?: boolean | 'bottom' | 'below' | undefined;
    /** Sticks only on wide screens, where a wrapped bar would not eat a phone's height. */
    readonly stickyFrom?: 'lg' | undefined;
    /** `end` lines controls up on their bottom edge, for rows that mix labelled fields with buttons. */
    readonly align?: 'center' | 'end' | undefined;
    /**
     * On paper: `'params'` prints the bar's report parameters (field values, the
     * chosen segment, switch states, and a `SearchField` with text as
     * `Label: “text”`; buttons and empty searches stay off), `'hide'` drops it.
     * By default only a bar holding labelled `Field`s prints.
     */
    readonly print?: 'params' | 'hide' | undefined;
    readonly className?: string | undefined;
}
/**
 * One aligned row of controls: search and filters at the start, view toggles
 * and actions pinned to the end; it wraps cleanly on narrow screens.
 */
export declare function PageToolbar({ label, start, end, children, sticky, stickyFrom, align, print, className, ...rest }: PageToolbarProps): import("react").JSX.Element;
export interface PageGridProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
    /** Narrowest a column may get (any CSS length). */
    readonly min?: string | undefined;
    readonly as?: 'div' | 'ul' | 'ol' | 'dl' | 'nav' | undefined;
    /** Stretch a short row of cards across the width instead of leaving empty columns. */
    readonly fit?: boolean | undefined;
    /** `start` keeps each card its own height (a folded section beside an open one). */
    readonly align?: 'stretch' | 'start' | undefined;
    readonly children: ReactNode;
    readonly label?: string | undefined;
    readonly ref?: Ref<HTMLElement> | undefined;
}
/** A responsive card grid whose columns fit `min` and whose gaps follow the density. */
export declare function PageGrid({ min, as: Tag, fit, align, children, className, label, style, role, ref, ...rest }: PageGridProps): import("react").JSX.Element;
export interface PageStackProps extends Omit<HTMLAttributes<HTMLElement>, 'children'>, Pick<FormHTMLAttributes<HTMLFormElement>, 'action' | 'method' | 'noValidate' | 'autoComplete' | 'encType' | 'target' | 'name'> {
    readonly children: ReactNode;
    /** Uses the smaller item gap instead of the section gap. */
    readonly tight?: boolean | undefined;
    /**
     * `section` for a named region (pass `aria-labelledby`), `article` for a
     * document (a payslip), `ul`/`ol` for a list, `dl` for facts, `form` for a
     * form (its attributes and `onSubmit` pass through).
     */
    readonly as?: 'div' | 'section' | 'article' | 'ul' | 'ol' | 'dl' | 'form' | undefined;
    readonly ref?: Ref<HTMLElement> | undefined;
}
/** A vertical stack with the density's section rhythm between its children. */
export declare function PageStack({ children, className, tight, as: Tag, role, ref, ...rest }: PageStackProps): import("react").JSX.Element;
export interface PageColumnsProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
    readonly cols?: 2 | 3 | 4 | undefined;
    readonly template?: string | undefined;
    readonly align?: 'start' | 'stretch' | undefined;
    /**
     * The width the columns start at: `lg` (default), `sm` or `md` for short
     * side-by-side pairs, `xl` for a pair that shares the row with an inspector.
     */
    readonly from?: 'sm' | 'md' | 'lg' | 'xl' | undefined;
    /** `ol`/`ul` for a list of steps or cards (list semantics kept). */
    readonly as?: 'div' | 'ol' | 'ul' | undefined;
    readonly children: ReactNode;
}
/**
 * Side-by-side sections: one column on narrow screens, `cols` from `lg`, with
 * the section gap. `template` sets uneven tracks (`'2fr 1fr'`) instead.
 */
export declare function PageColumns({ cols, template, align, from, as: Tag, children, className, style, role, ...rest }: PageColumnsProps): import("react").JSX.Element;
/**
 * A first-run or cleared view drawn as a dashed panel around `EmptyState`, for
 * a page or section body that has nothing to show yet.
 */
export declare function PageEmpty({ className, ...empty }: ComponentProps<typeof EmptyState>): import("react").JSX.Element;
//# sourceMappingURL=PageKitLayout.d.ts.map

// --- components/page/PageKitSection.d.ts ---
import { type ReactNode } from 'react';
import { type LucideIcon } from 'lucide-react';
import type { ModuleHue } from '../../hues';
/** A folding section on the page and whether it starts folded. */
export interface RegisteredSection {
    readonly id: string;
    readonly defaultCollapsed: boolean;
    /** Folds a section that keeps its state locally (`remember={false}`) instead of in the prefs. */
    readonly setFolded?: ((folded: boolean) => void) | undefined;
}
export interface SectionRegistry {
    readonly register: (id: string, defaultCollapsed: boolean, setFolded?: (folded: boolean) => void) => () => void;
    readonly subscribe: (listener: () => void) => () => void;
    readonly snapshot: () => readonly RegisteredSection[];
}
export declare function createSectionRegistry(): SectionRegistry;
/** The stored value that shows `id` open (`folded` false) or folded, given its default. */
export declare function sectionFoldValue(section: RegisteredSection, folded: boolean): boolean | undefined;
export declare const SectionRegistryProvider: import("react").Provider<SectionRegistry | null>;
/** The folding sections on the current page. */
export declare function useRegisteredSections(registry: SectionRegistry | null): readonly RegisteredSection[];
/** The screen-pref key a section's folded state is stored under. */
export declare function sectionPrefKey(id: string): string;
/** `data-*` attributes a kit block passes to its outer element (`data-print="hide"`). */
export type DataAttributes = {
    readonly [attribute: `data-${string}`]: string | number | boolean | undefined;
};
/**
 * The id a titled section remembers its fold under ("Open invoices" →
 * "open-invoices"), for `useExpandSection` when only the title is known.
 */
export declare function sectionIdFrom(title: string): string;
export interface PageSectionProps extends DataAttributes {
    /** Stable id for remembering the folded state; derived from `title` when omitted. */
    readonly id?: string | undefined;
    readonly title?: ReactNode;
    readonly description?: ReactNode;
    readonly icon?: LucideIcon | undefined;
    /** A live figure beside the title (records in the section). */
    readonly count?: number | undefined;
    readonly actions?: ReactNode;
    readonly children: ReactNode;
    /** Folding is on whenever there is a title, unless turned off here. */
    readonly collapsible?: boolean | undefined;
    readonly defaultCollapsed?: boolean | undefined;
    /** Pads the body with the density's panel padding. */
    readonly padded?: boolean | undefined;
    readonly className?: string | undefined;
    readonly bodyClassName?: string | undefined;
    /** Heading level for the title (default 2). */
    readonly level?: 2 | 3 | undefined;
    /** DOM id on the `<section>` (an in-page anchor); `id` is only the preference key. */
    readonly domId?: string | undefined;
    /** A named page region (landmark) — for a screen's main work areas, not every card. */
    readonly landmark?: boolean | undefined;
    /** Gives the section its own hue (`data-erp-hue`) instead of the screen's. */
    readonly hue?: ModuleHue | undefined;
    /** No frame of its own: blocks stacked inside an inspector or another panel, a rule between them. */
    readonly flush?: boolean | undefined;
    /**
     * Keep the folded state for this visit only instead of in the synced screen
     * prefs (per-record groups such as one section per supplier).
     */
    readonly remember?: boolean | undefined;
    /** Leave the description visible while folded (a one-line summary of what is inside). */
    readonly keepDescription?: boolean | undefined;
    /**
     * A render error in the body stays in the body (`PanelBoundary`): a failure
     * card with a retry replaces it and the rest of the page keeps working.
     * On by default for a titled section.
     */
    readonly isolate?: boolean | undefined;
    /**
     * Retries an isolated body that failed when any of these values changes:
     * the selected record, day, or filter the body shows.
     */
    readonly resetKeys?: readonly unknown[] | undefined;
    /** Stacks the body's children with the section rhythm (`true`) or the item gap (`'tight'`). */
    readonly stack?: boolean | 'tight' | undefined;
}
/**
 * Moves focus to a section's heading by its `domId`: the fold button, or the
 * heading itself when the section does not fold. For a control that just
 * disappeared (an approved row, a cleared list), or a contents link.
 * `preventScroll` leaves the scroll to a smooth `useExpandSection` jump.
 * Returns whether it focused.
 */
export declare function focusSectionHeading(domId: string, { preventScroll }?: {
    readonly preventScroll?: boolean | undefined;
}): boolean;
/**
 * A titled panel the viewer can fold away; the choice is remembered for the
 * screen, and the page's view options can expand or collapse all of them.
 */
export declare function PageSection({ id, title, description, icon: Icon, count, actions, children, collapsible, defaultCollapsed, padded, className, bodyClassName, level, domId, landmark, hue, flush, remember, keepDescription, isolate, resetKeys, stack, ...dataAttributes }: PageSectionProps): import("react").JSX.Element;
/**
 * Opens a folded section on this screen by id (for "jump to" links and settings
 * search). Pass the section's `domId` to also scroll it into view once open.
 */
export declare function useExpandSection(): (id: string, scrollTo?: string) => void;
//# sourceMappingURL=PageKitSection.d.ts.map

// --- components/page/PanelBoundary.d.ts ---
import { type ReactNode } from 'react';
export interface PanelBoundaryProps {
    readonly children: ReactNode;
    /** Names the panel in the fallback ("Could not show the pipeline.") and the crash report. */
    readonly what?: string | undefined;
    /** The boundary clears itself when any of these values changes (a record id, a tab). */
    readonly resetKeys?: readonly unknown[] | undefined;
    /** No frame: the fallback sits inside a section body or an inspector. */
    readonly bare?: boolean | undefined;
    /** A status instead of an alert: not announced on arrival. */
    readonly quiet?: boolean | undefined;
    /** Replaces the card's title ("Could not show the pipeline."), for another language. */
    readonly title?: string | undefined;
    /** Replaces "The rest of the page still works." */
    readonly hint?: string | undefined;
    /** Replaces "Try again". */
    readonly retryLabel?: string | undefined;
    /**
     * Classes for the failure's wrapper: a grid item's span, a gutter, centring
     * on a canvas page. A custom `fallback`'s wrapper is `display: contents`
     * unless this is given.
     */
    readonly fallbackClassName?: string | undefined;
    /** Draws the failure instead of the standard card; it keeps the focus handling. */
    readonly fallback?: ((retry: () => void, error: Error) => ReactNode) | undefined;
    /**
     * Also moves lost focus to "Try again" (a custom fallback's first button)
     * when the crash comes on the first render or after focus had already fallen
     * to the page: for a surface that fills the screen (a game, a canvas), where
     * the failure is all there is to act on. Focus held by a control elsewhere
     * is still never taken.
     */
    readonly focusOnCrash?: boolean | undefined;
}
/**
 * Keeps a render error inside one panel (see `PanelBoundaryImpl`); the crash
 * goes to the host's `onPanelCrash`.
 */
export declare function PanelBoundary(props: PanelBoundaryProps): import("react").JSX.Element;
//# sourceMappingURL=PanelBoundary.d.ts.map

// --- components/page/PopupMenu.d.ts ---
import { type ReactNode } from 'react';
/**
 * A small popover anchored to a toolbar button (columns, export options).
 * Escape, or `close()` after an action, closes it and returns focus to the
 * button; a click outside, or focus moving out of it, closes it and leaves
 * focus where it went. An item that removes itself (a deleted saved view)
 * hands focus to the item now in its place. Page keys (`usePageKeys`) stand
 * still while it is open.
 */
export declare function PopupMenu({ label, icon, text, children, align, }: {
    /** Accessible name of the trigger. */
    readonly label: string;
    readonly icon: ReactNode;
    /** Visible trigger text; icon-only when omitted. */
    readonly text?: string | undefined;
    readonly children: (close: () => void) => ReactNode;
    readonly align?: 'start' | 'end';
}): import("react").JSX.Element;
//# sourceMappingURL=PopupMenu.d.ts.map

// --- components/page/RefreshButton.d.ts ---
type ReadTime = number | string | Date | null | undefined;
/** Several reads' times; `false` (from `readTimeOf`) marks a read that does not apply. */
type ReadTimes = readonly (ReadTime | false)[];
/**
 * "Updated 3 min. ago" for live data: the time a read last succeeded, as a
 * `<time>` with the full date in its tooltip, kept current on one shared clock.
 * `at` takes several reads' times (`[orders.updatedAt, stock.updatedAt]`): the
 * oldest is shown, and nothing until every read has landed; `false`
 * (`readTimeOf(tasks)` for a refused read) is skipped. Renders nothing
 * until there is a time (`null` before the first read). `label` replaces the
 * "Updated" prefix and `locale` words the time ("قبل 3 دقائق") for another
 * language.
 */
export declare function UpdatedAt({ at, label, locale, className, }: {
    readonly at: ReadTime | ReadTimes;
    readonly label?: string | undefined;
    readonly locale?: string | undefined;
    readonly className?: string | undefined;
}): import("react").JSX.Element | null;
/**
 * Re-reads a screen's data; spins while a read is in flight (still for reduced
 * motion). `updatedAt` (a resource's `updatedAt`, or several as an array)
 * shows "Updated …" before it. `label` and `updatedLabel` replace "Refresh"
 * and "Updated", and `locale` words the time, for another language.
 */
export declare function RefreshButton({ loading, onClick, disabled, updatedAt, label, updatedLabel, locale, }: {
    readonly loading: boolean;
    readonly onClick: () => void;
    readonly disabled?: boolean | undefined;
    readonly updatedAt?: ReadTime | ReadTimes;
    readonly label?: string | undefined;
    readonly updatedLabel?: string | undefined;
    /** The language of the "Updated …" time; the viewer's when absent. */
    readonly locale?: string | undefined;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=RefreshButton.d.ts.map

// --- components/page/Segments.d.ts ---
import type { ModuleTone } from '../../module';
export interface SegmentOption<T extends string> {
    readonly value: T;
    readonly label: string;
    /** A live count shown as a badge (records in that status). */
    readonly count?: number | undefined;
    /** A status dot in the option's tone. */
    readonly tone?: ModuleTone | undefined;
    readonly disabled?: boolean | undefined;
}
/** A row of mutually exclusive choices: status tabs, a period, a range preset. */
export declare function Segments<T extends string>({ label, options, value, onChange, disabled, }: {
    readonly label: string;
    readonly options: readonly SegmentOption<T>[];
    readonly value: T;
    readonly onChange: (value: T) => void;
    /** Read-only viewers see the choice but cannot change it. */
    readonly disabled?: boolean | undefined;
}): import("react").JSX.Element;
//# sourceMappingURL=Segments.d.ts.map

// --- components/page/Timestamp.d.ts ---
type TimestampShow = 'datetime' | 'date' | 'short' | 'day' | 'time' | 'relative' | 'age';
/**
 * A date or instant as a `<time>` element: the machine value in `dateTime` and
 * the full date (and time) as its tooltip. `show` picks the visible text:
 * `datetime` (default), `date`, `short` (no year: "Nov 18"), `day` (a date
 * field's calendar day: `2026-11-30T00:00:00Z` stays Nov 30 in every zone, any
 * other instant is the company's day),
 * `time`, `relative` ("5 min. ago"; the date and time beyond a week), or `age`
 * ("12 days", no cutoff). Relative times and ages re-render on one shared
 * 30-second clock. `seconds` adds seconds to the time and tooltip; `timeZone`
 * reads the instant on that zone's clock; `locale` words a relative time in a
 * surface's own language. A calendar day (`YYYY-MM-DD`) never shifts zone and
 * has no time of day. Renders nothing when `value` is not a date. It renders on
 * the server too (`renderToStaticMarkup`), reading the clock once.
 */
export declare function Timestamp({ value, show, seconds, timeZone, locale, className, }: {
    readonly value: unknown;
    readonly show?: TimestampShow | undefined;
    readonly seconds?: boolean | undefined;
    readonly timeZone?: string | undefined;
    /** The language of a `relative` time ("قبل 3 دقائق"); the viewer's when absent. */
    readonly locale?: string | undefined;
    readonly className?: string | undefined;
}): import("react").JSX.Element | null;
export {};
//# sourceMappingURL=Timestamp.d.ts.map

// --- components/page/UnsavedChanges.d.ts ---
import { type ReactNode } from 'react';
interface UnsavedChangesOptions {
    readonly title?: string | undefined;
    readonly body?: string | undefined;
    /** The button that runs `leave` ("Discard changes"; "Submit anyway" for a non-close action). */
    readonly confirmLabel?: string | undefined;
    readonly cancelLabel?: string | undefined;
    /** The prompt's direction when the form's language differs from the page's (an Arabic form). */
    readonly dir?: 'ltr' | 'rtl' | 'auto' | undefined;
    /** The edits are still there when the person comes back to the page, so links leave without asking. */
    readonly keptOnLeave?: boolean | undefined;
}
/**
 * Asks "Discard changes?" when a link, button, key, or browser Back/Forward
 * below it would leave a page that holds unsaved edits (`useUnsavedChanges`). A
 * `BrowserRouter` has no `useBlocker`, so the router's navigator is replaced
 * and browser history steps are held at the app Back/Forward gate. Navigation
 * by code (a form that opens its record once saved) and changes within the
 * same page never ask.
 */
export declare function LeaveGuard({ children }: {
    readonly children: ReactNode;
}): import("react").JSX.Element;
/**
 * Protects unsaved edits in a long form (a `Sheet` does this itself through its
 * `dirty` prop). While `dirty`, closing or
 * reloading the tab asks first (the browser's own prompt), and `guard(leave)`
 * asks "Discard changes?" before running `leave`; when clean it runs `leave`
 * at once. Render `prompt` once beside the form. Links and buttons that leave
 * the page ask by themselves below a `LeaveGuard`. Every word of the prompt can
 * be replaced for another language or action.
 */
export declare function useUnsavedChanges(dirty: boolean, opts?: UnsavedChangesOptions): {
    readonly guard: (leave: () => void) => void;
    readonly prompt: ReactNode;
};
export {};
//# sourceMappingURL=UnsavedChanges.d.ts.map

// --- components/page/base.d.ts ---
export { cn } from '@linearbits/design/ui/cn';
export { chromeText } from '@linearbits/design/ui/chromeTypography';
export { focusRing, RADIUS_CTRL } from '@linearbits/design/ui/typography';
export { EmptyState, MiniBarHistogramSvg } from '@linearbits/design/ui/feedback';
export { Btn, INPUT_CLS } from '@linearbits/design/ui/formControls';
export { announce } from '@linearbits/design/ui/announce';
export { FOCUSABLE_SELECTOR } from '@linearbits/design/ui/focusable';
//# sourceMappingURL=base.d.ts.map

// --- components/page/days.d.ts ---
/**
 * Calendar days as `YYYY-MM-DD` strings. The ERP reports revenue on company
 * calendar days; doing the arithmetic in UTC keeps a day from shifting in
 * timezones west of Greenwich.
 */
/** A real calendar day as `YYYY-MM-DD` (not 2026-02-31, which `Date` rolls into March). */
export declare function isIsoDay(value: unknown): value is string;
/** The first ten characters of a date or timestamp, when they are a day. */
export declare function isoDayOf(value: unknown): string | null;
export declare function addDays(day: string, delta: number): string;
/** The first day of the month `day` is in. */
export declare function monthStart(day: string): string;
/** The last day of the month `day` is in. */
export declare function monthEnd(day: string): string;
/** The Sunday on or before `day` (the week linear-erp's schedule presets count). */
export declare function weekStartOf(day: string): string;
/** Days from `from` to `to`, both included; empty when `to` is before `from`. */
export declare function daysBetween(from: string, to: string, limit?: number): string[];
/**
 * The IANA zone the open company keeps its books in. The server buckets its
 * reports on that zone's calendar days, so `localIsoDay`, `localDayStart` and
 * `localDayOf` follow it; with none set (Personal Mode, an unknown zone) they
 * follow the browser's.
 */
export declare function setCompanyTimeZone(zone: string | undefined): void;
export declare function companyTimeZone(): string | undefined;
/**
 * The calendar day an instant falls on in the company's time zone (the
 * browser's own when none is set). `date` is a real instant (now, a server
 * timestamp), never a `new Date(y, m, d)` standing for a calendar day: step
 * days with `addDays`, `monthStart`, `monthEnd` and `weekStartOf` on the string.
 */
export declare function localIsoDay(date?: Date): string;
/**
 * The instant a calendar day starts in the company's time zone (the
 * browser's when none is set), as an ISO timestamp: the bound a
 * `created_at >=` filter needs for the day the viewer means.
 */
export declare function localDayStart(day: string): string;
/**
 * The hour an instant falls in, in the company's time zone (the browser's when
 * none is set): the hour of the day (0-23) and the instant that hour began.
 */
export declare function localHourOf(date: Date): {
    readonly hour: number;
    readonly start: Date;
};
/**
 * The calendar day a timestamp falls on in the company's time zone (the
 * browser's when none is set), so a record made at 23:30 counts on that day,
 * not on UTC's. A bare `YYYY-MM-DD` is already a calendar day and is kept as
 * written.
 */
export declare function localDayOf(value: unknown): string | null;
/**
 * The day a date field means, by the server's rule: a written day
 * (`2026-11-30`, or the API's `2026-11-30T00:00:00Z`) stays that day in every
 * zone, and any other instant (a bill dated at the company's midnight, a
 * sale's time) falls on the company's day.
 */
export declare function fieldDayOf(value: unknown): string | null;
/** Axis label: the weekday in a short window, the date in a long one. `''` when not a day. */
export declare function dayAxisLabel(day: string, windowDays: number): string;
/** "Tue, Nov 24, 2026" for tooltips and the chart's data table. `''` when not a day. */
export declare function dayLongLabel(day: string): string;
/** "Nov 18, 2026" for one day in a list or a record. */
export declare function dayMediumLabel(day: string): string;
/** "Nov 30": one day without its year, for chips and short lists. `''` when not a day. */
export declare function dayShortLabel(day: string): string;
/** "1" for `2026-12-01`: the day of the month in the viewer's digits, for a calendar cell. `''` when not a day. */
export declare function dayOfMonthLabel(day: string): string;
/** The weekday and day of the month for a week grid's columns ("22 Sun" in en-US, "Sun 22" in en-GB). */
export declare function dayWeekdayLabel(day: string): string;
/**
 * "Nov 1 – Nov 28" (one day: "Nov 28"). `year: true` names the year
 * ("Jan 1 – 31, 2026"; across years "Dec 1, 2025 – Jan 31, 2026"), and `'auto'`
 * names it only when either end falls outside the viewer's current year.
 */
export declare function dayRangeLabel(from: string, to: string, { year }?: {
    readonly year?: boolean | 'auto' | undefined;
}): string;
//# sourceMappingURL=days.d.ts.map

// --- components/page/focusRescue.d.ts ---
import { type RefObject } from 'react';
/** Where focus should land: an element, a ref to one, or a function that finds one. */
export type FocusTarget = HTMLElement | null | undefined | RefObject<HTMLElement | null> | (() => HTMLElement | null | undefined);
/** A heading's own control: a section's fold button, or a focusable heading. */
export declare const HEADING_CONTROL = "h1 button,h2 button,h3 button,h4 button,h1[tabindex],h2[tabindex],h3[tabindex],h4[tabindex]";
/** Focus fell to the page body, or stayed on a node that left the page. */
export declare function focusLost(): boolean;
/**
 * Focuses `element`. One that is no control of its own (a `tabIndex={-1}`
 * heading, list, or empty state) is marked `data-erp-landing` until focus
 * moves elsewhere, so erp.css draws a focus ring on it even under
 * `outline-none`. A blur that leaves it the active element (the window losing
 * focus) keeps the mark, so the ring is back when the window is.
 */
export declare function focusLanding(element: HTMLElement, options?: FocusOptions): void;
/**
 * Focuses `target` only when focus was lost (on `<body>` or a removed node),
 * so a control the viewer has since chosen keeps it. Returns whether it moved
 * focus. For an effect that runs after an action removed its own control.
 * `options` go to `focus()` (`{ preventScroll: true }` for a rail that keeps
 * its scroll position). A target that is no control of its own still shows a
 * focus ring (`focusLanding`).
 */
export declare function rescueFocus(target: FocusTarget, options?: FocusOptions): boolean;
/** The first enabled control in `root` that is not a table's column header (a sort button). */
export declare function firstControl(root: ParentNode): HTMLElement | null;
export interface FocusRescueOptions {
    /** One row of the list inside the container. Default `[data-row-key]`, as `DataTable` rows carry. */
    readonly rows?: string | undefined;
    /** What takes focus in a row that is not focusable itself. Default its first enabled control. */
    readonly control?: string | undefined;
    /**
     * Where focus goes when no row is left (the list heading, the empty state's
     * action). Default the container's first control outside a table header,
     * else the container when it has a `tabindex`.
     */
    readonly fallback?: FocusTarget;
}
/**
 * Keeps keyboard focus in a list when the row or control that held it goes
 * away (a delete, a revoke, a card moved to another column, a lifecycle step
 * whose button no longer applies). Attach `containerRef` to the list or the
 * section around it.
 *
 * Without any call it follows focus inside the container; when the focused
 * control leaves the page and focus has fallen to `<body>` (or a removed
 * node), focus moves to the same row if it is still there (its first control),
 * else the row now in its place (or the last row), else `fallback`. Focus the
 * viewer has moved elsewhere (another control, a click on the page) is never
 * taken; a dialog in between (a confirm) is waited out. The container may
 * itself sit inside a sheet or dialog: only a dialog outside it is waited out.
 *
 * The returned `arm(target?)` covers an action whose control sits outside the
 * list, or stays but turns disabled (a Remit button once nothing is owed):
 * call it once the action succeeds; when focus next falls to `<body>` with
 * that control gone or disabled, or stays on it once disabled (as Firefox
 * keeps it), focus moves to `target`, or by the rule above. A landing that is
 * no control of its own (a `tabIndex={-1}` list or heading) still shows a
 * focus ring (`focusLanding`).
 *
 * Checked after every render of the calling component and whenever nodes
 * leave the container or a control in it turns disabled.
 */
export declare function useFocusRescue(containerRef: RefObject<HTMLElement | null>, options?: FocusRescueOptions): (target?: FocusTarget) => void;
//# sourceMappingURL=focusRescue.d.ts.map

// --- components/page/format.d.ts ---
/** Decimals the currency is written and rounded with: 2 unless ISO 4217 says otherwise. */
export declare function currencyMinorUnits(currency: string | undefined): number;
/** A money value in the company currency; compact ("EGP 12K") for axis labels. */
export declare function formatMoney(value: number, currency: string | undefined, compact?: boolean): string;
/** An amount held in the currency's minor units (cents, fils, whole yen), as money. */
export declare function formatMinorUnits(minor: number, currency: string | undefined): string;
/** A column's total, written with the same minor units as the cells it sums. */
export declare function formatMoneyTotal(value: number, currency: string | undefined): string;
export declare function formatCount(value: number): string;
/** A grouped count with a count-aware noun: `countOf(1, 'entry', 'entries')` → "1 entry". */
export declare function countOf(value: number, one: string, many?: string): string;
export declare function formatQuantity(value: number): string;
/** A grouped number with exactly `digits` decimals, in the viewer's locale (not `toFixed`). */
export declare function formatDecimal(value: number, digits?: number): string;
/** A percentage already in percent units: `formatPercent(12.5)` → "12.5%". */
export declare function formatPercent(percent: number, digits?: number): string;
/** "+12.5%" / "−3%" for a change against the previous period. */
export declare function formatChange(percent: number): string;
/** "Showing 20 of 134 invoices"; the plain count ("3 invoices") once everything is shown. */
export declare function showingOf(shown: number, total: number, one: string, many?: string): string;
/**
 * Names joined for a sentence in the viewer's language: "Ana, Bo, and Cy"
 * (`'or'`: "Ana or Bo"; `'unit'`: "Ana, Bo, Cy" with no word). `locale` joins
 * them in a surface's own language instead; an invalid one falls back to the viewer's.
 */
export declare function formatList(items: readonly string[], join?: 'and' | 'or' | 'unit', locale?: string): string;
interface TimeOptions {
    /** Show the seconds too ("2:05:09 PM"). */
    readonly seconds?: boolean | undefined;
    /** An IANA zone ("Africa/Cairo") to read the instant in; the viewer's when absent or unknown. */
    readonly timeZone?: string | undefined;
    /** The clock: `'h23'` gives "14:05" and "00:05" in any locale; the locale's own when absent. */
    readonly hourCycle?: Intl.DateTimeFormatOptions['hourCycle'] | undefined;
}
interface DateOptions {
    /** `false` leaves the year out ("Nov 18"). */
    readonly year?: boolean | undefined;
    /** Name the weekday too: `'short'` "Tue, Dec 1, 2026" (with `year: false`, "Tue, Dec 1"). */
    readonly weekday?: 'short' | 'long' | undefined;
    /** An IANA zone ("Africa/Cairo") to read the instant in; the viewer's when absent or unknown. */
    readonly timeZone?: string | undefined;
}
/**
 * "Nov 18, 2026, 2:05 PM" in the viewer's zone and locale (`seconds`,
 * `timeZone` on request); a calendar day (`YYYY-MM-DD`) has no time and shows
 * as the day. `''` when not a date.
 */
export declare function formatDateTime(value: unknown, options?: TimeOptions): string;
/**
 * "2:05 PM": the time of day of an instant in the viewer's zone (`seconds`:
 * "2:05:09 PM"; `timeZone`: on that zone's clock; `hourCycle: 'h23'`:
 * "14:05"); `''` for a calendar day.
 */
export declare function formatTime(value: unknown, options?: TimeOptions): string;
/**
 * "Nov 18, 2026" (`year: false`: "Nov 18"; `weekday: 'short'`: "Wed, Nov 18,
 * 2026", or "Wed, Nov 18" without the year). A calendar day (`YYYY-MM-DD`)
 * stays the same day in every zone; an instant shows the viewer's local date,
 * or the date in `timeZone`. `''` when not a date.
 */
export declare function formatDate(value: unknown, options?: DateOptions): string;
/**
 * "Monday" (`'short'`: "Mon"; `'narrow'`: "M", for a month grid's column): a
 * calendar day's weekday, or an instant's in the viewer's zone (or in
 * `timeZone`). `''` when not a date.
 */
export declare function formatWeekday(value: unknown, style?: 'long' | 'short' | 'narrow', options?: {
    readonly timeZone?: string | undefined;
}): string;
declare const MONTH_STYLES: {
    readonly short: {
        readonly month: "short";
        readonly year: "numeric";
    };
    readonly long: {
        readonly month: "long";
        readonly year: "numeric";
    };
    readonly axis: {
        readonly month: "short";
    };
    readonly axisYear: {
        readonly month: "short";
        readonly year: "2-digit";
    };
    readonly name: {
        readonly month: "long";
    };
};
/**
 * A month: `'short'` "Nov 2026" (default), `'long'` "November 2026", `'axis'`
 * "Nov", `'axisYear'` "Nov 26" (an axis that spans years), `'name'`
 * "November" (no year). A `YYYY-MM` month or `YYYY-MM-DD` day is a calendar
 * value and never shifts zone; an instant reads in the viewer's zone. `''`
 * when not a date.
 */
export declare function monthLabel(value: unknown, style?: keyof typeof MONTH_STYLES): string;
/** "9 AM": an hour of the day (0–23) in the viewer's locale and clock; `''` otherwise. */
export declare function hourLabel(hour: number): string;
/**
 * How long ago an instant was, as a compact age with no cutoff: "3 min",
 * "5 hr", "12 days" (at least "1 min"; a future time counts as now). `''` when
 * not a date.
 */
export declare function formatAge(value: unknown, now?: number): string;
/**
 * The freshness of a screen built from several reads: the oldest `updatedAt`
 * (epoch ms), so "Updated …" never claims more than the stalest figure shows.
 * `null` until every read has landed (`null` or `undefined`: loading or
 * failed). `false` marks a read that does not apply to this viewer (switched
 * off, or refused: see `readTimeOf`); it is skipped, and `null` when none
 * applies.
 */
export declare function oldestRead(...times: readonly (number | null | undefined | false)[]): number | null;
/** The parts of a read (`useErpResource`'s result) that `readTimeOf` looks at. */
interface TimedRead {
    readonly updatedAt?: number | null | undefined;
    readonly loading?: boolean | undefined;
    readonly error?: string | null | undefined;
    readonly errorStatus?: number | null | undefined;
    readonly lastErrorStatus?: number | null | undefined;
}
/**
 * A read's time for `oldestRead`: its `updatedAt` once it has succeeded;
 * `false` (skipped) while it can never land: refused for permission (401 or
 * 403, still while a reload of it is in flight) or not made at all
 * (`useErpResource(null, …)`); else `null`.
 */
export declare function readTimeOf(read: TimedRead): number | null | false;
/**
 * "3 hr. ago" / "in 2 days" within a week of `now`; null further out (show the
 * date). `locale` words it in a surface's own language ("قبل 3 دقائق", and
 * "الآن" for under a minute); an invalid one falls back to the viewer's.
 */
export declare function relativeTime(value: unknown, now?: number, locale?: string): string | null;
export {};
//# sourceMappingURL=format.d.ts.map

// --- components/page/index.d.ts ---
/**
 * The page kit: frames, sections, toolbars, panel error boundaries, focus
 * rescue, page shortcuts, remembered layout choices and formatting helpers for
 * module screens. Host services come from `PageKitProvider`.
 */
export { PageKitProvider, ScreenLayoutKeyProvider, createLocalPagePrefsStore, parsePagePrefs, setDefaultPageKitHost, usePageKitHost, usePagePrefs, useScreenKey, useScreenPref, useViewMode, withScreenPrefValue, } from './pagePrefs';
export type { PageFrameProps, PageKitHost, PagePrefs, PagePrefsStore, PanelCrashDetails, ScreenPrefValue, } from './pagePrefs';
export { PageFrame, PagePanel } from './PageFrame';
export { PageColumns, PageEmpty, PageGrid, PageStack, PageToolbar } from './PageKitLayout';
export type { PageColumnsProps, PageGridProps, PageStackProps, PageToolbarProps, } from './PageKitLayout';
export { PageSection, SectionRegistryProvider, createSectionRegistry, focusSectionHeading, sectionFoldValue, sectionIdFrom, sectionPrefKey, useExpandSection, useRegisteredSections, } from './PageKitSection';
export type { DataAttributes, PageSectionProps, RegisteredSection, SectionRegistry, } from './PageKitSection';
export { SplitView, ToggleSwitch, ViewToggle } from './PageKitControls';
export type { ViewToggleOption } from './PageKitControls';
export { PanelBoundary } from './PanelBoundary';
export type { PanelBoundaryProps } from './PanelBoundary';
export { PanelResetContext } from './panelReset';
export { HEADING_CONTROL, firstControl, focusLanding, focusLost, rescueFocus, useFocusRescue, } from './focusRescue';
export type { FocusRescueOptions, FocusTarget } from './focusRescue';
export { isBehindModal, isPopupOpen, isTypingTarget, useListCursor, usePageKeys, usePageShortcuts, useSlashFocus, } from './pageKeys';
export { HubLink, KpiRow, LoadFailed, NoMatches, SearchField, noMatchesEmpty } from './HubParts';
export { PopupMenu } from './PopupMenu';
export { Segments } from './Segments';
export type { SegmentOption } from './Segments';
export { useUnsavedChanges } from './UnsavedChanges';
export { LeaveGuard } from './UnsavedChanges';
export { RefreshButton, UpdatedAt } from './RefreshButton';
export { Timestamp } from './Timestamp';
export { useQueryParam, useQueryText } from './useQueryParam';
export { countOf, currencyMinorUnits, formatAge, formatChange, formatCount, formatDate, formatDateTime, formatDecimal, formatList, formatMinorUnits, formatMoney, formatMoneyTotal, formatPercent, formatQuantity, formatTime, formatWeekday, hourLabel, monthLabel, oldestRead, readTimeOf, relativeTime, showingOf, } from './format';
export { addDays, companyTimeZone, dayAxisLabel, dayLongLabel, dayMediumLabel, dayOfMonthLabel, dayRangeLabel, dayShortLabel, dayWeekdayLabel, daysBetween, fieldDayOf, isIsoDay, isoDayOf, localDayOf, localDayStart, localHourOf, localIsoDay, monthEnd, monthStart, setCompanyTimeZone, weekStartOf, } from './days';
//# sourceMappingURL=index.d.ts.map

// --- components/page/pageKeys.d.ts ---
import { type RefObject } from 'react';
/** Keys typed into a field or a dialog are the field's, not the page's. */
export declare function isTypingTarget(target: EventTarget | null): boolean;
/**
 * A modal sheet or dialog is open: an `[aria-modal="true"]` element or a
 * native `<dialog>` opened with `showModal()`. Keys pressed while focus has
 * dropped to the page body still belong to it, never to the page behind it.
 */
export declare function isBehindModal(): boolean;
/** A toolbar popup (`PopupMenu`) is open; it marks its panel `data-erp-popup`. */
export declare function isPopupOpen(): boolean;
type PageKeyRun = () => void | false;
interface PageShortcut {
    /** The `event.key` it answers to. */
    readonly key: string;
    readonly label: string;
}
/** The labelled keys of the pages on screen (`usePageKeys` with `{ run, label }`), for the `?` sheet. */
export declare function usePageShortcuts(): readonly PageShortcut[];
/**
 * Page-level single-key shortcuts (`/` search, `j`/`k` move…). The handler
 * map is read on each key, so it may close over fresh state. Keys are matched
 * by `event.key`, so `n` and `N` differ. Shortcuts never fire while typing,
 * inside or behind a dialog (even with focus on the page body), while a
 * toolbar menu is open, with a modifier held, or when `enabled` is false;
 * Enter and Space on a focused button or link stay that control's. A handler
 * that returns `false` leaves the key alone (not prevented) for whoever else
 * listens. Give a key as `{ run, label }` to list it in the `?` shortcuts
 * sheet while the page is open and the keys are enabled.
 */
export declare function usePageKeys(handlers: Readonly<Record<string, PageKeyRun | {
    readonly run: PageKeyRun;
    readonly label: string;
}>>, enabled?: boolean): void;
/** `/` focuses the page's search box. */
export declare function useSlashFocus(input: RefObject<HTMLInputElement | null>): void;
/**
 * A keyboard cursor over a master list: `j` moves down, `k` moves up (both
 * start at the first row), and `Enter` opens the row under the cursor; the
 * `?` sheet lists them as "Next row", "Previous row", and "Open row". Pass
 * `activeKey` to `DataTable`; a custom row spreads `rowProps(key)`, which
 * marks it `data-active` and scrolls it into view when the cursor reaches it.
 * `keyOf` gets the row's index too. The cursor drops when its row leaves the
 * list.
 */
export declare function useListCursor<T>(items: readonly T[], keyOf: (item: T, index: number) => string, opts?: {
    readonly onOpen?: ((item: T) => void) | undefined;
    readonly enabled?: boolean | undefined;
}): {
    readonly activeKey: string | null;
    readonly setActiveKey: (key: string | null) => void;
    readonly rowProps: (key: string) => {
        readonly 'data-active': 'true' | undefined;
        readonly ref: ((row: HTMLElement | null) => void) | undefined;
    };
};
export {};
//# sourceMappingURL=pageKeys.d.ts.map

// --- components/page/pagePrefs.d.ts ---
import { type ComponentType, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
/** A remembered layout choice: a folded section, a view mode, an open inspector. */
export type ScreenPrefValue = string | number | boolean;
/** The viewer preferences the page kit reads. A host may keep more beside them. */
export interface PagePrefs {
    /** Summary tiles (`KpiRow`) are shown. */
    readonly showKpis: boolean;
    /** Page descriptions (ledes) are shown. */
    readonly showLedes: boolean;
    /** Layout choices per screen key. */
    readonly screenPrefs: Readonly<Record<string, Readonly<Record<string, ScreenPrefValue>>>>;
}
/** Where the page kit keeps the viewer's preferences. `getSnapshot` must return the same object until a change. */
export interface PagePrefsStore {
    subscribe(listener: () => void): () => void;
    getSnapshot(): PagePrefs;
    setFlag(flag: 'showKpis' | 'showLedes', value: boolean): void;
    /** `undefined` forgets the entry. */
    setScreenPref(screenKey: string, key: string, value: ScreenPrefValue | undefined): void;
}
/** Props of a page frame: one header (icon, eyebrow, title, lede, actions) over a body. */
export interface PageFrameProps {
    readonly icon?: LucideIcon | undefined;
    readonly eyebrow?: string | undefined;
    readonly title: string;
    readonly description?: string | undefined;
    readonly actions?: ReactNode;
    readonly children: ReactNode;
    readonly bodyClassName?: string | undefined;
    /** The body fills the remaining height instead of scrolling (canvases). */
    readonly fill?: boolean;
}
/** What a panel's crash reporter is told. */
export interface PanelCrashDetails {
    /** The panel's `what`, or `unnamed`. */
    readonly what: string;
    readonly componentStack: string;
}
/**
 * The host services the page kit uses. The ERP shell and the core module host
 * each provide one; without a provider the kit keeps preferences in this
 * browser and logs panel crashes to the console.
 */
export interface PageKitHost {
    readonly prefs: PagePrefsStore;
    /** Called once per caught panel crash. */
    readonly onPanelCrash?: ((error: Error, details: PanelCrashDetails) => void) | undefined;
    /**
     * Called before a panel retries; return true when the host took over (it
     * reloads the page for a stale deploy chunk, say) and the panel should not retry.
     */
    readonly onPanelRetry?: ((error: Error) => boolean) | undefined;
    /** Draws `PageFrame` (the host's own page header and chrome). */
    readonly Frame?: ComponentType<PageFrameProps> | undefined;
}
/** Parses stored preferences, dropping anything malformed. */
export declare function parsePagePrefs(raw: string | null): PagePrefs;
/** Applies one screen preference, forgetting the entry (and an empty screen) on `undefined`. */
export declare function withScreenPrefValue<P extends PagePrefs>(prefs: P, screenKey: string, key: string, value: ScreenPrefValue | undefined): P;
/** A preferences store kept in `localStorage` (or memory where storage is unavailable). */
export declare function createLocalPagePrefsStore(storageKey?: string): PagePrefsStore;
/**
 * Replaces the host used where no `PageKitProvider` is mounted. A suite whose
 * screens all share one preferences store (the ERP) installs it once, so its
 * screens and tests need no provider; a host serving several suites mounts a
 * provider per surface instead.
 */
export declare function setDefaultPageKitHost(host: PageKitHost): void;
/** Gives the page kit below it the host's preferences, crash reporter and page frame. */
export declare function PageKitProvider({ value, children, }: {
    readonly value: PageKitHost;
    readonly children: ReactNode;
}): import("react").JSX.Element;
/** The nearest `PageKitProvider`'s host, else the browser-local default. */
export declare function usePageKitHost(): PageKitHost;
/** The viewer's page preferences, re-rendering on change. */
export declare function usePagePrefs(): PagePrefs;
/**
 * Set by the shell on a pattern route (`rooms/:slug`, `read/*`): its layout
 * choices are kept once for the route, not once per record it shows.
 */
export declare const ScreenLayoutKeyProvider: import("react").Provider<string | null>;
/**
 * The key a screen's layout choices are stored under: the route pattern on a
 * pattern route, else the screen's in-app path. `scope` overrides both, to share
 * choices across several screens of one module.
 */
export declare function useScreenKey(scope?: string): string;
/**
 * One remembered layout choice for the current screen, kept with the viewer's
 * preferences. A stored value of another type than `fallback` is ignored, and
 * choosing the fallback again forgets the entry.
 */
export declare function useScreenPref<T extends ScreenPrefValue>(key: string, fallback: T, options?: {
    readonly scope?: string;
    readonly allowed?: readonly T[];
}): readonly [T, (value: T) => void];
/** A view-mode choice (list, grid, board…) remembered per screen. */
export declare function useViewMode<T extends string>(modes: readonly T[], fallback: T, key?: string): readonly [T, (mode: T) => void];
//# sourceMappingURL=pagePrefs.d.ts.map

// --- components/page/panelReset.d.ts ---
/**
 * The screen's identity (workspace, company, path) from the route boundary:
 * every `PanelBoundary` below clears its failure when it changes, so moving to
 * another record or company retries a crashed panel the way the route does.
 */
export declare const PanelResetContext: import("react").Context<string | undefined>;
//# sourceMappingURL=panelReset.d.ts.map

// --- components/page/useQueryParam.d.ts ---
/** A `''` fallback reads as any string, so `useQueryParam('q', '')` needs no type argument. */
type QueryValue<T extends string> = [T] extends [''] ? string : T;
interface QueryWrite {
    /** Add a history entry for a step the back button should undo (replace otherwise). */
    readonly push?: boolean | undefined;
    /** Other params to drop in the same write (`['page']`: a new search starts on page one). */
    readonly resets?: readonly string[] | undefined;
}
type QuerySetter<V> = (next: V | null, how?: QueryWrite) => void;
/**
 * One piece of shareable view state (a tab, segment, search, or selection)
 * kept in the URL query (`?tab=open`), so a link reopens the same view. Other
 * params are left alone, the fallback is never written (clean URLs) unless
 * `pin` asks for it, and a value outside `allowed` reads as the fallback. An
 * empty value (`?from=`) reads as the fallback too, unless `keepEmpty` makes
 * `''` a value of its own (then include `''` in `T`). Changes replace the
 * history entry (typing, filtering); pass `{ push: true }` for a step the back
 * button should undo, and `{ resets: ['page'] }` to drop other params in the
 * same write. The setter builds on the URL as it is when it runs, so a
 * debounced or late call keeps params changed since, and several setters in
 * one event all land in one URL and add at most one history entry.
 */
export declare function useQueryParam<T extends string>(name: string, fallback: T, opts?: {
    readonly allowed?: readonly T[] | undefined;
    readonly keepEmpty?: boolean | undefined;
    /** Write a value even when it equals the fallback (a fallback that moves, such as today). */
    readonly pin?: boolean | undefined;
}): readonly [QueryValue<T>, QuerySetter<QueryValue<T>>];
/**
 * Free text kept in the URL (`?q=`), for a search box. React Router applies
 * URL changes in a transition, so an input bound straight to `useQueryParam`
 * can lose keystrokes and its caret; this one types into local state and
 * writes the URL (replace) once typing rests, or at once when cleared. Back,
 * Forward, or an external change to this query replaces the text and drops a
 * pending write. Changes to other query params preserve the draft. `resets`
 * names params the same write drops (`['page']`), so a paged list returns to
 * page one when the search lands, not on the first key. Returns the text for
 * the input and for local filtering, its setter, and `applied`: the value in
 * the URL, for a server read that should not run on every key.
 */
export declare function useQueryText(name: string, opts?: {
    readonly resets?: readonly string[] | undefined;
}): readonly [text: string, setText: (next: string) => void, applied: string];
export {};
//# sourceMappingURL=useQueryParam.d.ts.map

// --- components/primitives.d.ts ---
import { type ReactNode, type SelectHTMLAttributes } from 'react';
import type { ModuleTone } from '../module';
export interface CardProps {
    readonly title?: ReactNode;
    readonly eyebrow?: ReactNode;
    readonly subtitle?: ReactNode;
    readonly actions?: ReactNode;
    /** Compact inline summary chip/value shown in the header, especially useful when collapsed. */
    readonly summary?: ReactNode;
    /** Enables a persistent hide/show toggle on the card body. */
    readonly collapsible?: boolean | undefined;
    /** Initial expanded state when `collapsible` is true (default `true`). */
    readonly defaultOpen?: boolean | undefined;
    /** Optional `localStorage` key to remember collapsed/expanded state. */
    readonly persistKey?: string | undefined;
    readonly children?: ReactNode;
    readonly className?: string | undefined;
    /** The title's heading level; `h3` by default. */
    readonly headingLevel?: 1 | 2 | 3 | 4 | 5 | 6 | undefined;
}
/** Compact, optionally collapsible token-bound surface card matching LinearBits' native panel chrome. */
export declare function Card({ title, eyebrow, subtitle, actions, summary, collapsible, defaultOpen, persistKey, children, className, headingLevel, }: CardProps): import("react").JSX.Element;
export interface BadgeProps {
    readonly tone?: ModuleTone | undefined;
    readonly children?: ReactNode;
    readonly className?: string | undefined;
}
/** Compact pill badge aligned with LinearBits status and metadata chips. */
export declare function Badge({ tone, children, className }: BadgeProps): import("react").JSX.Element;
export interface CalloutProps {
    readonly tone?: ModuleTone | undefined;
    readonly title?: ReactNode;
    readonly actions?: ReactNode;
    readonly children?: ReactNode;
    readonly className?: string | undefined;
    /** `alert` or `status` for a notice that should be announced. */
    readonly role?: string | undefined;
    readonly [aria: `aria-${string}`]: string | number | boolean | undefined;
}
/** Inline Studio admonition banner for module panels and screens; `role` and `aria-*` pass through. */
export declare function Callout({ tone, title, actions, children, className, ...aria }: CalloutProps): import("react").JSX.Element;
export interface SelectOption {
    readonly value: string;
    readonly label: string;
}
export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
    readonly label?: ReactNode;
    readonly options: readonly SelectOption[];
}
/** Accessible token-bound select control. */
export declare function Select({ label, options, className, id, ...rest }: SelectProps): import("react").JSX.Element;
type WithDataAttributes<Attributes> = Attributes & {
    readonly [attribute: `data-${string}`]: string | undefined;
};
export interface TabItem<Id extends string = string> {
    readonly id: Id;
    readonly label: ReactNode;
    readonly count?: number | undefined;
    /** Drawn before the label; mark it `aria-hidden`. */
    readonly icon?: ReactNode;
    /** Drawn after the label, such as a plan lock. */
    readonly badge?: ReactNode;
    /** Neighbors with the same group share one wrapper, which `groupProps` can mark. */
    readonly group?: string | undefined;
    /** This tab's own id, name, panel, or class, when `idPrefix` does not fit. */
    readonly buttonProps?: WithDataAttributes<Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-selected' | 'children' | 'onClick' | 'role' | 'tabIndex' | 'type'>> | undefined;
}
export interface TabsProps<Id extends string = string> {
    readonly items: readonly TabItem<Id>[];
    readonly value: Id;
    readonly onChange: (id: Id) => void;
    readonly className?: string | undefined;
    /**
     * Gives each tab the id `tabPanelProps(idPrefix, id)['aria-labelledby']` and
     * points its `aria-controls` at the panel spread with `tabPanelProps`.
     */
    readonly idPrefix?: string | undefined;
    /** Names the tab list. */
    readonly 'aria-label'?: string | undefined;
    /** The open view is not in this bar: no tab reads as selected, and `value` is only the tab stop. */
    readonly noneSelected?: boolean | undefined;
    /** Drops the bar's look but keeps its behavior, for a surface with its own theme. */
    readonly unstyled?: boolean | undefined;
    /** Attributes for the wrapper around each `group` of tabs. */
    readonly groupProps?: ((group: string) => WithDataAttributes<React.HTMLAttributes<HTMLDivElement>>) | undefined;
}
/** Spread on the panel a `Tabs` with the same `idPrefix` controls. */
export declare function tabPanelProps(idPrefix: string, id: string): {
    readonly id: string;
    readonly role: 'tabpanel';
    readonly 'aria-labelledby': string;
};
/**
 * Token-bound tab bar for switching module views, keyed like the WAI-ARIA tabs
 * pattern: one tab stop, arrow keys (mirrored right to left), Home and End
 * move to a tab and select it.
 */
export declare function Tabs<Id extends string = string>({ items, value, onChange, className, idPrefix, 'aria-label': ariaLabel, noneSelected, unstyled, groupProps, }: TabsProps<Id>): import("react").JSX.Element;
export interface StatCardProps {
    readonly label: ReactNode;
    readonly value: ReactNode;
    readonly hint?: ReactNode;
    /** Optional delta pill tucked inline on the right of the label row (e.g. "+12%"). */
    readonly delta?: {
        readonly value: string;
        readonly tone?: ModuleTone | undefined;
    } | undefined;
    /** Optional inline sparkline values filling the right-hand space of the tile. */
    readonly sparkline?: readonly number[] | undefined;
    /** Optional 0–100 completion progress rendered as a compact circular SVG ring. */
    readonly progress?: number | undefined;
    readonly tone?: ModuleTone | undefined;
    readonly isLoading?: boolean | undefined;
    readonly className?: string | undefined;
}
/** Ultra-compact Studio metric tile with optional inline sparkline / ring micro-viz. */
export declare function StatCard({ label, value, hint, delta, sparkline, progress, tone, isLoading, className, }: StatCardProps): import("react").JSX.Element;
export {};
//# sourceMappingURL=primitives.d.ts.map

// --- components/screen.d.ts ---
import { type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { PlatformCategory } from '../module';
import type { ModuleHue } from '../hues';
/** What the shell knows about the active module screen: its module, hue, and paths. */
export interface ModuleScreenInfo {
    readonly moduleId: string;
    readonly moduleTitle: string;
    readonly category: PlatformCategory;
    readonly icon: LucideIcon;
    readonly hue: ModuleHue;
    /** In-app path of the screen (no query). */
    readonly path: string;
    /** The module's own landing path, for the breadcrumb. */
    readonly modulePath: string;
}
export declare function useModuleScreen(): ModuleScreenInfo | null;
/**
 * Hosts one module screen: its hue cascades to everything inside (`display: contents`,
 * so the frame adds no box), and pages read the module for their breadcrumb.
 */
export declare function ModuleScreenScope({ screen, children, }: {
    readonly screen: ModuleScreenInfo;
    readonly children: ReactNode;
}): import("react").JSX.Element;
//# sourceMappingURL=screen.d.ts.map

// --- courseStudy.d.ts ---
/**
 * Course study kits: the `./toolkit`, `./flashcards`, `./glossary`, and
 * `./cheatsheet` exports of installed course packs, served lazily through
 * `host.courseStudy`. The toolkit types mirror the pack authoring schema in
 * `@linearbits/sdk/course-toolkit`.
 */
export interface CourseStudyDecisionOption {
    readonly label: string;
    readonly nextId?: string;
    readonly result?: {
        readonly title: string;
        readonly recommendation: string;
        readonly complexity?: string;
        readonly snippet?: string;
        readonly itemIds?: readonly string[];
    };
}
export interface CourseStudyDecisionNode {
    readonly prompt: string;
    readonly context?: string;
    readonly options: readonly CourseStudyDecisionOption[];
}
export interface CourseStudyDecisionTree {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly rootId: string;
    readonly nodes: Readonly<Record<string, CourseStudyDecisionNode>>;
}
export type CourseStudyCalculatorPreset = 'complexity-budget' | 'ds-operations' | 'system-capacity' | 'sla-availability' | 'go-slice-growth' | 'java-memory-layout' | 'math-calculus-plotter' | 'python-container-cost';
export interface CourseStudyCalculatorInput {
    readonly id: string;
    readonly label: string;
    readonly kind: 'range' | 'number' | 'select';
    readonly min?: number;
    readonly max?: number;
    readonly step?: number;
    readonly defaultValue: number | string;
    readonly unit?: string;
    readonly options?: readonly {
        readonly value: string;
        readonly label: string;
    }[];
}
export interface CourseStudyCalculator {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly preset: CourseStudyCalculatorPreset;
    readonly inputs: readonly CourseStudyCalculatorInput[];
    readonly notes?: readonly string[];
}
export interface CourseStudyComparisonRow {
    readonly name: string;
    readonly category: string;
    readonly badges?: readonly string[];
    readonly values: readonly string[];
    readonly takeaway: string;
    readonly itemId?: string;
}
export interface CourseStudyComparisonMatrix {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly columns: readonly string[];
    readonly rows: readonly CourseStudyComparisonRow[];
}
export interface CourseStudyIdiomPair {
    readonly id: string;
    readonly title: string;
    readonly category: string;
    readonly beforeCode: string;
    readonly afterCode: string;
    readonly whyItMatters: string;
    readonly metric?: string;
    readonly itemId?: string;
}
export interface CourseStudyIdiomTranslator {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly beforeLabel: string;
    readonly afterLabel: string;
    readonly pairs: readonly CourseStudyIdiomPair[];
}
export interface CourseStudyMemoryStep {
    readonly label: string;
    readonly explanation: string;
    readonly stack: readonly {
        readonly name: string;
        readonly value: string;
        readonly targetId?: string;
    }[];
    readonly heap: readonly {
        readonly id: string;
        readonly kind: string;
        readonly header?: string;
        readonly fields: readonly {
            readonly label: string;
            readonly value: string;
            readonly highlight?: boolean;
        }[];
    }[];
    readonly output?: string;
}
export interface CourseStudyMemoryScenario {
    readonly id: string;
    readonly title: string;
    readonly code: string;
    readonly steps: readonly CourseStudyMemoryStep[];
}
export interface CourseStudyMemoryInspector {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly scenarios: readonly CourseStudyMemoryScenario[];
}
export interface CourseStudyRefactorDrill {
    readonly id: string;
    readonly title: string;
    readonly category: string;
    readonly buggyCode: string;
    readonly symptom: string;
    readonly prompt: string;
    readonly choices: readonly {
        readonly label: string;
        readonly correct?: boolean;
        readonly fixedCode?: string;
        readonly feedback: string;
    }[];
}
export interface CourseStudyRefactorClinic {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly drills: readonly CourseStudyRefactorDrill[];
}
export interface CourseStudyReferenceCard {
    readonly id: string;
    readonly category: string;
    readonly title: string;
    readonly signature?: string;
    readonly complexity?: string;
    readonly snippet?: string;
    readonly rules: readonly string[];
    readonly gotcha?: string;
    readonly itemId?: string;
}
export interface CourseStudyReferenceDeck {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly cards: readonly CourseStudyReferenceCard[];
}
export interface CourseStudyRealWorldScenario {
    readonly id: string;
    readonly title: string;
    readonly system: string;
    readonly domain: string;
    readonly problem: string;
    readonly courseConcept: string;
    readonly architectureMove: string;
    readonly metrics: readonly string[];
    readonly itemIds?: readonly string[];
}
/** A pack's `./toolkit` export (schema 1). */
export interface CourseStudyToolkit {
    readonly schema: 1;
    readonly courseId: string;
    readonly title: string;
    readonly subtitle: string;
    readonly decisionTree: CourseStudyDecisionTree;
    readonly calculators: readonly CourseStudyCalculator[];
    readonly comparisonMatrices: readonly CourseStudyComparisonMatrix[];
    readonly idiomTranslators: readonly CourseStudyIdiomTranslator[];
    readonly memoryInspectors: readonly CourseStudyMemoryInspector[];
    readonly refactorClinics: readonly CourseStudyRefactorClinic[];
    readonly referenceDecks: readonly CourseStudyReferenceDeck[];
    readonly realWorldScenarios: readonly CourseStudyRealWorldScenario[];
}
/** One card of a pack's `./flashcards` export. */
export interface CourseStudyFlashcard {
    readonly id: string;
    readonly category: string;
    readonly topicId: string;
    readonly topicTitle: string;
    readonly front: string;
    readonly back: string;
    readonly hint?: string;
}
/** One term of a pack's `./glossary` export; `lessonId` is a catalog item id. */
export interface CourseStudyGlossaryTerm {
    readonly id: string;
    readonly term: string;
    readonly summary: string;
    readonly examples: readonly string[];
    readonly lessonId: string;
    readonly lessonTitle: string;
    readonly topicId: string;
    readonly topicTitle: string;
}
export interface CourseStudyCheatsheetSection {
    readonly topicId: string;
    readonly topicTitle: string;
    readonly summary: string;
    readonly definitions: readonly CourseStudyGlossaryTerm[];
    readonly rules: readonly {
        readonly text: string;
        readonly lessonTitle: string;
    }[];
}
/** A pack's `./cheatsheet` export. */
export interface CourseStudyCheatsheet {
    readonly courseId: string;
    readonly courseTitle: string;
    readonly sections: readonly CourseStudyCheatsheetSection[];
    readonly referenceDecks: readonly CourseStudyReferenceDeck[];
}
/** The parts of a study kit, each loaded on its own. */
export interface CourseStudyParts {
    readonly toolkit: CourseStudyToolkit;
    readonly flashcards: readonly CourseStudyFlashcard[];
    readonly glossary: readonly CourseStudyGlossaryTerm[];
    readonly cheatsheet: CourseStudyCheatsheet;
}
export type CourseStudyPart = keyof CourseStudyParts;
/** An installed course pack that ships a study kit, listed without loading it. */
export interface CourseStudyKitInfo {
    /** The course id the pack's toolkit and cheatsheet share, e.g. `golang-tiny`. */
    readonly id: string;
    readonly title: string;
    /** The npm package the kit comes from. */
    readonly packageName: string;
    /** In-app path of the course map. */
    readonly path: string;
    /**
     * Browse category ids of the course's topics. `PlatformContext.courseId` is
     * usually one of these (the open category) rather than the course id.
     */
    readonly categoryIds?: readonly string[];
    /** The editor language a language course teaches (e.g. `go`), to match `PlatformContext.language`. */
    readonly language?: string;
}
/** One card of the Tech Encyclopedia flashcard deck. */
export interface CourseStudyEncyclopediaCard {
    readonly id: string;
    readonly entryId: string;
    readonly entryName: string;
    readonly categoryId: string;
    readonly cardType: string;
    readonly front: string;
    readonly back: string;
    readonly tags: readonly string[];
    /** In-app path of the card's Tech Encyclopedia entry. */
    readonly path: string;
}
/** A Tech Encyclopedia entry's names, for linking terms to it. */
export interface CourseStudyEncyclopediaEntry {
    readonly id: string;
    readonly name: string;
    readonly aliases: readonly string[];
    /** In-app path of the entry's Tech Encyclopedia page. */
    readonly path: string;
}
/** Study content from installed course packs and the Tech Encyclopedia. */
export interface CourseStudyApi {
    /** Installed study kits. */
    readonly kits: readonly CourseStudyKitInfo[];
    /** Loads one part of a kit on first use; rejects for a kit that is not installed. */
    load<P extends CourseStudyPart>(kitId: string, part: P): Promise<CourseStudyParts[P]>;
    /** Loads the Tech Encyclopedia flashcard deck. */
    loadEncyclopediaDeck(): Promise<readonly CourseStudyEncyclopediaCard[]>;
    /** Loads the Tech Encyclopedia entries' names and aliases. */
    loadEncyclopediaEntries(): Promise<readonly CourseStudyEncyclopediaEntry[]>;
    /** In-app path that opens a lesson or problem by its catalog item id. */
    itemPath(itemId: string): string;
}
//# sourceMappingURL=courseStudy.d.ts.map

// --- entityClient.d.ts ---
import type { EntityApi, EntityListParams, EntityPage, ModuleStateStore, PlatformHost } from './host';
import type { EntityRecord } from './module';
export interface StateEntityApiOptions {
    /** Custom `host.state` key prefix; defaults to `entity:<entity>`. */
    readonly storageKey?: string | undefined;
}
/**
 * Applies `EntityListParams` (filtering, substring search, sort, and pagination)
 * to an in-memory array of entity records.
 */
export declare function queryEntityRecords<R extends EntityRecord>(records: readonly R[], params?: EntityListParams): EntityPage<R>;
/**
 * Zero-boilerplate `EntityApi` backed by `host.state` (localStorage + automatic
 * PostgreSQL cloud sync when signed in). Ideal for personal modules and quick prototypes.
 */
export declare function createStateEntityApi<R extends EntityRecord = EntityRecord>(state: ModuleStateStore, entity: string, options?: StateEntityApiOptions): EntityApi<R>;
/**
 * Smallest contract a Zod schema satisfies (`parse` throws on mismatch). Kept
 * structural so the SDK needs no zod dependency.
 */
export interface EntityResponseSchema<T> {
    parse(input: unknown): T;
}
export interface RestEntityApiOptions<R extends EntityRecord = EntityRecord> {
    /**
     * Validates every record the server returns (single records and each item of a
     * list). A body that fails rejects with an `EntityResponseError` instead of
     * reaching the table typed as `R` but shaped like anything. Write it loose so
     * unknown keys survive: the parsed record replaces the raw one.
     */
    readonly schema?: EntityResponseSchema<R> | undefined;
}
/** A 2xx body that did not match the entity's schema. Carries paths, never values. */
export declare class EntityResponseError extends Error {
    readonly code = "invalid-response";
    readonly issues: string;
    constructor(entity: string, issues: string);
}
/**
 * REST `EntityApi` client speaking standard `GET/POST/PUT/DELETE` against a module
 * backend route (e.g. `createRestEntityApi(host.fetch, 'Note', '/api/ext/study-journal/notes')`).
 */
export declare function createRestEntityApi<R extends EntityRecord = EntityRecord>(fetchFn: PlatformHost['fetch'], entity: string, basePath: string): EntityApi<R>;
export declare function createRestEntityApi<R extends EntityRecord = EntityRecord>(fetchFn: PlatformHost['fetch'], entity: string, basePath: string, options: RestEntityApiOptions<R>): EntityApi<R>;
//# sourceMappingURL=entityClient.d.ts.map

// --- host.d.ts ---
import { type ReactNode } from 'react';
import type { EntityRecord, PlatformEventMap, PlatformEventName } from './module';
import type { CourseStudyApi } from './courseStudy';
/** Query for one page of an entity's records (`POST /api/v1/entities/<entity>/filter`). */
export interface EntityListParams {
    /** One-based page. */
    readonly page?: number | undefined;
    readonly size?: number | undefined;
    readonly q?: string | undefined;
    /** `field` ascending, `-field` descending. */
    readonly sort?: string | undefined;
    readonly searchFields?: readonly string[] | undefined;
    /** Equality filter (`{ status: 'open' }`, or `{ id: { $in: [...] } }`). */
    readonly filter?: Readonly<Record<string, unknown>> | undefined;
    readonly fields?: readonly string[] | undefined;
    readonly signal?: AbortSignal | undefined;
}
export interface EntityPage<R extends EntityRecord = EntityRecord> {
    readonly items: readonly R[];
    readonly total: number;
    readonly page: number;
    readonly size: number;
    readonly hasMore: boolean;
}
/**
 * CRUD over one ERP entity (`/api/v1/entities/<entity>`), scoped to the active
 * company workspace. The server authorizes every call.
 */
export interface EntityApi<R extends EntityRecord = EntityRecord> {
    readonly entity: string;
    list(params?: EntityListParams): Promise<EntityPage<R>>;
    get(id: string, signal?: AbortSignal): Promise<R>;
    create(values: Readonly<Record<string, unknown>>): Promise<R>;
    /** `expectedUpdatedAt` makes the server refuse (412) when someone saved since. */
    update(id: string, values: Readonly<Record<string, unknown>>, expectedUpdatedAt?: string | undefined): Promise<R>;
    remove(id: string): Promise<void>;
}
export type NotifyTone = 'info' | 'good' | 'bad' | 'success' | 'error';
/** Signed-in identity snapshot exposed to every platform module. */
export interface PlatformViewer {
    readonly signedIn: boolean;
    readonly accountId: string | null;
    readonly displayName: string;
    readonly staff: boolean;
}
/** Active workspace scope (either Personal & Learning Mode or a company ERP tenant). */
export interface PlatformWorkspace {
    readonly mode: 'personal' | 'company';
    readonly tenantId: string | null;
    readonly companyId?: string | undefined;
    readonly role?: string | undefined;
}
/** Reactive route & studio context shared across modules, drawers, and panels. */
export interface PlatformContext {
    readonly route: string;
    readonly path: string;
    readonly search: string;
    readonly problemId: string | null;
    readonly lessonId: string | null;
    readonly courseId: string | null;
    readonly language: string | null;
    readonly theme: 'light' | 'dark';
    readonly canvasMode: string | null;
}
export declare const DEFAULT_PLATFORM_CONTEXT: PlatformContext;
/**
 * Unified local-first + PostgreSQL synced state store for lightweight per-user
 * module preferences, bookmarks, saved views, and drafts.
 * Automatically namespaced to the owning `moduleId` and active account session,
 * with GDPR Art. 20 export and Art. 17 erasure coverage.
 */
export interface ModuleStateStore {
    /** True when the viewer is signed in and PostgreSQL cloud sync is active. */
    readonly available: boolean;
    /** Reads a browser-local JSON value scoped to the active account (falling back to guest). */
    getLocal<T>(key: string, fallback: T): T;
    /** Writes a browser-local JSON value scoped to the active account. */
    setLocal<T>(key: string, value: T): void;
    /** Removes a browser-local key for the active account. */
    removeLocal(key: string): void;
    /** Reads a JSON value from PostgreSQL (`extension_account_storage`). */
    readCloud<T = unknown>(key: string, signal?: AbortSignal): Promise<T | null>;
    /** Writes a JSON value to PostgreSQL (`extension_account_storage`). */
    writeCloud(key: string, value: unknown, signal?: AbortSignal): Promise<boolean>;
    /** Deletes a stored key from PostgreSQL. */
    deleteCloud(key: string, signal?: AbortSignal): Promise<boolean>;
    /** Schedules a debounced PostgreSQL write (no-ops for guests). */
    scheduleWrite(key: string, value: unknown, debounceMs?: number): void;
    /**
     * Hydrates a local store from PostgreSQL once per signed-in account epoch and
     * automatically re-hydrates when the user signs in or switches accounts.
     */
    hydrate<T>(key: string, applyRemote: (remote: T, accountId: string) => void): () => void;
    /** Lists all cloud keys stored by this module for the signed-in account. */
    keys(): Promise<string[]>;
}
/**
 * The ONE host API every LinearBits module receives via `usePlatformHost()`.
 * Works identically in Personal & Learning Mode and inside a company ERP workspace.
 */
export interface PlatformHost {
    readonly moduleId: string;
    readonly viewer: PlatformViewer;
    readonly workspace: PlatformWorkspace;
    readonly context: PlatformContext;
    /** In-app navigation through the single root router. External origins are ignored. */
    readonly navigate: (path: string) => void;
    /** Shows a toast notification. */
    readonly notify: (message: string, tone?: NotifyTone) => void;
    /** `resource:action` (or bare `resource` = `resource:view`) ERP RBAC hint. */
    readonly can: (permission: string) => boolean;
    /** Reads a global or module feature flag. */
    readonly isFlagEnabled: (key: string) => boolean;
    /**
     * True when the named platform module or ERP backend module code is active
     * (checking global flags, dependency chain, and active workspace enablement).
     */
    readonly isModuleActive: (id: string) => boolean;
    /** Subscribes to a typed platform event; returns an unsubscribe function. */
    readonly on: <K extends PlatformEventName>(event: K, handler: (payload: PlatformEventMap[K]) => void) => () => void;
    /** Authenticated same-origin fetch for `/api/*` endpoints. */
    readonly fetch: (path: string, init?: RequestInit) => Promise<Response>;
    /** Calls an ERP business function (`POST /api/v1/functions/<name>`). */
    readonly callFunction: <T = unknown>(name: string, args?: Readonly<Record<string, unknown>>, signal?: AbortSignal) => Promise<T>;
    /** CRUD client for a generic ERP entity (`/api/v1/entities/<entity>`). */
    readonly entityApi: <R extends EntityRecord = EntityRecord>(entity: string) => EntityApi<R>;
    /** Scoped local-first + PostgreSQL synced state store for this module. */
    readonly state: ModuleStateStore;
    /** Installed course packs' study kits and the Tech Encyclopedia deck, loaded on first use. */
    readonly courseStudy: CourseStudyApi;
}
export declare function PlatformHostProvider({ value, children, }: {
    readonly value: PlatformHost;
    readonly children: ReactNode;
}): import("react").JSX.Element;
export declare function PlatformContextProvider({ value, children, }: {
    readonly value: PlatformContext;
    readonly children: ReactNode;
}): import("react").JSX.Element;
/** Returns the active PlatformHost; throws if called outside the LinearBits platform shell. */
export declare function usePlatformHost(): PlatformHost;
/** Returns the active PlatformHost, or null when rendered outside a module shell. */
export declare function useOptionalPlatformHost(): PlatformHost | null;
/** Reactive route & studio context inside any module component. */
export declare function usePlatformContext(): PlatformContext;
//# sourceMappingURL=host.d.ts.map

// --- hues.d.ts ---
import type { PlatformCategory } from './module';
/**
 * The unified platform palette. Every category owns one hue, set as `data-erp-hue`
 * on a host element; `erp.css` turns it into `--eh`, `--eh-2`, `--eh-grad`,
 * `--eh-soft`, `--eh-soft-2`, `--eh-line`, and `--eh-ink`, tuned for light and
 * dark themes.
 */
export declare const MODULE_HUES: readonly ["indigo", "orange", "rose", "emerald", "violet", "sky", "teal", "slate", "amber", "lime", "cyan", "fuchsia"];
export type ModuleHue = (typeof MODULE_HUES)[number];
export declare function hueForCategory(category: PlatformCategory): ModuleHue;
/** A stable hue per name so a person, warehouse, or chart series keeps its colour everywhere. */
export declare function hueForName(name: string): ModuleHue;
/** Up to two initials for a monogram tile ("Nile Coffee Co" → "NC"). */
export declare function initialsOf(name: string): string;
//# sourceMappingURL=hues.d.ts.map

// --- index.d.ts ---
export declare const LINEARBITS_SDK_VERSION = 3;
export { areBackendCodesEnabled, defineEntitySurface, defineModule, ERP_SUITE_METADATA, ERP_SUITES, isPersonalReady, moduleBackendCodes, moduleNeedsWorkspace, moduleScope, modulesOf, moduleSuite, normalizeErpSuiteId, parseErpSuitesProfile, PLATFORM_CATEGORIES, validateModule, type EntityAction, type EntityActionInput, type EntityField, type EntityFieldOption, type EntityFieldType, type EntityRecord, type EntitySurface, type ErpSuiteId, type ErpSuiteMeta, type LazyComponentModule, type ModuleAccess, type ModuleAdminModule, type ModuleCommand, type ModuleFeatureFlag, type ModuleHook, type ModuleLanguageAdapter, type ModulePage, type ModulePanel, type ModuleScope, type ModuleSearchProvider, type ModuleSearchResult, type ModuleSettingsTab, type ModuleShortcut, type ModuleStudioAction, type ModuleTone, type ModuleValidationResult, type PlatformCategory, type PlatformEventHandlers, type PlatformEventMap, type PlatformEventName, type PlatformModule, } from './module';
export type { RecordActionExtension, RecordActionProps, RecordExtension, RecordExtensionProps, RecordViewExtension, } from './module';
export { DEFAULT_PLATFORM_CONTEXT, PlatformContextProvider, PlatformHostProvider, useOptionalPlatformHost, usePlatformContext, usePlatformHost, type EntityApi, type EntityListParams, type EntityPage, type ModuleStateStore, type NotifyTone, type PlatformContext, type PlatformHost, type PlatformViewer, type PlatformWorkspace, } from './host';
export type { CourseStudyApi, CourseStudyCalculator, CourseStudyCalculatorInput, CourseStudyCalculatorPreset, CourseStudyCheatsheet, CourseStudyCheatsheetSection, CourseStudyComparisonMatrix, CourseStudyComparisonRow, CourseStudyDecisionNode, CourseStudyDecisionOption, CourseStudyDecisionTree, CourseStudyEncyclopediaCard, CourseStudyEncyclopediaEntry, CourseStudyFlashcard, CourseStudyGlossaryTerm, CourseStudyIdiomPair, CourseStudyIdiomTranslator, CourseStudyKitInfo, CourseStudyMemoryInspector, CourseStudyMemoryScenario, CourseStudyMemoryStep, CourseStudyPart, CourseStudyParts, CourseStudyRealWorldScenario, CourseStudyReferenceCard, CourseStudyReferenceDeck, CourseStudyRefactorClinic, CourseStudyRefactorDrill, CourseStudyToolkit, } from './courseStudy';
export { defineRoute, validateRoute, type RouteChangeFrequency, type RouteChrome, type RouteCommand, type RouteDefinition, type RouteFlagGate, type RouteNav, type RoutePlan, type RoutePrefetch, type RouteRedirect, type RouteSeo, type RouteSeoDisallow, type RouteSeoRow, type RouteTarget, } from './route';
export { createRestEntityApi, createStateEntityApi, queryEntityRecords, type StateEntityApiOptions, } from './entityClient';
export { isValidApiScope, moduleApiPrefixes } from './module';
export { EntityResponseError, type EntityResponseSchema, type RestEntityApiOptions, } from './entityClient';
export { hueForCategory, hueForName, initialsOf, MODULE_HUES, type ModuleHue } from './hues';
export { canAccessPermission, RBAC_ACTION_ALIASES, RBAC_RESOURCE_ALIASES, type PermissionMap, } from './rbac';
export { registerRbacAliases } from './rbac';
export type { EntityActionContext } from './module';
export type { EntityRowField, EntityRows } from './module';
export { moduleHomePath, type ModuleHomePathOptions, type ModuleNotificationEvent, } from './module';
export type { EntityDynamicDefault, EntityFormPreset, EntityRefAutoSelect, EntityStarterTemplate, } from './module';
//# sourceMappingURL=index.d.ts.map

// --- module.d.ts ---
import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { PlatformHost } from './host';
/**
 * Canonical sidebar categories across the entire LinearBits platform.
 * Every module — core app, ERP domain, tool, studio, or extension — belongs
 * to exactly one category so navigation stays predictable at any scale.
 */
export declare const PLATFORM_CATEGORIES: readonly ["Overview", "Learning", "Career", "Sales", "Customers", "Finance", "People", "Operations", "Automation", "Workspace"];
export type PlatformCategory = (typeof PLATFORM_CATEGORIES)[number];
/**
 * Canonical ERP backend domain suites matching `backend/erp/internal/suites/catalog.go`.
 * `'kernel'` is mandatory and always included in every build profile.
 */
export declare const ERP_SUITES: readonly ["kernel", "commerce", "supply", "finance", "people", "crm-ops", "analytics", "automation"];
export type ErpSuiteId = (typeof ERP_SUITES)[number];
export interface ErpSuiteMeta {
    readonly id: ErpSuiteId;
    /** Backend Go suite ID (`backend/erp/internal/suites/catalog.go`). */
    readonly backendId: string;
    /** Target PostgreSQL schema (`backend/erp/internal/suites/catalog.go`). */
    readonly schema: string;
    readonly title: string;
    readonly core: boolean;
}
export declare const ERP_SUITE_METADATA: Record<ErpSuiteId, ErpSuiteMeta>;
/** Resolves a frontend suite token (accepting backend `crmops` / `crm_ops` aliases). */
export declare function normalizeErpSuiteId(raw: string): ErpSuiteId | undefined;
/**
 * Parses `VITE_ERP_SUITES` (comma-separated suite IDs, or empty / `'all'` / `'*'`).
 * Always includes `'kernel'`. Throws on unknown suite IDs so build typos fail fast.
 */
export declare function parseErpSuitesProfile(raw?: string): ReadonlySet<ErpSuiteId>;
/**
 * Execution scope for a module:
 * - `'workspace'`: requires an active company ERP workspace (tenant).
 * - `'personal'`: works natively in Personal & Learning Mode without a tenant.
 * - `'both'`: runs in both Personal Mode and inside a company workspace.
 */
export type ModuleScope = 'personal' | 'workspace' | 'both';
/** Coarse audience gate applied before workspace RBAC permissions. */
export type ModuleAccess = 'signed-in' | 'admin' | 'adminTier' | 'jobs';
export type EntityFieldType = 'text' | 'longtext' | 'email' | 'phone' | 'url' | 'number' | 'integer' | 'money' | 'percent' | 'date' | 'datetime' | 'boolean' | 'enum' | 'ref' | 'json';
export type ModuleTone = 'neutral' | 'accent' | 'good' | 'warn' | 'bad';
export type EntityRecord = Readonly<Record<string, unknown>> & {
    readonly id?: string | undefined;
};
export interface EntityFieldOption {
    readonly value: string;
    readonly label: string;
    readonly tone?: ModuleTone | undefined;
    readonly selectable?: boolean | undefined;
}
/** Runtime-resolved creation default derived from the viewer's clock or active company workspace. */
export type EntityDynamicDefault = 'today' | 'weekStart' | 'weekEnd' | 'monthStart' | 'monthEnd' | 'yearStart' | 'yearEnd' | 'currentYear' | 'companyCurrency' | 'companyTimezone' | 'companyCountry';
/** Automatic selection policy for `ref` fields when opening a new record form. */
export type EntityRefAutoSelect = 'default' | 'sole';
/**
 * Quick-fill starter preset offered at the top of an entity create form. A
 * string value may be a moving date (`@today+30d`, `@monthEnd`,
 * `@next:mondayT09:00`) or hold one in text (`{{@month}}`).
 */
export interface EntityFormPreset {
    readonly id: string;
    readonly label: string;
    readonly description?: string | undefined;
    /** Groups the choices when there are many: "Services", "Retail". */
    readonly category?: string | undefined;
    readonly values: Readonly<Record<string, unknown>>;
}
/** One-click operational starter record offered in an entity surface's template gallery. Moving dates work as in presets. */
export interface EntityStarterTemplate {
    readonly id: string;
    readonly label: string;
    readonly description?: string | undefined;
    /** Groups the choices when there are many: "Services", "Retail". */
    readonly category?: string | undefined;
    /** Field compared case-insensitively to detect already-added rows (defaults to surface `titleField`). */
    readonly matchField?: string | undefined;
    readonly payload: Readonly<Record<string, unknown>>;
}
export interface EntityField {
    readonly key: string;
    readonly label: string;
    readonly type: EntityFieldType;
    readonly column?: boolean | undefined;
    readonly form?: boolean | 'create' | undefined;
    readonly readOnly?: boolean | undefined;
    readonly editableIn?: readonly string[] | undefined;
    readonly detail?: boolean | undefined;
    readonly required?: boolean | undefined;
    readonly options?: readonly EntityFieldOption[] | undefined;
    readonly refEntity?: string | undefined;
    /** Narrows a ref field's choices (e.g. `{ is_system_role: false }`); the entity must allow these filters. */
    readonly refFilter?: Readonly<Record<string, string | number | boolean>> | undefined;
    readonly currencyField?: string | undefined;
    readonly placeholder?: string | undefined;
    readonly hint?: string | undefined;
    readonly defaultValue?: string | number | boolean | undefined;
    /** Dynamic creation default resolved when `defaultValue` is unset on a new record. */
    readonly defaultFrom?: EntityDynamicDefault | undefined;
    /** Curated dropdown choices for a scalar field while still allowing a custom value via "Other…". */
    readonly suggestions?: readonly EntityFieldOption[] | undefined;
    /** Auto-selects the company's default (`is_default`/`is_base` or sole active) or sole active record on create forms. */
    readonly autoSelect?: EntityRefAutoSelect | undefined;
    /** Stores this target field (e.g. `'abbreviation'` on `UnitOfMeasure`) instead of `id` when picking a `refEntity`. */
    readonly refValueField?: string | undefined;
    /** A `json` field holding a list of objects: edited as rows of these sub-fields, not as JSON text. */
    readonly rows?: EntityRows | undefined;
}
/** One field of an `EntityRows` row; `when` shows, checks and saves it only for rows it holds for (values as typed). */
export interface EntityRowField extends EntityField {
    readonly when?: ((row: EntityRecord) => boolean) | undefined;
}
/**
 * A list of objects edited as rows. `toRow` maps a stored item to a row's
 * values (default: the item's own keys, or a bare value into the first field
 * when `scalar`); `toItem` maps a row's typed values back (default: the values,
 * or the first field's value when `scalar`). `check` returns why a row's typed
 * values cannot be saved.
 */
export interface EntityRows {
    readonly fields: readonly EntityRowField[];
    /** One row in a sentence: "tier" ("Add tier", "Tier 2"). */
    readonly noun: string;
    readonly scalar?: boolean | undefined;
    readonly min?: number | undefined;
    readonly max?: number | undefined;
    readonly empty?: string | undefined;
    readonly toRow?: ((item: unknown) => EntityRecord) | undefined;
    readonly toItem?: ((row: EntityRecord) => unknown) | undefined;
    readonly check?: ((row: EntityRecord, index: number, rows: readonly EntityRecord[]) => string | null) | undefined;
}
export interface EntityActionInput {
    readonly reason?: string | undefined;
    readonly value?: unknown;
}
export interface EntityAction {
    readonly id: string;
    readonly label: string;
    readonly from?: readonly string[] | undefined;
    readonly run: (record: EntityRecord, input: EntityActionInput) => Promise<unknown>;
    readonly done: string;
    readonly danger?: boolean | undefined;
    readonly permission?: string | undefined;
    readonly confirm?: string | undefined;
    readonly reason?: {
        readonly label: string;
        readonly required?: boolean | undefined;
    } | undefined;
    readonly input?: EntityField | undefined;
    /**
     * Offers the action only on records the server would accept it for now: not
     * on the viewer's own request, not on an appointment that has not started.
     * Hidden, never disabled. The server still checks every call.
     */
    readonly when?: ((record: EntityRecord, ctx: EntityActionContext) => boolean) | undefined;
    /** Record fields `when` reads; list screens fetch them with each row. */
    readonly whenFields?: readonly string[] | undefined;
    /** Why `when` hides the action, said when a bulk run skips records ("You can't approve your own request"). */
    readonly unavailableReason?: string | undefined;
}
/** Who is acting and when, for `EntityAction.when`. An id is unset until the session has it. */
export interface EntityActionContext {
    readonly userId?: string | undefined;
    /** The viewer's employee records: the session's and the open company's. */
    readonly employeeIds?: readonly string[] | undefined;
    /** The role the session acts as and, for a custom role, the role it is based on. */
    readonly roles?: readonly string[] | undefined;
    readonly now: Date;
}
export interface EntitySurface {
    readonly id: string;
    readonly entity: string;
    readonly title: string;
    readonly description?: string | undefined;
    readonly noun: string;
    readonly resource: string;
    readonly fields: readonly EntityField[];
    readonly titleField?: string | undefined;
    readonly searchFields?: readonly string[] | undefined;
    readonly defaultSort?: string | undefined;
    readonly allowCreate?: boolean | undefined;
    readonly allowEdit?: boolean | undefined;
    readonly allowDelete?: boolean | undefined;
    readonly deletableIn?: readonly string[] | undefined;
    readonly lockedWhen?: Readonly<Record<string, string | number | boolean>> | undefined;
    readonly invalidates?: readonly string[] | undefined;
    readonly baseFilter?: Readonly<Record<string, string | number | boolean>> | undefined;
    readonly statusField?: string | undefined;
    readonly statusTabs?: readonly string[] | undefined;
    readonly initialStatus?: string | undefined;
    readonly actions?: readonly EntityAction[] | undefined;
    readonly recordPage?: string | undefined;
    readonly createPage?: string | undefined;
    /** Optional sidebar & hub subsection heading inside the module. */
    readonly group?: string | undefined;
    readonly backendModules?: readonly string[] | undefined;
    /** Quick-fill form presets shown on new-record forms. */
    readonly presets?: readonly EntityFormPreset[] | undefined;
    /** Presets kept in their own chunk and read when a create form opens. Use it for more than a few. */
    readonly loadPresets?: (() => Promise<readonly EntityFormPreset[]>) | undefined;
    /** One-click starter templates installable into this entity table. */
    readonly starterTemplates?: readonly EntityStarterTemplate[] | undefined;
    /** Starters kept in their own chunk and read when their gallery opens. */
    readonly loadStarterTemplates?: (() => Promise<readonly EntityStarterTemplate[]>) | undefined;
}
export type LazyComponentModule<P = Record<string, never>> = {
    default: ComponentType<P>;
};
/** A screen contributed by a module. */
export interface ModulePage {
    /** Sub-path below the module root; `''` is the module's landing screen. */
    readonly path: string;
    readonly title: string;
    /** Canonical top-level route owned directly by a vertical app (e.g. `/learn/map`, `/jobs/search`). */
    readonly href?: string | undefined;
    /** ERP `resource:action` permission; omitted = any member. */
    readonly permission?: string | undefined;
    /** Optional site-config feature flag gating this screen. */
    readonly featureFlag?: string | undefined;
    /** Optional audience gate (`signed-in`, `admin`, `adminTier`, `jobs`). */
    readonly access?: ModuleAccess | undefined;
    /** Listed in the module's sidebar group. Defaults to true. */
    readonly nav?: boolean | undefined;
    /** Optional sidebar & hub subsection heading inside the module. */
    readonly group?: string | undefined;
    readonly icon?: LucideIcon | undefined;
    /** ERP backend module codes this page needs beyond its module's. Any one enabled is enough. */
    readonly backendModules?: readonly string[] | undefined;
    /** Lazy component loader for module-rendered screens (omitted when `href` points to a top-level vertical route). */
    readonly load?: (() => Promise<LazyComponentModule>) | undefined;
}
/** What a module's code receives on another module's record page. */
export interface RecordExtensionProps {
    /** The backend entity name, e.g. `Customer`. */
    readonly entity: string;
    readonly recordId: string;
    readonly record: EntityRecord;
    /** Call after changing something the page shows, so it reads the record again. */
    readonly onChanged: () => void;
}
/** An action also gets the way to close itself. */
export interface RecordActionProps extends RecordExtensionProps {
    readonly onClose: () => void;
}
interface RecordExtensionBase {
    readonly id: string;
    /** The backend entity whose record pages show it, e.g. `Customer`. */
    readonly entity: string;
    /** The panel's heading, the tab's name or the button's words. */
    readonly title: string;
    readonly icon?: LucideIcon | undefined;
    /** ERP `resource:action` permission; omitted = anyone who can open the record. */
    readonly permission?: string | undefined;
    /** Backend module codes it needs beyond its module's. Any one enabled is enough. */
    readonly backendModules?: readonly string[] | undefined;
}
/** A panel or a tab: its component fills a titled place the page provides. */
export interface RecordViewExtension extends RecordExtensionBase {
    readonly slot: 'panel' | 'tab';
    readonly load: () => Promise<LazyComponentModule<RecordExtensionProps>>;
}
/** A button on the record. Its component (a sheet or a dialog) mounts when pressed. */
export interface RecordActionExtension extends RecordExtensionBase {
    readonly slot: 'action';
    readonly load: () => Promise<LazyComponentModule<RecordActionProps>>;
}
/** Something a module adds to the record pages of another module. */
export type RecordExtension = RecordViewExtension | RecordActionExtension;
/** Command registered into the unified `⌘K` Command & Search Palette. */
export interface ModuleCommand {
    readonly id: string;
    readonly title: string;
    readonly subtitle?: string | undefined;
    readonly keywords?: readonly string[] | undefined;
    readonly icon?: LucideIcon | undefined;
    readonly access?: ModuleAccess | undefined;
    readonly featureFlag?: string | undefined;
    readonly run: (host: PlatformHost) => void | Promise<void>;
}
export interface ModuleSearchResult {
    readonly id: string;
    readonly title: string;
    readonly subtitle?: string | undefined;
    /** Absolute route path (e.g. `/erp/study-journal?item=two-sum`). */
    readonly path: string;
}
/** Async or sync search provider wired into the unified `⌘K` palette. */
export interface ModuleSearchProvider {
    readonly id: string;
    readonly label: string;
    readonly access?: ModuleAccess | undefined;
    readonly featureFlag?: string | undefined;
    readonly search: (query: string, host: PlatformHost) => readonly ModuleSearchResult[] | Promise<readonly ModuleSearchResult[]>;
}
/** Drawer chip mounted on the Learning Studio masthead. */
export interface ModuleStudioAction {
    readonly id: string;
    readonly label: string;
    readonly surfaces: readonly ('problem' | 'lesson')[];
    readonly icon?: LucideIcon | undefined;
    readonly access?: ModuleAccess | undefined;
    readonly featureFlag?: string | undefined;
    readonly load: () => Promise<LazyComponentModule>;
}
/** Global keyboard shortcut registered with the host shortcuts overlay. */
export interface ModuleShortcut {
    readonly id: string;
    readonly keys: string;
    readonly description: string;
    readonly access?: ModuleAccess | undefined;
    readonly featureFlag?: string | undefined;
    readonly run: (host: PlatformHost) => void | Promise<void>;
}
/** Canvas panel contributed to the Learn/Play/Visualize workspace canvas. */
export interface ModulePanel {
    readonly id: string;
    readonly title: string;
    readonly category: string;
    readonly modes: readonly ('play' | 'learn' | 'visualize')[];
    readonly icon: LucideIcon;
    readonly size: {
        readonly w: number;
        readonly estH: number;
    };
    readonly tier?: 'narrow' | 'standard' | 'wide' | 'board' | undefined;
    readonly accent?: string | undefined;
    readonly featureFlag?: string | undefined;
    readonly loadBody: () => Promise<LazyComponentModule>;
}
/** Settings tab rendered inside the platform Settings dialog. */
export interface ModuleSettingsTab {
    readonly id: string;
    readonly label: string;
    readonly featureFlag?: string | undefined;
    readonly load: () => Promise<LazyComponentModule>;
}
/** Owner/staff console module mounted in the Admin console. */
export interface ModuleAdminModule {
    readonly id: string;
    readonly title: string;
    readonly eyebrow?: string | undefined;
    readonly description: string;
    readonly capabilities?: readonly string[] | undefined;
    readonly group: string;
    readonly path: string;
    readonly icon: LucideIcon;
    readonly accent?: string | undefined;
    readonly load: () => Promise<LazyComponentModule>;
}
/** Client/module feature flag definition registered with the Admin flag workbench. */
export interface ModuleFeatureFlag {
    readonly key: string;
    readonly label: string;
    readonly description: string;
    readonly defaultOn: boolean;
    readonly group?: string | undefined;
}
/** Notification event declared by a module for the unified Notification Center & preferences. */
export interface ModuleNotificationEvent {
    readonly event: string;
    readonly label: string;
    readonly description?: string | undefined;
    readonly defaultEnabled?: boolean | undefined;
    readonly featureFlag?: string | undefined;
}
export interface PlatformEventMap {
    'route.changed': {
        readonly route: string;
        readonly path: string;
    };
    'viewer.changed': {
        readonly signedIn: boolean;
    };
    'workspace.changed': {
        readonly tenantId: string | null;
        readonly companyId?: string | undefined;
    };
    'problem.opened': {
        readonly problemId: string;
        readonly courseId?: string | null | undefined;
    };
    'problem.solved': {
        readonly problemId: string;
    };
    'lesson.completed': {
        readonly lessonId: string;
        readonly courseId?: string | null | undefined;
    };
    'language.changed': {
        readonly language: string;
    };
    'theme.changed': {
        readonly theme: 'light' | 'dark';
    };
    'run.completed': {
        readonly problemId: string | null;
        readonly language: string;
        readonly ok: boolean;
        readonly verified: boolean;
    };
    'learning.recorded': {
        readonly itemId: string;
        readonly source: string;
        readonly correct: boolean;
        readonly scorePct?: number | null | undefined;
    };
}
export type PlatformEventName = keyof PlatformEventMap;
export type PlatformEventHandlers = {
    readonly [K in PlatformEventName]?: ((payload: PlatformEventMap[K], host: PlatformHost) => void | Promise<void>) | undefined;
};
/** Headless event listener hook. */
export interface ModuleHook {
    readonly id: string;
    readonly featureFlag?: string | undefined;
    readonly on: PlatformEventHandlers;
}
/** Optional editor language support and scratch runner contributed by a module. */
export interface ModuleLanguageAdapter {
    readonly id: string;
    readonly label: string;
    readonly extensions: readonly string[];
    readonly featureFlag?: string | undefined;
    readonly loadLanguageSupport: () => Promise<unknown>;
    readonly executeScratch?: ((source: string, stdin?: string) => Promise<{
        readonly stdout: string;
        readonly stderr: string;
        readonly ok: boolean;
    }>) | undefined;
}
/**
 * The ONE canonical module manifest across all of LinearBits:
 * built-in vertical apps (Learn, Jobs, Admin), ERP business suites,
 * imported tools (Big O City, Palaces, Price Tags, Dev Tools, Docs, Games,
 * Résumé Parser), studios, and feature extensions all use this contract.
 */
export interface PlatformModule {
    readonly id: string;
    readonly title: string;
    readonly description: string;
    readonly icon: LucideIcon;
    readonly category: PlatformCategory;
    /** ERP backend suite that owns this module's data/API; defaults to `'kernel'`. */
    readonly suite?: ErpSuiteId | undefined;
    /** Sort order within its category; lower first (default 100). */
    readonly order?: number | undefined;
    /**
     * Whether the module runs in Personal Mode, requires a company workspace, or both.
     * Defaults to `'workspace'` unless explicitly opted into `'personal'` or `'both'`.
     */
    readonly scope?: ModuleScope | undefined;
    /**
     * Canonical URL root for the module. Defaults to `/erp/<id>` for ERP/workspace modules.
     * Vertical apps declare their real root directly (e.g. `/jobs`, `/learn`).
     */
    readonly basePath?: string | undefined;
    /**
     * ERP backend module codes that must be enabled for the tenant (bootstrap `plugins`).
     * Empty array = always available regardless of tenant module toggles.
     */
    readonly backendModules?: readonly string[] | undefined;
    /** Paired Pad/Go backend module name (`/api/ext/<name>/`) when applicable. */
    readonly backendApiModule?: string | undefined;
    /**
     * Extra `/api/…/` path prefixes `host.fetch` may reach besides the module's own
     * `/api/ext/<backendApiModule>/`. Each is lowercase, starts with `/api/`, and ends
     * with `/` (for example `/api/learning/`); `/api/` alone and a bare `/api/ext/`
     * are rejected by `validateModule`. Omit for a module that only talks to its own
     * backend: `host.fetch` refuses every other path.
     */
    readonly apiScopes?: readonly string[] | undefined;
    /** Other platform module IDs this module builds on; turning a dependency off turns this off. */
    readonly requires?: readonly string[] | undefined;
    /** Global site-config feature flag switch gating this module. */
    readonly featureFlag?: string | undefined;
    /** Coarse audience gate (`signed-in`, `admin`, `adminTier`, `jobs`). */
    readonly access?: ModuleAccess | undefined;
    readonly pages?: readonly ModulePage[] | undefined;
    readonly entities?: readonly EntitySurface[] | undefined;
    /** Panels, tabs and actions this module adds to other modules' record pages. */
    readonly recordExtensions?: readonly RecordExtension[] | undefined;
    readonly commands?: readonly ModuleCommand[] | undefined;
    readonly searchProviders?: readonly ModuleSearchProvider[] | undefined;
    readonly studioActions?: readonly ModuleStudioAction[] | undefined;
    readonly shortcuts?: readonly ModuleShortcut[] | undefined;
    readonly panels?: readonly ModulePanel[] | undefined;
    readonly settingsTabs?: readonly ModuleSettingsTab[] | undefined;
    readonly adminModules?: readonly ModuleAdminModule[] | undefined;
    readonly featureFlags?: readonly ModuleFeatureFlag[] | undefined;
    readonly notifications?: readonly ModuleNotificationEvent[] | undefined;
    readonly hooks?: readonly ModuleHook[] | undefined;
    readonly languages?: readonly ModuleLanguageAdapter[] | undefined;
}
export interface ModuleValidationResult {
    readonly ok: boolean;
    readonly errors: readonly string[];
}
/** True for a well-formed `apiScopes` entry: `/api/<area>/…/`, and `/api/ext/<name>/` at least. */
export declare function isValidApiScope(scope: string): boolean;
/**
 * Every `/api/…/` prefix `host.fetch` may reach for a module: its own
 * `/api/ext/<backendApiModule ?? id>/` (when well-formed) plus each valid
 * `apiScopes` entry.
 */
export declare function moduleApiPrefixes(module: Pick<PlatformModule, 'id' | 'backendApiModule' | 'apiScopes'>): readonly string[];
/** Returns every manifest validation error (empty when valid). */
export declare function validateModule(module: PlatformModule): ModuleValidationResult;
/** Validates and returns a unified `PlatformModule` manifest (throws on invalid config). */
export declare function defineModule(module: PlatformModule): PlatformModule;
/** Validates a pack's default export (one `PlatformModule` or a list of them). */
export declare function modulesOf(value: unknown, source: string): readonly PlatformModule[];
/** Validates and returns a declarative ERP entity surface. */
export declare function defineEntitySurface(surface: EntitySurface): EntitySurface;
/** Resolves a module's effective suite (`'kernel'` default). */
export declare function moduleSuite(module: PlatformModule): ErpSuiteId;
/** Resolves a module's effective execution scope (`'personal' | 'workspace' | 'both'`). */
export declare function moduleScope(module: PlatformModule): ModuleScope;
/** True when a module works in Personal & Learning Mode without a company workspace. */
export declare function isPersonalReady(module: PlatformModule): boolean;
/** Backend module codes a module needs, applying the `[id]` default for workspace modules. */
export declare function moduleBackendCodes(module: PlatformModule): readonly string[];
/** True when the module requires the embedded ERP runtime (`/api/v1`) to run. */
export declare function moduleNeedsWorkspace(module: PlatformModule): boolean;
/** True when any one of `codes` is enabled (or no codes / no enablement data). */
export declare function areBackendCodesEnabled(codes: readonly string[] | undefined, enabled: ReadonlySet<string> | undefined): boolean;
export interface ModuleHomePathOptions {
    readonly pagePath?: string | undefined;
    readonly workspaceMode?: 'personal' | 'company' | undefined;
    readonly query?: string | undefined;
}
type ModulePathTarget = Pick<PlatformModule, 'id' | 'basePath' | 'scope' | 'backendModules' | 'entities' | 'pages'>;
/**
 * Resolves the canonical URL path for a module (or module ID) across explicit
 * page `href`, `basePath`, Personal Mode (`/ext/<id>`), and ERP Workspace (`/erp/<id>`).
 */
export declare function moduleHomePath(moduleOrId: ModulePathTarget | string, options?: ModuleHomePathOptions): string;
export {};
//# sourceMappingURL=module.d.ts.map

// --- plugin/contract.d.ts ---
/**
 * The host contract version this SDK describes. It changes only when an
 * existing field, event payload, or behavior is removed or altered. Additions
 * keep the same version.
 */
export declare const HOST_API_VERSION = 1;
/** Pack `apiVersion` values this host can load. */
export declare const SUPPORTED_API_VERSIONS: readonly number[];
//# sourceMappingURL=contract.d.ts.map

// --- plugin/course-practice.d.ts ---
import type { PackLessonBook } from './lessonBook.js';
import { type LessonFigure } from './courseLessonDoodles.js';
import type { PackCurriculum, PackProblem } from './packCurriculum.js';
import type { ProblemAnimationExtensionSpec } from './types.js';
export interface PracticeExample {
    stdin: string;
    stdout: string;
}
export interface PracticeFrame {
    label: string;
    explanation: string;
    rows: readonly (readonly [label: string, values: readonly (number | string)[]])[];
}
export interface CoursePractice {
    topicId: string;
    meta: ProblemAnimationExtensionSpec['meta'];
    statement: string;
    sample: PracticeExample;
    trace: readonly PracticeFrame[];
    similar: readonly string[];
    lessonId?: string;
}
export interface PracticeReference {
    code: string;
    cases: readonly PracticeExample[];
}
export declare function coursePracticeAnimations(exercises: readonly CoursePractice[]): ProblemAnimationExtensionSpec[];
export declare function withCoursePractice(curriculum: PackCurriculum, exercises: readonly CoursePractice[], references: Readonly<Record<string, PracticeReference>>, language: NonNullable<PackProblem['solutions']>[number]['language'], notebooks?: Readonly<Record<string, LessonFigure>>): PackCurriculum;
/** Per-lesson study-row extras a course authors outside its notebooks: Animate and Games. */
export type CourseLessonStudy = Pick<PackLessonBook, 'animation' | 'game'>;
/** Adds each lesson's Animate scene and Dojo game to its book; every key must name a lesson. */
export declare function withCourseLessonStudy(curriculum: PackCurriculum, study: Readonly<Record<string, CourseLessonStudy>>): PackCurriculum;
//# sourceMappingURL=course-practice.d.ts.map

// --- plugin/courseAuthoring.d.ts ---
import type { PackLessonBook } from './lessonBook.js';
import type { PackLessonBlock } from './packCurriculum.js';
type Mutable<T> = T extends object ? {
    -readonly [K in keyof T]: Mutable<T[K]>;
} : T;
export type AuthoredLessonBlock = Mutable<PackLessonBlock>;
export interface AuthoredLesson {
    id: string;
    title: string;
    summary?: string;
    estimatedMinutes?: number;
    tags?: string[];
    blocks: AuthoredLessonBlock[];
}
export interface AuthoredCourseItem {
    id: string;
    kind: 'reading' | 'quiz';
    title?: string;
    summary?: string;
    estimatedMinutes?: number;
    prereqs?: string[];
    curriculumRole?: 'core' | 'assessment' | 'reference';
    requiredForCompletion?: boolean;
    skillIds?: string[];
    learningObjectives?: string[];
    contentVersion?: string;
    passPct?: number;
}
export interface AuthoredCourse {
    id: string;
    title: string;
    summary?: string;
    icon?: string;
    topics: {
        id: string;
        title: string;
        summary?: string;
        items: AuthoredCourseItem[];
    }[];
}
export interface AuthoredCheckpointMetadata {
    id: string;
    courseId: string;
    title: string;
    summary?: string;
    passPct: number;
    contentVersion: string;
}
export interface AuthoredCheckpoint extends AuthoredCheckpointMetadata {
    questions: {
        id: string;
        prompt: string;
        explain?: string;
        choices: {
            label: string;
            correct?: boolean;
        }[];
    }[];
}
export interface CourseChapterNavigation {
    id: string;
    title: string;
    summary: string;
    description: string;
    icon: string;
}
export interface CoursePackNavigation {
    courseId: string;
    title: string;
    summary: string;
    icon: string;
    accent: {
        c1: string;
        c2: string;
    };
    chapters: CourseChapterNavigation[];
}
export interface AuthoredCourseNavigation {
    summary: string;
    accent: CoursePackNavigation['accent'];
    chapters: Readonly<Record<string, Partial<Omit<CourseChapterNavigation, 'id'>>>>;
}
export declare function appendCourseCheckpoint(course: AuthoredCourse, checkpoint: AuthoredCheckpointMetadata, learningObjectives: string[]): AuthoredCourse;
export declare function buildCoursePackNavigation(course: AuthoredCourse, authored: AuthoredCourseNavigation): CoursePackNavigation;
export declare function buildCurriculumNavigation(course: {
    id: string;
    title: string;
    summary?: string;
    topics: readonly {
        id: string;
        title: string;
        summary?: string;
        lessons?: readonly {
            id: string;
        }[];
    }[];
}, authored: AuthoredCourseNavigation, icon?: string): CoursePackNavigation;
export declare function buildAuthoredCourseCurriculum({ packId, version, course, lessons, checkpoint, notebooks, }: {
    packId: string;
    version: string;
    course: AuthoredCourse;
    lessons: readonly AuthoredLesson[];
    checkpoint: AuthoredCheckpoint;
    notebooks: Readonly<Record<string, {
        comic?: unknown;
        [section: string]: unknown;
    }>>;
}): {
    packId: string;
    version: string;
    courses: {
        id: string;
        title: string;
        summary: string;
        topics: {
            id: string;
            title: string;
            summary: string;
            lessons: {
                prereqs: string[];
                skillIds: string[];
                learningObjectives: string[];
                contentVersion: string;
                notebookComic?: {};
                book: PackLessonBook;
                notebookContent: {
                    [section: string]: unknown;
                };
                id: string;
                title: string;
                summary?: string;
                estimatedMinutes?: number;
                tags?: string[];
                blocks: AuthoredLessonBlock[];
            }[];
            problems: never[];
            checkpoints: {
                questions: {
                    choices: {
                        id: string;
                        label: string;
                        correct: boolean;
                    }[];
                    id: string;
                    prompt: string;
                    explain?: string;
                }[];
                prereqs: string[];
                skillIds: string[];
                learningObjectives: string[];
                id: string;
                title: string;
                summary: string;
                estimatedMinutes: number;
                contentVersion: string;
            }[];
        }[];
    }[];
};
export { applyCourseItemOverrides, withChapterCheckpoints } from './coursePackHelpers.js';
export type { AuthoredChapterCheckpoint, ChapterCheckpointOptions, CourseItemOverrides, } from './coursePackHelpers.js';
//# sourceMappingURL=courseAuthoring.d.ts.map

// --- plugin/courseLessonDoodles.d.ts ---
import type { DoodleTone, PackLessonBook, PackLessonComicPanel } from './lessonBook.js';
import type { PackLesson } from './packCurriculum.js';
export interface LessonFigure {
    definition?: {
        keyword: string;
        examples: readonly string[];
    };
    anatomy?: {
        caption: string;
        lines: readonly {
            code: string;
            note?: string;
            tone?: DoodleTone;
        }[];
    };
    comic?: {
        panels: readonly PackLessonComicPanel[];
    };
}
export declare function courseLessonDoodles(lesson: PackLesson, figure: LessonFigure | undefined): NonNullable<PackLessonBook['doodles']>;
//# sourceMappingURL=courseLessonDoodles.d.ts.map

// --- plugin/coursePackHelpers.d.ts ---
import type { AuthoredCourse, AuthoredCourseItem, AuthoredLesson } from './courseAuthoring.js';
import type { PackCurriculum } from './packCurriculum.js';
export interface AuthoredChapterCheckpoint {
    readonly topicId: string;
    readonly id: string;
    readonly title: string;
    readonly summary?: string;
    readonly estimatedMinutes?: number;
    readonly contentVersion: string;
    readonly learningObjectives: readonly string[];
    readonly questions: readonly {
        readonly id: string;
        readonly prompt: string;
        readonly explain?: string;
        readonly choices: readonly {
            readonly label: string;
            readonly correct?: boolean;
        }[];
    }[];
}
export interface ChapterCheckpointOptions {
    readonly defaultEstimatedMinutes?: number;
    readonly language?: string;
    readonly useQuestionCountAsMinutes?: boolean;
}
/** Appends each chapter checkpoint to its topic after that chapter's last lesson. */
export declare function withChapterCheckpoints(curriculum: PackCurriculum, checkpoints: readonly AuthoredChapterCheckpoint[], options?: ChapterCheckpointOptions): PackCurriculum;
export interface CourseItemOverrides {
    readonly lessonContentVersions?: Readonly<Record<string, string>>;
    readonly formatReadingObjective?: (item: AuthoredCourseItem, lessonTitle: string) => string;
    readonly checkpointEstimatedMinutes?: Readonly<Record<string, number>>;
}
/** Applies per-lesson content versions, custom reading objective leads, and checkpoint durations. */
export declare function applyCourseItemOverrides(course: AuthoredCourse, lessons: readonly AuthoredLesson[], overrides: CourseItemOverrides): AuthoredCourse;
//# sourceMappingURL=coursePackHelpers.d.ts.map

// --- plugin/coursePracticeReplay.d.ts ---
import type { ProblemPlugin } from '@linear-anim/runtime/core/types';
import type { CoursePractice, PracticeExample, PracticeFrame } from './course-practice.js';
export declare function coursePracticeReplay(exercise: CoursePractice): ProblemPlugin<PracticeExample, PracticeFrame>;
//# sourceMappingURL=coursePracticeReplay.d.ts.map

// --- plugin/courseToolkit.d.ts ---
export interface CourseDecisionOption {
    readonly label: string;
    readonly nextId?: string;
    readonly result?: {
        readonly title: string;
        readonly recommendation: string;
        readonly complexity?: string;
        readonly snippet?: string;
        readonly itemIds?: readonly string[];
    };
}
export interface CourseDecisionNode {
    readonly prompt: string;
    readonly context?: string;
    readonly options: readonly CourseDecisionOption[];
}
export interface CourseDecisionTree {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly rootId: string;
    readonly nodes: Readonly<Record<string, CourseDecisionNode>>;
}
export type CourseCalculatorPreset = 'complexity-budget' | 'ds-operations' | 'system-capacity' | 'sla-availability' | 'go-slice-growth' | 'java-memory-layout' | 'math-calculus-plotter' | 'python-container-cost';
export interface CourseCalculatorInput {
    readonly id: string;
    readonly label: string;
    readonly kind: 'range' | 'number' | 'select';
    readonly min?: number;
    readonly max?: number;
    readonly step?: number;
    readonly defaultValue: number | string;
    readonly unit?: string;
    readonly options?: readonly {
        readonly value: string;
        readonly label: string;
    }[];
}
export interface CourseCalculatorSpec {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly preset: CourseCalculatorPreset;
    readonly inputs: readonly CourseCalculatorInput[];
    readonly notes?: readonly string[];
}
export interface CourseComparisonRow {
    readonly name: string;
    readonly category: string;
    readonly badges?: readonly string[];
    readonly values: readonly string[];
    readonly takeaway: string;
    readonly itemId?: string;
}
export interface CourseComparisonMatrix {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly columns: readonly string[];
    readonly rows: readonly CourseComparisonRow[];
}
export interface CourseIdiomPair {
    readonly id: string;
    readonly title: string;
    readonly category: string;
    readonly beforeCode: string;
    readonly afterCode: string;
    readonly whyItMatters: string;
    readonly metric?: string;
    readonly itemId?: string;
}
export interface CourseIdiomTranslator {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly beforeLabel: string;
    readonly afterLabel: string;
    readonly pairs: readonly CourseIdiomPair[];
}
export interface CourseMemoryStep {
    readonly label: string;
    readonly explanation: string;
    readonly stack: readonly {
        readonly name: string;
        readonly value: string;
        readonly targetId?: string;
    }[];
    readonly heap: readonly {
        readonly id: string;
        readonly kind: string;
        readonly header?: string;
        readonly fields: readonly {
            readonly label: string;
            readonly value: string;
            readonly highlight?: boolean;
        }[];
    }[];
    readonly output?: string;
}
export interface CourseMemoryScenario {
    readonly id: string;
    readonly title: string;
    readonly code: string;
    readonly steps: readonly CourseMemoryStep[];
}
export interface CourseMemoryInspector {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly scenarios: readonly CourseMemoryScenario[];
}
export interface CourseRefactorDrill {
    readonly id: string;
    readonly title: string;
    readonly category: string;
    readonly buggyCode: string;
    readonly symptom: string;
    readonly prompt: string;
    readonly choices: readonly {
        readonly label: string;
        readonly correct?: boolean;
        readonly fixedCode?: string;
        readonly feedback: string;
    }[];
}
export interface CourseRefactorClinic {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly drills: readonly CourseRefactorDrill[];
}
export interface CourseReferenceCard {
    readonly id: string;
    readonly category: string;
    readonly title: string;
    readonly signature?: string;
    readonly complexity?: string;
    readonly snippet?: string;
    readonly rules: readonly string[];
    readonly gotcha?: string;
    readonly itemId?: string;
}
export interface CourseReferenceDeck {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly cards: readonly CourseReferenceCard[];
}
export interface CourseRealWorldScenario {
    readonly id: string;
    readonly title: string;
    readonly system: string;
    readonly domain: string;
    readonly problem: string;
    readonly courseConcept: string;
    readonly architectureMove: string;
    readonly metrics: readonly string[];
    readonly itemIds?: readonly string[];
}
export interface CourseToolkit {
    readonly schema: 1;
    readonly courseId: string;
    readonly title: string;
    readonly subtitle: string;
    readonly decisionTree: CourseDecisionTree;
    readonly calculators: readonly CourseCalculatorSpec[];
    readonly comparisonMatrices: readonly CourseComparisonMatrix[];
    readonly idiomTranslators: readonly CourseIdiomTranslator[];
    readonly memoryInspectors: readonly CourseMemoryInspector[];
    readonly refactorClinics: readonly CourseRefactorClinic[];
    readonly referenceDecks: readonly CourseReferenceDeck[];
    readonly realWorldScenarios: readonly CourseRealWorldScenario[];
}
export declare function defineCourseToolkit(toolkit: CourseToolkit): CourseToolkit;
export declare function validateCourseToolkit(toolkit: CourseToolkit): {
    ok: boolean;
    errors: string[];
};
//# sourceMappingURL=courseToolkit.d.ts.map

// --- plugin/index.d.ts ---
import type { LanguageAdapterSpec, LinearPadPluginPack, ProblemAnimationExtensionSpec, ProblemVariantSpec } from './types.js';
export type * from './types.js';
export type { PackCurriculum } from './packCurriculum.js';
export type { PackLesson, PackLessonBlock } from './packCurriculum.js';
export type { PackProblem } from './packCurriculum.js';
export type { PackCourseMigration } from './packCurriculum.js';
export { appendCourseCheckpoint, applyCourseItemOverrides, buildAuthoredCourseCurriculum, buildCoursePackNavigation, buildCurriculumNavigation, withChapterCheckpoints, } from './courseAuthoring.js';
export type { AuthoredChapterCheckpoint, AuthoredCheckpoint, AuthoredCheckpointMetadata, AuthoredCourse, AuthoredCourseItem, AuthoredCourseNavigation, AuthoredLesson, AuthoredLessonBlock, ChapterCheckpointOptions, CourseChapterNavigation, CourseItemOverrides, CoursePackNavigation, } from './courseAuthoring.js';
export { buildLanguageCurriculum } from './languageCurriculum.js';
export type { LanguageCurriculumOptions } from './languageCurriculum.js';
export { defineCourseToolkit, validateCourseToolkit } from './courseToolkit.js';
export type { CourseCalculatorInput, CourseCalculatorPreset, CourseCalculatorSpec, CourseComparisonMatrix, CourseComparisonRow, CourseDecisionNode, CourseDecisionOption, CourseDecisionTree, CourseIdiomPair, CourseIdiomTranslator, CourseMemoryInspector, CourseMemoryScenario, CourseMemoryStep, CourseRealWorldScenario, CourseRefactorClinic, CourseRefactorDrill, CourseReferenceCard, CourseReferenceDeck, CourseToolkit, } from './courseToolkit.js';
export { buildMicroCodingCourse, buildMicroCodingLessons, buildMicroCodingTopics, microCodingConceptCoverage, } from './microCodingAuthoring.js';
export type { MicroCodingConceptCoverage, MicroCodingConceptSources, MicroCodingLanguage, MicroCodingLessonSpec, MicroCodingTopicSpec, } from './microCodingAuthoring.js';
export type * from './lessonBook.js';
export { validateLanguageAdapter, validateLanguageAdapterExtras, validatePluginPack, validateProblemAnimation, validateProblemVariant, } from './validators.js';
export { buildModuleRegistry, buildPluginRegistry } from './registry.js';
export type { HostModuleSpec, ModuleRegistryOptions, PluginPackEntry } from './registry.js';
export { HOST_API_VERSION, SUPPORTED_API_VERSIONS } from './contract.js';
export { definePlugin, isPluginManifest, validatePlugin } from './manifest.js';
export type { PluginKind, PluginManifest, PluginValidationResult } from './manifest.js';
export declare function defineProblemAnimation(spec: ProblemAnimationExtensionSpec): ProblemAnimationExtensionSpec;
export declare function defineProblemVariant(spec: ProblemVariantSpec): ProblemVariantSpec;
export declare function defineLanguageAdapter(spec: LanguageAdapterSpec): LanguageAdapterSpec;
export declare function definePluginPack(pack: LinearPadPluginPack): LinearPadPluginPack;
//# sourceMappingURL=index.d.ts.map

// --- plugin/languageCurriculum.d.ts ---
import { buildAuthoredCourseCurriculum, withChapterCheckpoints } from './courseAuthoring.js';
import { withCourseLessonStudy, withCoursePractice } from './course-practice.js';
import type { PackCurriculum } from './packCurriculum.js';
type PracticeArgs = Parameters<typeof withCoursePractice>;
type Source = Omit<Parameters<typeof buildAuthoredCourseCurriculum>[0], 'packId' | 'version'>;
export interface LanguageCurriculumOptions {
    packId: string;
    version: string;
    source: Source & {
        notebooks: NonNullable<PracticeArgs[4]>;
    };
    migrations: NonNullable<PackCurriculum['migrations']>;
    language: PracticeArgs[3];
    chapterCheckpoints: Parameters<typeof withChapterCheckpoints>[1];
    chapterOptions?: Parameters<typeof withChapterCheckpoints>[2];
    practice: PracticeArgs[1];
    practiceReferences: PracticeArgs[2];
    lessonStudy: Parameters<typeof withCourseLessonStudy>[1];
}
export declare function buildLanguageCurriculum(options: LanguageCurriculumOptions): PackCurriculum;
export {};
//# sourceMappingURL=languageCurriculum.d.ts.map

// --- plugin/lessonBook.d.ts ---
/**
 * The lesson book: what turns a course lesson into the same two-page notebook
 * book a Linear Pad problem opens in. The left page is the lesson's text, the
 * right page its code; the masthead carries the study row a problem has
 * (Animate, Memory Room, Games, Similar, Doodles, Quiz), each shown only when
 * the lesson supplies it.
 *
 * Doodle types mirror Linear Pad's doodle explainer engine. Linear Pad checks
 * at build time that they stay identical, so a scene that type-checks here
 * renders there. Caption text (`DoodleRichText`) supports `[[tone|words]]`
 * highlights and `**words**` emphasis, nothing else.
 */
export type DoodleTone = 'pink' | 'blue' | 'orange' | 'green' | 'purple' | 'teal' | 'yellow' | 'red';
export type DoodleInk = DoodleTone | 'ink' | 'faint';
export type DoodleRichText = string;
/** A box value: a number or a very short string (≤ 4 characters). */
export type DoodleCell = number | string;
export type DoodleIcon = 'person' | 'robot' | 'house' | 'building' | 'door' | 'key' | 'lock' | 'coin' | 'gem' | 'gift' | 'box' | 'backpack' | 'book' | 'clock' | 'flag' | 'map' | 'tree' | 'mountain' | 'island' | 'water' | 'rocket' | 'car' | 'stairs' | 'chart' | 'magnifier' | 'bulb' | 'ticket' | 'puzzle' | 'letters' | 'bomb' | 'crown' | 'bottle' | 'cards' | 'shelf' | 'phone' | 'trophy' | 'calendar' | 'dice' | 'server' | 'folder' | 'camera' | 'roller' | 'chain' | 'scroll' | 'plates' | 'scale' | 'envelope' | 'tictactoe';
/** A short boxed fact under the drawing: label ≤ 12, value ≤ 20. */
export interface DoodleBoardChip {
    label: string;
    value: string;
    tone?: DoodleTone;
}
/** Queue / stack / list under the drawing: label ≤ 8, ≤ 8 items of ≤ 4 chars. */
export interface DoodleStrip {
    label: string;
    items: string[];
}
/** One handwritten line at the bottom of the drawing (≤ 64). */
export interface DoodleSay {
    text: string;
    tone?: DoodleInk;
}
export interface DoodleStoryScene {
    kind: 'story';
    headline?: string;
    props: {
        icon: DoodleIcon;
        label: string;
        sub?: string;
        tone: DoodleTone;
        badge?: string;
    }[];
    arrows?: {
        from: number;
        to: number;
        label?: string;
        tone?: DoodleInk;
        dashed?: boolean;
    }[];
    footer?: string;
}
export interface DoodleCardsScene {
    kind: 'cards';
    headline?: string;
    cards: {
        title: string;
        lines: string[];
        value?: string;
        tone: DoodleTone;
        icon?: DoodleIcon;
        wins?: boolean;
    }[];
    footer?: string;
}
export interface DoodleGrowthScene {
    kind: 'growth';
    headline?: string;
    rows: {
        left: string;
        right: string;
    }[];
    icon?: DoodleIcon;
    mood?: 'happy' | 'worried' | 'dizzy';
    footer?: string;
}
export interface DoodleArrayFrame {
    hint: string;
    values?: DoodleCell[][];
    fresh?: boolean;
    pointers?: {
        row?: number;
        at: number;
        label: string;
        tone: DoodleTone;
    }[];
    marks?: {
        row?: number;
        from: number;
        to?: number;
        tone: DoodleInk;
        style?: 'fill' | 'ring' | 'cross' | 'bracket' | 'done' | 'water';
        level?: number;
    }[];
    hops?: {
        row?: number;
        from: number;
        to: number;
        tone: DoodleTone;
        label?: string;
        both?: boolean;
    }[];
    links?: {
        from: [number, number];
        to: [number, number];
        tone: DoodleTone;
        label?: string;
    }[];
    strip?: DoodleStrip;
    board?: DoodleBoardChip[];
    say?: DoodleSay;
}
export interface DoodleArrayScene {
    kind: 'array';
    headline?: string;
    display?: 'cells' | 'bars';
    rows: {
        label?: string;
        values: DoodleCell[];
        showIndex?: boolean;
    }[];
    showIndex?: boolean;
    frames: DoodleArrayFrame[];
}
export interface DoodleGridFrame {
    hint: string;
    values?: DoodleCell[][];
    fresh?: boolean;
    marks?: {
        r: number;
        c: number;
        r2?: number;
        c2?: number;
        tone: DoodleInk;
        style?: 'fill' | 'ring' | 'cross' | 'done';
    }[];
    arrows?: {
        from: [number, number];
        to: [number, number];
        tone: DoodleTone;
        label?: string;
    }[];
    path?: {
        cells: [number, number][];
        tone: DoodleTone;
    };
    strip?: DoodleStrip;
    board?: DoodleBoardChip[];
    say?: DoodleSay;
}
export interface DoodleGridScene {
    kind: 'grid';
    headline?: string;
    rowLabels?: string[];
    colLabels?: string[];
    cells: DoodleCell[][];
    gaps?: {
        cols?: number[];
        rows?: number[];
    };
    frames: DoodleGridFrame[];
}
export interface DoodleGraphFrame {
    hint: string;
    nodes?: Record<string, 'current' | 'visited' | 'frontier' | 'done' | 'dim'>;
    tones?: Record<string, DoodleTone>;
    tags?: Record<string, string>;
    labels?: Record<string, string>;
    halos?: Record<string, number>;
    hide?: string[];
    edges?: {
        from: string;
        to: string;
        tone: DoodleInk;
        style?: 'bold' | 'dashed' | 'cross';
    }[];
    strip?: DoodleStrip;
    board?: DoodleBoardChip[];
    say?: DoodleSay;
}
export interface DoodleGraphScene {
    kind: 'graph';
    headline?: string;
    directed?: boolean;
    nodes: {
        id: string;
        x: number;
        y: number;
    }[];
    edges: {
        from: string;
        to: string;
        weight?: number | string;
        hidden?: boolean;
        directed?: boolean;
    }[];
    frames: DoodleGraphFrame[];
}
/** One curve of a plot, already sampled: 2–240 [x, y] points in drawing order. */
export interface DoodlePlotCurve {
    points: [number, number][];
    tone: DoodleTone;
    /** ≤ 14, written beside the curve's last point. */
    label?: string;
    dashed?: boolean;
}
/**
 * One frame of a plot. Like every doodle frame it describes its overlays from
 * scratch; the curves stay put.
 */
export interface DoodlePlotFrame {
    hint: string;
    /** Curves (by index) drawn in this frame. Default: all of them. */
    show?: number[];
    /** Dots; `open` draws a hollow dot (a hole in the graph). label ≤ 12 */
    points?: {
        x: number;
        y: number;
        tone: DoodleTone;
        label?: string;
        open?: boolean;
    }[];
    /** Straight lines: a secant, a tangent, a guide down to an axis. label ≤ 12 */
    segments?: {
        from: [number, number];
        to: [number, number];
        tone: DoodleInk;
        label?: string;
        dashed?: boolean;
    }[];
    /** Upright boxes standing on y = 0 (Riemann rectangles); ≤ 48. */
    bars?: {
        x: number;
        width: number;
        height: number;
        tone: DoodleTone;
    }[];
    /** Shades the area between a curve and y = 0 from x = from to x = to. */
    shade?: {
        curve: number;
        from: number;
        to: number;
        tone: DoodleTone;
    };
    board?: DoodleBoardChip[];
    say?: DoodleSay;
}
/** A function graph on labelled axes: limits, slopes, areas, extrema. */
export interface DoodlePlotScene {
    kind: 'plot';
    headline?: string;
    /** Axis ranges in plot units; labels ≤ 6. */
    x: {
        min: number;
        max: number;
        label?: string;
    };
    y: {
        min: number;
        max: number;
        label?: string;
    };
    curves: DoodlePlotCurve[];
    frames: DoodlePlotFrame[];
}
export type DoodleCodeRole = 'setup' | 'guard' | 'loop' | 'branch' | 'lookup' | 'store' | 'update' | 'move' | 'compare' | 'sort' | 'recurse' | 'push' | 'pop' | 'result';
export interface DoodleCodeScene {
    kind: 'code';
    /** One of the lesson's `code` blocks, verbatim. */
    code: string;
    notes: {
        match: string;
        note: string;
        tone: DoodleTone;
        role?: DoodleCodeRole;
        why?: DoodleRichText;
    }[];
    cost: {
        time: string;
        space: string;
    };
}
export type DoodleScene = DoodleStoryScene | DoodleCardsScene | DoodleGrowthScene | DoodleArrayScene | DoodleGridScene | DoodleGraphScene | DoodlePlotScene | DoodleCodeScene;
/** Scenes that play frame by frame; an animation uses one of these. */
export type DoodleFramedScene = DoodleArrayScene | DoodleGridScene | DoodleGraphScene | DoodlePlotScene;
export interface DoodleStep {
    /** kebab-case, unique in its explainer. */
    id: string;
    /** Trail name, ≤ 22. */
    label: string;
    /** ≤ 42. */
    title: string;
    tone: DoodleTone;
    /** 1–3 paragraphs, each ≤ 280 characters. */
    body: DoodleRichText[];
    /** Sticky note, ≤ 160. */
    note?: DoodleRichText;
    scene: DoodleScene;
}
/** A two-character comic: the first panel is speaker `a`, the second `b`. */
export interface PackLessonComicPanel {
    speaker: 'a' | 'b';
    mood: 'happy' | 'smug' | 'worried';
    code: string;
    output: string;
    bubble: string;
}
export interface PackLessonQuizQuestion {
    prompt: string;
    /** 2–4 choices. */
    choices: readonly string[];
    answerIndex: number;
    explanation: string;
}
export type PackLessonNotebookTone = 'pink' | 'blue' | 'orange' | 'green' | 'purple';
export interface PackLessonAnatomyLine {
    code: string;
    note?: string;
    tone?: PackLessonNotebookTone;
}
export interface PackLessonAnatomy {
    title: string;
    lines: readonly PackLessonAnatomyLine[];
    caption: string;
}
export interface PackLessonNestedCircles {
    title: string;
    outer: string;
    chain: readonly string[];
    aside: string;
    caption: string;
}
export interface PackLessonVerbFlowEntry {
    verb: string;
    value: string;
    render: string;
    tone: PackLessonNotebookTone;
}
export interface PackLessonVerbFlow {
    title: string;
    format: string;
    verbs: readonly PackLessonVerbFlowEntry[];
    output: string;
    caption: string;
}
/**
 * Optional study material a lesson brings to its book. Text and code stay in
 * `blocks`; everything here is extra and appears only when supplied.
 */
export interface PackLessonBook {
    /** Definition box around the lesson's first paragraph: the bold keyword and 1–4 short examples (≤ 32 chars). */
    definition?: {
        keyword: string;
        examples: readonly string[];
    };
    /** Annotated code anatomy diagram rendered above the lesson's syntax cheat-sheet table. */
    anatomy?: PackLessonAnatomy;
    /** Nested-circles call/evaluation chain diagram rendered beside the anatomy figure. */
    nestedCircles?: PackLessonNestedCircles;
    /** Format-verb flow diagram rendered beneath the lesson's primary runnable code block. */
    verbFlow?: PackLessonVerbFlow;
    /** Two-panel comic drawn over the lesson's first `warn` callout. */
    comic?: {
        title: string;
        panels: readonly [PackLessonComicPanel, PackLessonComicPanel];
    };
    /** "Check your knowledge" quiz on the masthead: 3–6 questions. */
    quiz?: readonly PackLessonQuizQuestion[];
    /** Animate: one framed doodle scene (2–16 frames) the learner plays like a problem's animation. */
    animation?: DoodleStep;
    /** Doodles: a 5–12 step doodle explainer ending on one of the lesson's code blocks. */
    doodles?: {
        title: string;
        kicker: string;
        steps: readonly DoodleStep[];
    };
    /** Games: a Linear Pad Dojo game id that drills the lesson's idea. */
    game?: string;
    /** Similar: 1–6 item ids, in this pack or Linear Pad's catalog, that teach a related idea. */
    similar?: readonly string[];
}
//# sourceMappingURL=lessonBook.d.ts.map

// --- plugin/manifest.d.ts ---
/**
 * Lightweight content-pack manifest (`definePlugin`) for curriculum,
 * encyclopedia, editorial article, and animation content packs. Exported from
 * `@linearbits/sdk/plugin` next to the full pack contract (`definePluginPack`).
 */
export type PluginKind = 'course' | 'content' | 'animations' | 'encyclopedia' | 'editorial' | 'pack';
export interface PluginManifest<TContent = unknown> {
    readonly id: string;
    readonly apiVersion: 1;
    readonly version: string;
    readonly kind?: PluginKind;
    readonly displayName?: string;
    readonly description?: string;
    readonly requires?: readonly string[];
    readonly content?: TContent;
}
export interface PluginValidationResult {
    readonly ok: boolean;
    readonly errors: readonly string[];
}
export declare function isPluginManifest(candidate: unknown): candidate is PluginManifest;
export declare function definePlugin<TManifest extends PluginManifest>(manifest: TManifest): TManifest;
export declare function validatePlugin(candidate: unknown): PluginValidationResult;
//# sourceMappingURL=manifest.d.ts.map

// --- plugin/microCodingAuthoring.d.ts ---
import type { AuthoredCourse as CourseDef, AuthoredLesson as LessonDef } from './courseAuthoring.js';
export type MicroCodingConceptSources = Readonly<Record<string, Partial<Record<MicroCodingLanguage, string[]>>>>;
export type MicroCodingLanguage = 'java' | 'python';
type MicroCodingFacet = 'backtracking' | 'bfs' | 'binary-search' | 'bits' | 'dp' | 'grid' | 'heap' | 'linked-list' | 'maps' | 'monotonic' | 'prefix' | 'queue' | 'recursion' | 'sorting' | 'tree' | 'trie' | 'two-pointers' | 'union-find';
export interface MicroCodingTopicSpec {
    id: string;
    title: string;
    summary: string;
}
export interface MicroCodingLessonSpec {
    id: string;
    topicId: string;
    title: string;
    summary: string;
    estimatedMinutes: number;
    tags?: string[];
    facet?: MicroCodingFacet;
    intro: string;
    syntax: Array<[string, string]>;
    code: string;
    expectedStdout: string;
    challenge: string;
    seenIn: string;
    variations: string[];
    warning?: string;
    keyPoints: string[];
}
export interface MicroCodingConceptCoverage {
    conceptKey: string;
    facet: MicroCodingFacet;
    sourceProblemIds: string[];
}
export declare function microCodingConceptCoverage(language: MicroCodingLanguage, sources: MicroCodingConceptSources): MicroCodingConceptCoverage[];
export declare function buildMicroCodingLessons(language: MicroCodingLanguage, displayLanguage: string, specs: readonly MicroCodingLessonSpec[], sources: MicroCodingConceptSources): LessonDef[];
export declare function buildMicroCodingTopics(topicSpecs: readonly MicroCodingTopicSpec[], lessonSpecs: readonly MicroCodingLessonSpec[]): Array<MicroCodingTopicSpec & {
    lessonIds: string[];
}>;
export declare function buildMicroCodingCourse({ id, title, summary, icon, language, contentVersion, topics, lessons, }: {
    id: string;
    title: string;
    summary: string;
    icon: string;
    language: MicroCodingLanguage;
    contentVersion: string;
    topics: ReadonlyArray<MicroCodingTopicSpec & {
        lessonIds: string[];
    }>;
    lessons: readonly LessonDef[];
}): CourseDef;
export {};
//# sourceMappingURL=microCodingAuthoring.d.ts.map

// --- plugin/packCurriculum.d.ts ---
import type { PackLessonBook } from './lessonBook.js';
/** Inline text supports **bold**, _em_, `code`, ==highlight==, and [label](https://…). */
export type PackLessonBlock = {
    kind: 'heading';
    level: 2 | 3;
    text: string;
} | {
    kind: 'prose';
    text: string;
} | {
    kind: 'callout';
    tone: 'note' | 'remember' | 'warn';
    title?: string;
    text: string;
} | {
    kind: 'code';
    id?: string;
    lang: string;
    code: string;
    caption?: string;
    run?: {
        stdin?: string;
        expectedStdout?: string;
        challenge?: string;
    };
} | {
    kind: 'list';
    ordered?: boolean;
    items: readonly string[];
} | {
    kind: 'steps';
    steps: readonly {
        title?: string;
        caption: string;
    }[];
} | {
    kind: 'keyPoints';
    points: readonly string[];
} | {
    kind: 'divider';
} | {
    kind: 'image';
    src: string;
    alt?: string;
    caption?: string;
    width?: number;
    height?: number;
} | {
    kind: 'table';
    withHeadings?: boolean;
    rows: readonly (readonly string[])[];
};
export interface PackLesson {
    id: string;
    title: string;
    summary?: string;
    estimatedMinutes?: number;
    contentVersion: string;
    learningObjectives?: readonly string[];
    /** IDs of items in this pack a learner finishes first. */
    prereqs?: readonly string[];
    blocks: readonly PackLessonBlock[];
    /**
     * Study extras for the lesson's two-page book. Every lesson needs a `prose`
     * block (the text page) and a `code` block (the code page); the book adds
     * the problem-style study row on top.
     */
    book?: PackLessonBook;
}
export interface PackCurriculum {
    packId: string;
    version: string;
    migrations?: readonly PackCourseMigration[];
    courses: readonly {
        id: string;
        title: string;
        summary?: string;
        topics: readonly {
            id: string;
            title: string;
            summary?: string;
            /** Readings shown before the topic's problems and checkpoints, in this order. */
            lessons?: readonly PackLesson[];
            problems: readonly {
                id: string;
                narrative?: string;
                prereqs?: readonly string[];
                solutions?: readonly {
                    language: 'go' | 'java' | 'python';
                    file: string;
                    code: string;
                }[];
                requiredForCompletion?: boolean;
                /** A reference explainer served under the same access rules as its solution. */
                doodles?: NonNullable<PackLessonBook['doodles']> & {
                    itemId: string;
                };
            }[];
            checkpoints?: readonly {
                id: string;
                title: string;
                contentVersion: string;
                prereqs?: readonly string[];
                questions: readonly {
                    id: string;
                    prompt: string;
                    explain?: string;
                    choices: readonly {
                        id: string;
                        label: string;
                        correct: boolean;
                    }[];
                }[];
            }[];
        }[];
    }[];
}
export type PackProblem = PackCurriculum['courses'][number]['topics'][number]['problems'][number];
export type PackCourseMigration = {
    id: string;
    kind: 'adopt-course';
    courseId: string;
} | {
    id: string;
    kind: 'move-course-progress';
    sourceCourseId: string;
    courseId: string;
    items: readonly {
        from: string;
        to: string;
    }[];
    topics?: readonly {
        from: string;
        to: string;
    }[];
    drafts?: readonly {
        from: string;
        to: string;
    }[];
} | {
    id: string;
    /**
     * Renames lessons and checkpoints this pack released: each `from` has
     * left the pack, and learner progress on it moves to `to`, a lesson or
     * checkpoint of `courseId`. Problem and course IDs cannot be renamed.
     */
    kind: 'rename-items';
    courseId: string;
    items: readonly {
        from: string;
        to: string;
    }[];
    drafts?: readonly {
        from: string;
        to: string;
    }[];
};
//# sourceMappingURL=packCurriculum.d.ts.map

// --- plugin/registry.d.ts ---
import type { LanguageAdapterSpec, LinearPadPluginPack } from './types.js';
export interface PluginPackEntry {
    source: string;
    pack: LinearPadPluginPack;
}
/**
 * A module built into the host app, such as Linear Pad's `jobs` or `billing`.
 * Packs may name it in `requires`, no pack may take its ID, and it is active
 * while its host `flag` is on.
 */
export interface HostModuleSpec {
    id: string;
    /** Host flag key that switches the module, read with `isFlagEnabled`. */
    flag: string;
}
export interface ModuleRegistryOptions {
    /** Language IDs the host editor already owns. */
    reservedLanguages?: readonly string[];
    /** Host modules packs may require; `isPackActive` also answers for them. */
    hostModules?: readonly HostModuleSpec[];
}
export declare function buildPluginRegistry(entries: readonly PluginPackEntry[], reservedLanguages?: readonly string[]): {
    /** Every pack, each listed after the packs it `requires`. */
    packs: readonly LinearPadPluginPack[];
    languages: readonly LanguageAdapterSpec[];
    getLanguageAdapter(id: string): LanguageAdapterSpec | undefined;
    /**
     * True when the pack is installed and every module it requires is active; a
     * host module is active while its flag is on.
     */
    isPackActive(id: string, isFlagEnabled: (key: string) => boolean): boolean;
};
/**
 * `buildPluginRegistry` for a host with built-in modules: packs may name a host
 * module in `requires`, and `isPackActive(id)` reports a host module as active
 * while its flag is on.
 */
export declare function buildModuleRegistry(entries: readonly PluginPackEntry[], { reservedLanguages, hostModules }?: ModuleRegistryOptions): {
    /** Every pack, each listed after the packs it `requires`. */
    packs: readonly LinearPadPluginPack[];
    languages: readonly LanguageAdapterSpec[];
    getLanguageAdapter(id: string): LanguageAdapterSpec | undefined;
    /**
     * True when the pack is installed and every module it requires is active; a
     * host module is active while its flag is on.
     */
    isPackActive(id: string, isFlagEnabled: (key: string) => boolean): boolean;
};
//# sourceMappingURL=registry.d.ts.map

// --- plugin/testing.d.ts ---
import type { LinearPadPluginPack } from './types.js';
/**
 * Runs every structural, namespace, and registry-collision check on a `LinearPadPluginPack`,
 * throwing a detailed error if anything violates the Linear Pad extension contract.
 */
export declare function assertValidPluginPack(pack: LinearPadPluginPack, options?: {
    reservedLanguages?: readonly string[];
}): LinearPadPluginPack;
//# sourceMappingURL=testing.d.ts.map

// --- plugin/types.d.ts ---
import type { ProblemPlugin } from '@linear-anim/runtime/core/types';
export type PluginDifficulty = 'Easy' | 'Medium' | 'Hard';
export interface ProblemVariantSpec {
    problemId: string;
    animations: readonly string[];
    default?: string;
    labels?: Readonly<Record<string, string>>;
}
export interface ProblemAnimationExtensionSpec {
    meta: {
        id: string;
        title: string;
        difficulty: PluginDifficulty;
        tags: readonly string[];
        summary: string;
        timeComplexity?: string;
        spaceComplexity?: string;
    };
    load: () => Promise<ProblemPlugin<any, any>>;
    study?: {
        doodles?: boolean;
        /** Other problem IDs owned by this pack, in teaching order. */
        similar?: readonly string[];
        brief?: {
            statement: string;
            example: {
                stdin: string;
                stdout: string;
            };
        };
    };
}
export type ExtensionLanguageFamily = 'web' | 'script' | 'systems' | 'jvm' | 'other';
export type ExtensionLanguageTone = 'accent' | 'good' | 'team1' | 'team2';
export interface ExtensionScratchRunRequest {
    readonly code: string;
    readonly stdin?: string;
    readonly timeoutMs?: number;
}
export interface ExtensionScratchRunResult {
    readonly ok: boolean;
    readonly stdout: string;
    readonly stderr: string;
    readonly exitCode: number | null;
    readonly timeMs: number;
    readonly error?: string;
}
export interface LanguageAdapterSpec {
    id: string;
    label: string;
    aliases?: readonly string[];
    fileExtension: string;
    /** Compact 1-4 character monogram shown in language selectors (e.g. `SQL`, `Lua`). */
    short?: string;
    /** One-line runtime or dialect hint shown beneath the language title. */
    subtitle?: string;
    /** Grouping lane in language pickers; defaults to `'other'`. */
    family?: ExtensionLanguageFamily;
    /** Visual accent token for language badges; defaults to `'accent'`. */
    tone?: ExtensionLanguageTone;
    /** Single-line comment prefix (e.g. `'//'`, `'#'`, `'--'`) used by editor & TypeAlong. */
    lineComment?: string;
    /** Default scratch template seeded when opening an empty buffer in this language. */
    starterTemplate?: string;
    /** Lazy CodeMirror 6 `LanguageSupport` or `Extension` loader for syntax highlighting. */
    loadLanguageSupport?: () => Promise<unknown>;
    /**
     * Optional sandboxed local/WASM execution handler for unverified scratch & lesson
     * snippets. Never used for Ed25519-attested server mastery or certification runs.
     */
    executeScratch?: (request: ExtensionScratchRunRequest) => Promise<ExtensionScratchRunResult>;
}
export interface LinearPadPluginPack {
    id: string;
    apiVersion: 1;
    version: string;
    displayName?: string;
    description?: string;
    /**
     * Sidebar section that lists this pack's course track, such as "Mathematics".
     * A label matching a built-in section joins it; any other label gets its own
     * section. Defaults to "Courses".
     */
    trackSection?: string;
    /**
     * Module group the `/ext` catalog and admin workbench list this pack under,
     * such as "Career" or "Operations". 1-40 characters; defaults to "General".
     */
    category?: string;
    /**
     * Modules this one needs: pack IDs, or IDs of modules built into the host
     * app (Linear Pad's `jobs`, `billing`, `learn`, …). Startup fails when one is
     * neither or the graph has a cycle, packs load after the packs they require,
     * and this module is off whenever a required module is off.
     */
    requires?: readonly string[];
    /**
     * Name of the paired Go module served at `/api/ext/<backendModule>/`, shown
     * in the catalog and admin workbench. Lowercase letters, digits, `-`, `_`.
     */
    backendModule?: string;
    problems?: readonly ProblemAnimationExtensionSpec[];
    variants?: readonly ProblemVariantSpec[];
    languages?: readonly LanguageAdapterSpec[];
}
export interface ValidationResult {
    ok: boolean;
    errors: string[];
}
//# sourceMappingURL=types.d.ts.map

// --- plugin/validationHelpers.d.ts ---
import type { ValidationResult } from './types.js';
export declare const ID_PATTERN: RegExp;
export declare function isPlainObject(value: unknown): value is Record<string, unknown>;
export declare function isNonEmptyString(value: unknown): value is string;
export declare function isValidId(id: unknown, pattern?: RegExp): id is string;
export declare function toValidationResult(errors: string[]): ValidationResult;
export declare function validateEntryList<T>(entries: readonly T[] | undefined, name: string, validate: (entry: T) => ValidationResult, errors: string[]): entries is readonly T[];
//# sourceMappingURL=validationHelpers.d.ts.map

// --- plugin/validators.d.ts ---
import type { LanguageAdapterSpec, LinearPadPluginPack, ProblemAnimationExtensionSpec, ProblemVariantSpec, ValidationResult } from './types.js';
export declare function validateProblemAnimation(spec: ProblemAnimationExtensionSpec): ValidationResult;
export declare function validateProblemVariant(spec: ProblemVariantSpec): ValidationResult;
export declare function validateLanguageAdapterExtras(spec: LanguageAdapterSpec, errors: string[]): void;
export declare function validateLanguageAdapter(spec: LanguageAdapterSpec): ValidationResult;
export declare function validatePluginPack(pack: LinearPadPluginPack): ValidationResult;
//# sourceMappingURL=validators.d.ts.map

// --- rbac.d.ts ---
/** Registered resource aliases (extended at boot by domain suites such as ERP). */
export declare const RBAC_RESOURCE_ALIASES: Readonly<Record<string, string>>;
/** Registered action aliases (extended at boot by domain suites such as ERP). */
export declare const RBAC_ACTION_ALIASES: Readonly<Record<string, string>>;
/**
 * Register domain-specific RBAC resource and action aliases without coupling
 * the open-source SDK to domain suite schemas.
 */
export declare function registerRbacAliases(aliases: {
    resources?: Readonly<Record<string, string>>;
    actions?: Readonly<Record<string, string>>;
}): void;
/**
 * Effective permissions map returned by `/api/v1/bootstrap/context`:
 * `{ tipentries: { view: true, edit: false } }`.
 */
export type PermissionMap = Readonly<Record<string, Readonly<Record<string, boolean>>>>;
/**
 * Evaluates a `resource:action` permission (or bare `resource` = `resource:view`)
 * against an effective permission map using the registered RBAC aliases.
 */
export declare function canAccessPermission(permissions: PermissionMap | null, permission: string | undefined): boolean;
//# sourceMappingURL=rbac.d.ts.map

// --- route.d.ts ---
import type { LazyComponentModule, ModuleAccess } from './module';
/**
 * One declarative contribution manifest per top-level page.
 *
 * A page declares everything the host needs to know about it in one
 * `defineRoute({...})` call placed next to its screen: the path and lazy
 * screen, its feature-flag gate and plan wall, the nav entries and navigators
 * that open it, its SEO row and robots rule, the chrome it wants, its boot
 * warm-up, the shell slots it fills, and its `⌘K` commands. A host generator
 * reads every declaration at build time and emits the route, nav, SEO, prefetch
 * and module tables from them, so adding a page is one file.
 *
 * Declarations are data read by a generator. `load` (and every slot loader)
 * must be self-contained: an arrow function over `import()` that references
 * nothing but its own parameters and the declaration file's imports.
 */
/** Feature flags a page enforces (all must be on), and the surface name for its disabled notice. */
export interface RouteFlagGate {
    readonly keys: readonly string[];
    /** Learner-facing name in "… is unavailable". */
    readonly feature: string;
}
/** The billing feature that opens a page. */
export interface RoutePlan {
    readonly feature: string;
    /**
     * Whether the host draws its plan wall in front of the page. Defaults to
     * true. `false` marks the page as plan-locked (nav, tabs) while the page
     * draws its own wall.
     */
    readonly wall?: boolean | undefined;
}
export type RouteChangeFrequency = 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
/** An indexable row: the page's `<head>`, sitemap.xml, robots.txt and llms.txt. */
export interface RouteSeoRow {
    /** Stable key pages pass to the host's SEO lookup. */
    readonly key: string;
    /** Canonical path. Defaults to the route's path. */
    readonly path?: string | undefined;
    /** Full `document.title`. */
    readonly title: string;
    /** Meta description, also the og/twitter description. */
    readonly description: string;
    /** One line for llms.txt: what a reader gets from the page. */
    readonly summary: string;
    readonly changefreq: RouteChangeFrequency;
    /** Sitemap priority, relative within the site. */
    readonly priority: number;
    /** llms.txt grouping. */
    readonly section: 'product' | 'learn' | 'optional';
    /** Internal previews keep their head tags for staff without entering public SEO assets. */
    readonly audience?: 'admin' | undefined;
}
/** A path prefix robots.txt keeps out of the index, with the reason. */
export interface RouteSeoDisallow {
    /** Defaults to the route's path. */
    readonly path?: string | undefined;
    readonly reason: string;
}
/**
 * How search engines meet the page. A page with no `index` row is `noindex`.
 * Its flag gate applies: a row whose route is flagged off ships no SEO asset.
 */
export interface RouteSeo {
    readonly index?: RouteSeoRow | readonly RouteSeoRow[] | undefined;
    /** A reason string disallows the route's own path. */
    readonly disallow?: string | RouteSeoDisallow | readonly RouteSeoDisallow[] | undefined;
    /** `<title>` the server stamps on a cold load of this noindex page. */
    readonly noindexTitle?: string | undefined;
    /** Crawlers may fetch the page under a disallowed parent, only to read its `noindex`. */
    readonly crawlable?: boolean | undefined;
}
/** Sub-path, section hash or query under a route. `''` is the route itself. */
export type RouteTarget = '' | `/${string}` | `#${string}` | `?${string}`;
/** Where the page appears in host navigation. */
export interface RouteNav {
    /** Host nav entries (pills, menus, rail rows) that open this page; each is gated exactly as the page. */
    readonly items?: readonly string[] | undefined;
    /** Host navigators that are a plain navigation to this page, by name (`enterAbout`), to a target under it. */
    readonly navigators?: Readonly<Record<`enter${string}`, RouteTarget>> | undefined;
    /** The navigators also switch the workspace into learn mode. */
    readonly learnMode?: boolean | undefined;
}
/** What the host warms before its first render on a cold load of the page. */
export interface RoutePrefetch {
    /** The host's warm-up plan for this page. */
    readonly boot?: string | undefined;
    /** Also warm on cold loads below the page's path. Nested routes always are. */
    readonly bootSubtree?: boolean | undefined;
}
/** The host chrome around the page. Everything defaults to shown. */
export interface RouteChrome {
    /** `false` hides the global header (public, standalone surfaces). */
    readonly header?: boolean | undefined;
    /**
     * The global sidebar. `false`: the page keeps its own layout. `'rail'`: no
     * learner sidebar but the unified platform rail. `'immersive'`: that rail,
     * opened as its icon strip so the stage keeps its width.
     */
    readonly sidebar?: boolean | 'rail' | 'immersive' | undefined;
    /**
     * `true` hides the persistent desktop sidebar to 0px on full-canvas or
     * inner-sidebar pages, opening it on demand from the header toggle as a
     * slide-over overlay drawer without shifting the stage.
     */
    readonly sidebarHidden?: boolean | undefined;
    /** `false` keeps the document-tab strip away. */
    readonly tabs?: boolean | undefined;
    /** A public marketing page: guests get the compact header. */
    readonly marketing?: boolean | undefined;
}
/** A `⌘K` command that opens the page. It is gated exactly as the page. */
export interface RouteCommand {
    readonly id: string;
    readonly title: string;
    readonly keywords?: readonly string[] | undefined;
    /** Palette group hint (`action`, `help`, …). */
    readonly hint?: string | undefined;
    /** Where under the page it lands. Defaults to the page itself. */
    readonly to?: RouteTarget | undefined;
}
/** An old path that redirects to the page. */
export interface RouteRedirect {
    /** Old path, leading slash. */
    readonly from: `/${string}`;
    /** Where under the page it lands. Defaults to the page itself. */
    readonly to?: RouteTarget | undefined;
    /** Redirect everything below `from` too, carrying the tail over. Defaults to the exact path. */
    readonly subtree?: boolean | undefined;
}
export interface RouteDefinition<Id extends string = string> {
    /** Stable kebab-case route id. Renaming it changes stored tabs and analytics. */
    readonly id: Id;
    /** Canonical path under the app base, leading slash, no trailing slash. */
    readonly path: `/${string}`;
    /** Short tab label, used until the page publishes a real title. */
    readonly label: string;
    /** Accessible name of the page's main region. Defaults to `label`. */
    readonly title?: string | undefined;
    /** The lazy screen. */
    readonly load: () => Promise<LazyComponentModule>;
    /**
     * Bundle the screen with the host shell instead of its own chunk. Only for a
     * thin entry component that lazy-loads its own body.
     */
    readonly eager?: boolean | undefined;
    /** The screen owns a React Router tree below the page's path. */
    readonly router?: boolean | undefined;
    /** The page owns every deeper path segment (`/learn/map/<course>`). */
    readonly nested?: boolean | undefined;
    /** How many leading hash segments belong to the page's tab identity. */
    readonly hashKeySegments?: number | undefined;
    readonly redirects?: readonly RouteRedirect[] | undefined;
    /** Feature flags the page enforces. */
    readonly flags?: RouteFlagGate | undefined;
    /** What a disabled deep link opens instead of the disabled notice. */
    readonly disabledRedirect?: string | undefined;
    /** Audience gate; anyone else gets the host's 404. */
    readonly access?: ModuleAccess | undefined;
    /** Billing feature whose plan opens the page. A string is a walled feature. */
    readonly plan?: string | RoutePlan | undefined;
    /** The page counts learner progress: guest migration and account sync must land first. */
    readonly sync?: boolean | undefined;
    /** The page reads the content catalog. Defaults to `sync`. */
    readonly catalog?: boolean | undefined;
    /** Host product module (core module id) that owns the page and its switch. */
    readonly core?: string | undefined;
    /** Analytics surface the page reports as. */
    readonly analytics?: string | undefined;
    readonly chrome?: RouteChrome | undefined;
    readonly nav?: RouteNav | undefined;
    readonly seo?: RouteSeo | undefined;
    readonly prefetch?: RoutePrefetch | undefined;
    /** Lazy components the page contributes to named host slots. */
    readonly slots?: Readonly<Record<string, () => Promise<LazyComponentModule<never>>>> | undefined;
    readonly commands?: readonly RouteCommand[] | undefined;
}
/** Problems with a route declaration, empty when it is valid. */
export declare function validateRoute(route: RouteDefinition): string[];
/**
 * Declares one top-level page. Returns the declaration unchanged, typed so a
 * host generator and tests can read it.
 */
export declare function defineRoute<const Id extends string>(route: RouteDefinition<Id>): RouteDefinition<Id>;
//# sourceMappingURL=route.d.ts.map

// --- testing.d.ts ---
import { type ReactNode } from 'react';
import { type NotifyTone, type PlatformContext, type PlatformHost, type PlatformViewer, type PlatformWorkspace } from './host';
import { type EntityRecord, type PlatformEventMap, type PlatformEventName, type PlatformModule } from './module';
import type { CourseStudyEncyclopediaCard, CourseStudyEncyclopediaEntry, CourseStudyParts } from './courseStudy';
/** Throws with every validation error if `module` is invalid. */
export declare function assertValidModule(module: PlatformModule): void;
type FunctionHandler = (args: Readonly<Record<string, unknown>>) => unknown;
/** A study kit served by the test host; a part left out rejects when loaded. */
export interface TestCourseStudyKit extends Partial<CourseStudyParts> {
    readonly id: string;
    readonly title: string;
    readonly packageName?: string | undefined;
    readonly path?: string | undefined;
    readonly categoryIds?: readonly string[] | undefined;
    readonly language?: string | undefined;
}
export interface TestPlatformHostOptions {
    readonly moduleId?: string | undefined;
    readonly viewer?: Partial<PlatformViewer> | undefined;
    readonly workspace?: Partial<PlatformWorkspace> | undefined;
    readonly context?: Partial<PlatformContext> | undefined;
    /** Granted permissions; omitted = everything allowed. */
    readonly permissions?: readonly string[] | undefined;
    /** Enabled feature flags; omitted = everything allowed. */
    readonly flags?: Readonly<Record<string, boolean>> | undefined;
    /** Enabled module IDs / backend codes; omitted = everything enabled. */
    readonly activeModules?: readonly string[] | undefined;
    /** Seed records per entity. Records without an `id` get one. */
    readonly entities?: Readonly<Record<string, readonly EntityRecord[]>> | undefined;
    /** Business-function stubs by name; an unknown name rejects. */
    readonly functions?: Readonly<Record<string, FunctionHandler>> | undefined;
    /** Initial cloud state keyed by state key. */
    readonly initialState?: Readonly<Record<string, unknown>> | undefined;
    /** Optional custom fetch implementation for API tests. */
    readonly fetchImpl?: ((path: string, init?: RequestInit) => Promise<Response>) | undefined;
    /** Study kits served by `host.courseStudy`; none by default. */
    readonly studyKits?: readonly TestCourseStudyKit[] | undefined;
    /** Tech Encyclopedia deck served by `host.courseStudy`; empty by default. */
    readonly encyclopediaDeck?: readonly CourseStudyEncyclopediaCard[] | undefined;
    /** Tech Encyclopedia entries served by `host.courseStudy`; empty by default. */
    readonly encyclopediaEntries?: readonly CourseStudyEncyclopediaEntry[] | undefined;
}
export interface TestFunctionCall {
    readonly name: string;
    readonly args: Readonly<Record<string, unknown>>;
}
export interface TestNotice {
    readonly message: string;
    readonly tone: NotifyTone;
}
export interface TestPlatformHost {
    readonly host: PlatformHost;
    readonly navigations: readonly string[];
    readonly calls: readonly TestFunctionCall[];
    readonly notices: readonly TestNotice[];
    records(entity: string): readonly EntityRecord[];
    emit<K extends PlatformEventName>(event: K, payload: PlatformEventMap[K]): void;
}
/**
 * In-memory `PlatformHost` for unit-testing any LinearBits module: covers auth,
 * workspace scope, permissions, feature flags, events, entity CRUD, RPC
 * functions, and local/cloud `host.state`.
 */
export declare function createTestPlatformHost(options?: TestPlatformHostOptions): TestPlatformHost;
/** Wraps children in a `PlatformHostProvider` for React component tests. */
export declare function createPlatformTestWrapper(host: PlatformHost): ({ children }: {
    readonly children: ReactNode;
}) => import("react").FunctionComponentElement<{
    readonly value: PlatformHost;
    readonly children: ReactNode;
}>;
export {};
//# sourceMappingURL=testing.d.ts.map

// --- ui.d.ts ---
/**
 * Unified token-bound UI kit for all LinearBits modules, suites, tools, and apps.
 */
export { cn } from '@linearbits/design/ui/cn';
export { chromeText, type ChromeTextScale } from '@linearbits/design/ui/chromeTypography';
export { focusRing, measure, nodeIconGlyph, nodeText, nodeTextWrap, RADIUS_CTRL, RADIUS_SHELL, } from '@linearbits/design/ui/typography';
export { normalizeUiTone, UI_TONES, type UiTone } from '@linearbits/design/ui/tone';
export { Chip, EmptyState, Meter, Notice, Skeleton, SkeletonText, type NoticeProps, } from '@linearbits/design/ui/feedback';
export { MiniBarHistogramSvg, ProgressRingSvg, SegmentedBarSvg, SparklineSvg, SpotIllustration, type MiniBarHistogramSvgProps, type ProgressRingSvgProps, type SegmentedBarItem, type SegmentedBarSvgProps, type SparklineSvgProps, type SpotIllustrationName, type SpotIllustrationProps, } from '@linearbits/design/ui/feedback';
export { HoverStack, type HoverStackItem, type HoverStackProps, } from '@linearbits/design/ui/HoverStack';
export { Btn, Button, Field, Hint, INPUT_CLS, Label, TextArea, TextInput, type ButtonProps, } from '@linearbits/design/ui/formControls';
export { Pager } from '@linearbits/design/ui/Pager';
export { useToast, type Toast, type ToastAction, type ToastApi, type ToastTone, } from '@linearbits/design/ui/toast';
export { useFocusTrap } from '@linearbits/design/ui/useFocusTrap';
export { useBodyScrollLock } from '@linearbits/design/ui/useBodyScrollLock';
export { announce } from '@linearbits/design/ui/announce';
export { FOCUSABLE_SELECTOR } from '@linearbits/design/ui/focusable';
export { DataTable, type DataTableColumn, type DataTableSelection, type SortValue, } from './components/DataTable';
export { ConfirmDialog, Sheet, SheetCancel } from './components/Sheet';
export type { SheetSize } from './components/Sheet';
export { ModuleScreenScope, useModuleScreen, type ModuleScreenInfo, } from './components/screen';
export { Badge, Callout, Card, Select, StatCard, Tabs, type BadgeProps, type CalloutProps, type CardProps, type SelectOption, type SelectProps, type StatCardProps, type TabItem, type TabsProps, } from './components/primitives';
export { tabPanelProps } from './components/primitives';
export type { EntityFieldOption, ModuleTone } from './module';
export { EntityTablePage, type EntityTablePageProps } from './components/EntityTablePage';
export { HEADING_CONTROL, HubLink, KpiRow, LoadFailed, NoMatches, PageColumns, PageEmpty, PageFrame, PageGrid, PageKitProvider, PagePanel, PageSection, PageStack, PageToolbar, PanelBoundary, PanelResetContext, PopupMenu, RefreshButton, ScreenLayoutKeyProvider, SearchField, SectionRegistryProvider, Segments, SplitView, Timestamp, ToggleSwitch, UpdatedAt, ViewToggle, addDays, companyTimeZone, countOf, createLocalPagePrefsStore, createSectionRegistry, currencyMinorUnits, dayAxisLabel, dayLongLabel, dayMediumLabel, dayOfMonthLabel, dayRangeLabel, dayShortLabel, dayWeekdayLabel, daysBetween, fieldDayOf, firstControl, focusLanding, focusLost, focusSectionHeading, formatAge, formatChange, formatCount, formatDate, formatDateTime, formatDecimal, formatList, formatMinorUnits, formatMoney, formatMoneyTotal, formatPercent, formatQuantity, formatTime, formatWeekday, hourLabel, isBehindModal, isIsoDay, isPopupOpen, isTypingTarget, isoDayOf, localDayOf, localDayStart, localHourOf, localIsoDay, monthEnd, monthLabel, monthStart, noMatchesEmpty, oldestRead, parsePagePrefs, readTimeOf, relativeTime, rescueFocus, sectionFoldValue, sectionIdFrom, sectionPrefKey, setCompanyTimeZone, setDefaultPageKitHost, showingOf, useExpandSection, useFocusRescue, useListCursor, usePageKeys, usePageKitHost, usePagePrefs, usePageShortcuts, useQueryParam, useQueryText, useRegisteredSections, useScreenKey, useScreenPref, useSlashFocus, useUnsavedChanges, useViewMode, weekStartOf, withScreenPrefValue } from './components/page';
export { LeaveGuard } from './components/page';
export type { DataAttributes, FocusRescueOptions, FocusTarget, PageColumnsProps, PageFrameProps, PageGridProps, PageKitHost, PagePrefs, PagePrefsStore, PageSectionProps, PageStackProps, PageToolbarProps, PanelBoundaryProps, PanelCrashDetails, RegisteredSection, ScreenPrefValue, SectionRegistry, SegmentOption, ViewToggleOption } from './components/page';
export { PageBreadcrumbs, PageBreadcrumbsActions, PageBreadcrumbsItem, PageBreadcrumbsSeparator, PageContainer, PageNav, PageNavItem, PageSectionAside, PageSectionContent, PageSectionDescription, PageSectionMeta, PageSectionSummary, PageSectionTitle, PageSplitSection, type PageBreadcrumbsActionsProps, type PageBreadcrumbsItemProps, type PageBreadcrumbsProps, type PageContainerProps, type PageContainerSize, type PageNavItemProps, type PageNavProps, type PageSplitSectionProps, } from '@linearbits/design/ui/PageLayout';
export { InnerSideBarEmptyPanel, InnerSideBarFilterSearchInput, InnerSideBarFilters, InnerSideBarTitle, InnerSideMenu, InnerSideMenuCollapsible, InnerSideMenuItem, InnerSideMenuSeparator, type InnerSideBarEmptyPanelProps, type InnerSideBarFilterSearchInputProps, type InnerSideMenuCollapsibleProps, type InnerSideMenuItemProps, type InnerSideMenuProps, } from '@linearbits/design/ui/InnerSideMenu';
export { Admonition, AdmonitionTypeIcon, type AdmonitionLayout, type AdmonitionProps, type AdmonitionType, } from '@linearbits/design/ui/Admonition';
export { FormCard, FormCardContent, FormCardFooter, FormCardHeader, FormItemLayout, RadioGroupCard, RadioGroupCardItem, RadioGroupStacked, RadioGroupStackedItem, type FormCardContentProps, type FormCardFooterProps, type FormCardProps, type FormItemLayoutMode, type FormItemLayoutProps, type RadioGroupCardItemProps, type RadioGroupProps, type RadioGroupStackedItemProps, } from '@linearbits/design/ui/FormCard';
export { DialogDiscardBar, DialogShortcutHint, DialogTemplateRail, DialogTemplateToggle, FormProgressPill, LivePreviewBlock, MultiPillChoiceGroup, PillChoiceGroup, QuickFillChips, SyntaxClauseChip, useDialogSubmitShortcut, type DialogDiscardBarProps, type DialogShortcutHintProps, type DialogTemplateItem, type DialogTemplateRailProps, type DialogTemplateToggleProps, type FormProgressPillProps, type LivePreviewBlockProps, type MultiPillChoiceGroupProps, type PillChoiceGroupProps, type PillChoiceOption, type QuickFillChipsProps, type QuickFillOption, type SyntaxClauseChipProps, } from '@linearbits/design/ui/DialogStudio';
export { DialogStepFooter, DialogStepTabs, dialogTabPanelProps, useDialogTabs, type DialogStepFooterProps, type DialogStepTabItem, type DialogStepTabsProps, type DialogStepTabsSurface, type DialogStepTabStatus, type UseDialogTabsOptions, type UseDialogTabsResult, } from '@linearbits/design/ui/DialogStudioTabs';
export { DialogFooter, DialogHeader, DialogSection, DialogSectionSeparator, SectionedDialog, SheetSection, SheetSeparator, TextConfirmDialog, type DialogHeaderProps, type DialogSize, type SectionedDialogProps, type TextConfirmDialogProps, } from '@linearbits/design/ui/SectionedDialog';
export { SidePanel, type SidePanelProps, type SidePanelSize, } from '@linearbits/design/ui/SectionedDialog';
export { DataInput, type DataInputProps } from '@linearbits/design/ui/DataInput';
export { MetricCard, MetricCardContent, MetricCardDifferential, MetricCardHeader, MetricCardIcon, MetricCardLabel, MetricCardSparkline, MetricCardValue, StatusCode, TimestampInfo, type MetricCardProps, type StatusCodeProps, type TimestampInfoProps, } from '@linearbits/design/ui/TelemetryPrimitives';
export { EmptyStatePresentational, ErrorDisplay, type EmptyStatePresentationalProps, type ErrorDisplayProps, } from '@linearbits/design/ui/StatePanels';
export { InfoTooltip, KeyboardShortcut, LoadingLine, ShadowScrollArea, type InfoTooltipProps, type KeyboardShortcutProps, type LoadingLineProps, type ShadowScrollAreaProps, } from '@linearbits/design/ui/ChromePolish';
export { DEFAULT_SIDEBAR_BEHAVIOR, isSidebarBehavior, SIDEBAR_BEHAVIOR_OPTIONS, SidebarControlMenu, SidebarTooltip, useHoverExpandSidebar, type SidebarBehavior, type SidebarBehaviorOption, type SidebarControlMenuProps, type SidebarTooltipProps, type UseHoverExpandSidebarOptions, type UseHoverExpandSidebarResult, } from '@linearbits/design/ui/SidebarControl';
export { SidebarCommandButton, SidebarFrame, SidebarGroup, sidebarRowClass, SidebarRowIcon, SidebarRowLabel, type SidebarCommandButtonProps, type SidebarFrameProps, type SidebarGroupProps, type SidebarRowStyle, } from '@linearbits/design/ui/SidebarFrame';
export { WorkspacePageHeader, type WorkspaceHeaderTabItem, type WorkspacePageHeaderProps, } from '@linearbits/design/ui/WorkspacePageHeader';
export { Accordion, AccordionItem, type AccordionItemProps, type AccordionProps, } from '@linearbits/design/ui/Accordion';
export { ButtonGroup, type ButtonGroupProps, } from '@linearbits/design/ui/ButtonGroup';
export { DisableInteraction, type DisableInteractionProps, } from '@linearbits/design/ui/DisableInteraction';
export { ExportMenu, rowsToCsv, rowsToMarkdown, toCsvCell, type ExportMenuProps, type ExportRow, } from '@linearbits/design/ui/ExportMenu';
export { FilterPopover, type FilterPopoverProps, } from '@linearbits/design/ui/FilterPopover';
export { FloatingPlate, type FloatingPlateProps, } from '@linearbits/design/ui/FloatingPlate';
export { LoadMoreSentinel, type LoadMoreSentinelProps, } from '@linearbits/design/ui/LoadMoreSentinel';
export { ProfileImage, type ProfileImageProps, } from '@linearbits/design/ui/ProfileImage';
export { RawJsonView, type RawJsonViewProps, } from '@linearbits/design/ui/RawJsonView';
export { ResourceItem, ResourceList, type ResourceAction, type ResourceItemProps, type ResourceListProps, } from '@linearbits/design/ui/ResourceList';
export { SortDropdown, type SortDropdownOption, type SortDropdownProps, } from '@linearbits/design/ui/SortDropdown';
export { TextLink, type TextLinkProps, } from '@linearbits/design/ui/TextLink';
export { LiveButton, type LiveButtonProps } from '@linearbits/design/ui/LiveButton';
export { SkipToContent, type SkipToContentProps } from '@linearbits/design/ui/SkipToContent';
export { NoPermission, type NoPermissionProps } from '@linearbits/design/ui/NoPermission';
export { NoSearchResults, type NoSearchResultsProps } from '@linearbits/design/ui/NoSearchResults';
export { AlertError, formatAlertErrorDiagnostics, type AlertErrorProps, } from '@linearbits/design/ui/AlertError';
export { BannerStack, BannerStackCard, BannerStackProvider, useBannerStack, type StackedBanner, } from '@linearbits/design/ui/BannerStack';
export { AuditDiffViewer, computeSimpleLineDiff, formatDiffValue, type AuditDiffLine, type AuditDiffViewerProps, type DiffFieldEntry, } from '@linearbits/design/ui/AuditDiffViewer';
export { ConfirmationModal, type ConfirmationModalAlert, type ConfirmationModalProps, type ConfirmationModalVariant, } from '@linearbits/design/ui/ConfirmationModal';
export { ExpandingTextArea, resizeTextArea, type ExpandingTextAreaProps, } from '@linearbits/design/ui/ExpandingTextArea';
export { ToggleGroup, ToggleGroupItem, useTabIndicator, type TabIndicator, type ToggleGroupItemProps, type ToggleGroupMultipleProps, type ToggleGroupProps, type ToggleGroupSingleProps, } from '@linearbits/design/ui/ToggleGroup';
export { ButtonTooltip, describeShortcut, detectShortcutPlatform, formatShortcutKeys, ShortcutBadge, ShortcutTooltip, toAriaKeyShortcuts, useShortcutPlatform, type ButtonTooltipProps, type ShortcutBadgeProps, type ShortcutKeys, type ShortcutPlatform, type ShortcutTooltipProps, } from '@linearbits/design/ui/ShortcutTooltip';
export { SuccessCheck, type SuccessCheckProps } from '@linearbits/design/ui/SuccessCheck';
export { CrossfadeIcon, type CrossfadeIconComponent, type CrossfadeIconProps, type CrossfadeIconSource, } from '@linearbits/design/ui/CrossfadeIcon';
export { CopyButton, type CopyButtonProps, type CopyButtonSize, type CopyButtonVariant, } from '@linearbits/design/ui/CopyButton';
export { clampSparkValue, SparkBar, sparkBarTone, type SparkBarLabelPosition, type SparkBarProps, } from '@linearbits/design/ui/SparkBar';
export { ariaSortFor, nextSortDirection, Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableHeadSort, TableRow, TableRowEmpty, type TableHeadSortProps, type TableProps, type TableRowEmptyProps, type TableSortDirection, } from '@linearbits/design/ui/Table';
//# sourceMappingURL=ui.d.ts.map

// --- course/course-cli.d.mts ---
import type { StudySuiteData } from './course-study-compiler.mjs';

export function isMainModule(importMetaUrl: string): boolean;
export function runCourseCli(studyData: StudySuiteData | Record<string, unknown>, argv?: string[]): number;
export function runCoursePackCli(packInput: Record<string, unknown>, argv?: string[]): number;

// --- course/course-pages.d.mts ---
export function prepareCoursePages(input: Record<string, unknown>): void;
export function prepareCoursePackPages(input: Record<string, unknown>): void;

// --- course/course-practice-checks.d.mts ---
export function checkCoursePractice(input: {
  pack: Record<string, unknown>;
  curriculum: { courses: readonly Record<string, unknown>[] } & Record<string, unknown>;
  practice: Record<string, unknown>;
  references: Record<string, unknown>;
  review?: Record<string, unknown>;
}): void;

// --- course/course-preview-server.d.mts ---
export function isMainModule(importMetaUrl: string): boolean;
export function validateHtmlLinks(pages: Map<string, string | Buffer>): void;
export function writePreviewPages(root: string, pages: Map<string, string | Buffer>): string;
export function servePreviewPages(
  pages: Map<string, string | Buffer>,
  options?: { label?: string },
): unknown;

// --- course/course-review-content.d.mts ---
export type RenderMath = (tex: string, displayMode: boolean) => string;

export interface CourseReviewContentOptions {
  math?: RenderMath;
  links: (ids: readonly string[]) => string;
}

export function escapeHtml(value: unknown): string;
export function inline(text: unknown, renderMath?: RenderMath): string;
export function choiceOrder(length: number, key: unknown): number[];
export function lessonContent(
  lesson: Record<string, unknown>,
  options: CourseReviewContentOptions & {
    studioHref: string | URL;
    renderBlock?: (block: Record<string, unknown>) => string | undefined;
  },
): string;
export function practiceContent(
  problem: Record<string, unknown>,
  practice: Record<string, unknown> | undefined,
  study: Record<string, unknown> | undefined,
  reference: { cases: readonly Record<string, unknown>[] } | undefined,
  options: CourseReviewContentOptions,
): string;
export function checkpointContent(checkpoint: Record<string, unknown>, math?: RenderMath): string;

// --- course/course-review-site.d.mts ---
export function chapterLink(origin: string, courseId: string, chapterId: string): string;
export function reviewPages(input: Record<string, unknown>): Map<string, string>;

// --- course/course-study-compiler.d.mts ---
export interface StudySuiteStats {
  topics: number;
  lessons: number;
  problems: number;
  checkpoints: number;
  labs: number;
  flashcards: number;
  glossaryTerms: number;
  bugDrills: number;
  examQuestions: number;
  estimatedMinutes: number;
  toolkitTools: number;
}

export interface StudySuiteData extends Record<string, unknown> {
  schema: 1;
  courseId: string;
  courseTitle: string;
  courseSummary: string;
  stats: StudySuiteStats;
}

export function compileNormalizedStudyData(input: Record<string, unknown>): StudySuiteData;
export function compilePackStudySuite(input: Record<string, unknown>): StudySuiteData;
export function buildCoursePackChapters(input: Record<string, unknown>): {
  course: Record<string, unknown>;
  navigation: Record<string, unknown>;
  chapters: Record<string, unknown>[];
  reviewCurriculum: Record<string, unknown>;
};
export function compileCoursePackStudySuite(input: Record<string, unknown>): StudySuiteData;
export function formatCheatSheetMarkdown(studyData: StudySuiteData): string;
export function formatGlossaryMarkdown(studyData: StudySuiteData): string;
export function formatAnkiTsv(studyData: StudySuiteData): string;

// --- course/course-study-formatters.d.mts ---
import type { StudySuiteData } from './course-study-compiler.mjs';

export function plainText(value: unknown): string;
export function slug(value: unknown): string;
export function formatCheatSheetMarkdown(studyData: StudySuiteData): string;
export function formatGlossaryMarkdown(studyData: StudySuiteData): string;
export function formatAnkiTsv(studyData: StudySuiteData): string;

// --- course/course-study-pages.d.mts ---
export function safeJsonScript(data: unknown): string;
export function buildCourseDataAsset(studyData: Record<string, unknown>): string;
export function studySuiteBar(
  fromPath: string,
  studyData: Record<string, unknown>,
  active?: string,
): string;
export function itemStudyWidget(
  fromPath: string,
  itemId: string,
  itemKind: string,
  studyData: Record<string, unknown>,
): string;
export function buildStudySuitePages(
  studyData: Record<string, unknown>,
  options?: { math?: unknown },
): Map<string, string>;

// --- course/course-track-review.d.mts ---
export function courseTrackPages(input: Record<string, unknown>): Map<string, string>;
export function prepareCourseTrackPages(input: Record<string, unknown>): unknown;
export function compileTrackStudySuite(input: Record<string, unknown>): Record<string, unknown>;
export function prepareJsonTrackExports(input: {
  root: string;
  loadTrack: () => Record<string, unknown>;
}): Record<string, unknown>;
export function loadJsonTrackSuite(root: string): Record<string, unknown>;
export function runJsonTrackCli(loadTrack: () => Record<string, unknown>, argv?: string[]): number;
export function isMainModule(importMetaUrl: string): boolean;
