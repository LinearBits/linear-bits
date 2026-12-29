import type { ComponentType } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { PlatformHost } from './host';

/**
 * Canonical sidebar categories across the entire LinearBits platform.
 * Every module — core app, ERP domain, tool, studio, or extension — belongs
 * to exactly one category so navigation stays predictable at any scale.
 */
export const PLATFORM_CATEGORIES = [
  'Overview',
  'Learning',
  'Career',
  'Sales',
  'Customers',
  'Finance',
  'People',
  'Operations',
  'Automation',
  'Workspace',
] as const;

export type PlatformCategory = (typeof PLATFORM_CATEGORIES)[number];

/**
 * Canonical ERP backend domain suites matching `backend/erp/internal/suites/catalog.go`.
 * `'kernel'` is mandatory and always included in every build profile.
 */
export const ERP_SUITES = [
  'kernel',
  'commerce',
  'supply',
  'finance',
  'people',
  'crm-ops',
  'analytics',
  'automation',
] as const;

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

export const ERP_SUITE_METADATA: Record<ErpSuiteId, ErpSuiteMeta> = {
  kernel: {
    id: 'kernel',
    backendId: 'kernel',
    schema: 'erp',
    title: 'Platform Kernel',
    core: true,
  },
  commerce: {
    id: 'commerce',
    backendId: 'commerce',
    schema: 'erp',
    title: 'Commerce & POS',
    core: false,
  },
  supply: {
    id: 'supply',
    backendId: 'supply',
    schema: 'erp',
    title: 'Supply Chain & Inventory',
    core: false,
  },
  finance: {
    id: 'finance',
    backendId: 'finance',
    schema: 'erp',
    title: 'Finance & Accounting',
    core: false,
  },
  people: {
    id: 'people',
    backendId: 'people',
    schema: 'erp',
    title: 'People & HR',
    core: false,
  },
  'crm-ops': {
    id: 'crm-ops',
    backendId: 'crmops',
    schema: 'erp',
    title: 'CRM & Service Operations',
    core: false,
  },
  analytics: {
    id: 'analytics',
    backendId: 'analytics',
    schema: 'erp',
    title: 'Analytics & Reporting',
    core: false,
  },
  automation: {
    id: 'automation',
    backendId: 'automation',
    schema: 'erp',
    title: 'Automation & AI',
    core: false,
  },
};

const SUITE_SET: ReadonlySet<string> = new Set(ERP_SUITES);
const CATEGORY_SET: ReadonlySet<string> = new Set(PLATFORM_CATEGORIES);
const SUITE_ALIASES: Record<string, ErpSuiteId> = {
  crmops: 'crm-ops',
  crm_ops: 'crm-ops',
};

/** Resolves a frontend suite token (accepting backend `crmops` / `crm_ops` aliases). */
export function normalizeErpSuiteId(raw: string): ErpSuiteId | undefined {
  const key = raw.trim().toLowerCase();
  if (SUITE_SET.has(key)) return key as ErpSuiteId;
  return SUITE_ALIASES[key];
}

/**
 * Parses `VITE_ERP_SUITES` (comma-separated suite IDs, or empty / `'all'` / `'*'`).
 * Always includes `'kernel'`. Throws on unknown suite IDs so build typos fail fast.
 */
export function parseErpSuitesProfile(raw?: string): ReadonlySet<ErpSuiteId> {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed || trimmed.toLowerCase() === 'all' || trimmed === '*') {
    return new Set<ErpSuiteId>(ERP_SUITES);
  }
  const active = new Set<ErpSuiteId>(['kernel']);
  for (const part of trimmed.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const normalized = normalizeErpSuiteId(token);
    if (!normalized) {
      throw new Error(
        `Unknown ERP suite "${token}" in VITE_ERP_SUITES (expected one of: ${ERP_SUITES.join(', ')})`,
      );
    }
    active.add(normalized);
  }
  return active;
}

/**
 * Execution scope for a module:
 * - `'workspace'`: requires an active company ERP workspace (tenant).
 * - `'personal'`: works natively in Personal & Learning Mode without a tenant.
 * - `'both'`: runs in both Personal Mode and inside a company workspace.
 */
export type ModuleScope = 'personal' | 'workspace' | 'both';

/** Coarse audience gate applied before workspace RBAC permissions. */
export type ModuleAccess = 'signed-in' | 'admin' | 'adminTier' | 'jobs';

export type EntityFieldType =
  | 'text'
  | 'longtext'
  | 'email'
  | 'phone'
  | 'url'
  | 'number'
  | 'integer'
  | 'money'
  | 'percent'
  | 'date'
  | 'datetime'
  | 'boolean'
  | 'enum'
  | 'ref'
  | 'json';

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
export type EntityDynamicDefault =
  | 'today'
  | 'weekStart'
  | 'weekEnd'
  | 'monthStart'
  | 'monthEnd'
  | 'yearStart'
  | 'yearEnd'
  | 'currentYear'
  | 'companyCurrency'
  | 'companyTimezone'
  | 'companyCountry';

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
  readonly check?:
    | ((row: EntityRecord, index: number, rows: readonly EntityRecord[]) => string | null)
    | undefined;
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
  readonly reason?: { readonly label: string; readonly required?: boolean | undefined } | undefined;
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
  readonly search: (
    query: string,
    host: PlatformHost,
  ) => readonly ModuleSearchResult[] | Promise<readonly ModuleSearchResult[]>;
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
  readonly size: { readonly w: number; readonly estH: number };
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
  'route.changed': { readonly route: string; readonly path: string };
  'viewer.changed': { readonly signedIn: boolean };
  'workspace.changed': {
    readonly tenantId: string | null;
    readonly companyId?: string | undefined;
  };
  'problem.opened': { readonly problemId: string; readonly courseId?: string | null | undefined };
  'problem.solved': { readonly problemId: string };
  'lesson.completed': { readonly lessonId: string; readonly courseId?: string | null | undefined };
  'language.changed': { readonly language: string };
  'theme.changed': { readonly theme: 'light' | 'dark' };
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
  readonly [K in PlatformEventName]?:
    ((payload: PlatformEventMap[K], host: PlatformHost) => void | Promise<void>) | undefined;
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
  readonly executeScratch?:
    | ((
        source: string,
        stdin?: string,
      ) => Promise<{ readonly stdout: string; readonly stderr: string; readonly ok: boolean }>)
    | undefined;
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

const ID_RE = /^[a-z][a-z0-9-]*$/;

const RECORD_SLOTS: ReadonlySet<string> = new Set(['panel', 'tab', 'action']);

function recordExtensionErrors(module: PlatformModule): readonly string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const own = new Set(module.entities?.map((surface) => surface.entity));
  for (const extension of module.recordExtensions ?? []) {
    const name = `Module "${module.id}" record extension "${extension.id}"`;
    if (!ID_RE.test(extension.id)) errors.push(`${name} must have a lowercase kebab-case id`);
    if (ids.has(extension.id)) errors.push(`${name} is declared twice`);
    ids.add(extension.id);
    if (!RECORD_SLOTS.has(extension.slot)) {
      errors.push(`${name} names an unknown slot "${String(extension.slot)}"`);
    }
    if (!extension.title.trim()) errors.push(`${name} needs a title`);
    if (!extension.entity.trim()) errors.push(`${name} must name an entity`);
    if (own.has(extension.entity)) {
      errors.push(`${name} extends the module's own "${extension.entity}"; build it into the page`);
    }
  }
  return errors;
}

/** Returns every manifest validation error (empty when valid). */
const API_SCOPE_RE = /^\/api\/[a-z0-9][a-z0-9_-]*(?:\/[a-z0-9][a-z0-9_-]*)*\/$/;

/** True for a well-formed `apiScopes` entry: `/api/<area>/…/`, and `/api/ext/<name>/` at least. */
export function isValidApiScope(scope: string): boolean {
  if (!API_SCOPE_RE.test(scope)) return false;
  return !scope.startsWith('/api/ext/') || scope.split('/').length >= 5;
}

/**
 * Every `/api/…/` prefix `host.fetch` may reach for a module: its own
 * `/api/ext/<backendApiModule ?? id>/` plus each valid `apiScopes` entry.
 */
export function moduleApiPrefixes(
  module: Pick<PlatformModule, 'id' | 'backendApiModule' | 'apiScopes'>,
): readonly string[] {
  const own = `/api/ext/${module.backendApiModule ?? module.id}/`;
  const extra = (module.apiScopes ?? []).filter(isValidApiScope);
  return [...new Set([own, ...extra])];
}

export function validateModule(module: PlatformModule): ModuleValidationResult {
  const errors: string[] = [];
  for (const scope of module.apiScopes ?? []) {
    if (!isValidApiScope(scope)) {
      errors.push(
        `Module "${module.id}" apiScopes entry "${scope}" must look like "/api/<area>/" (lowercase, trailing slash, never bare "/api/" or "/api/ext/")`,
      );
    }
  }
  if (!module.id || !ID_RE.test(module.id)) {
    errors.push(`Module id "${module.id}" must be lowercase kebab-case`);
  }
  if (!module.title.trim()) {
    errors.push(`Module "${module.id}" missing title`);
  }
  if (!CATEGORY_SET.has(module.category)) {
    errors.push(`Module "${module.id}" declares unknown category "${String(module.category)}"`);
  }
  const suite = module.suite ?? 'kernel';
  if (!SUITE_SET.has(suite)) {
    errors.push(`Module "${module.id}" declares unknown suite "${String(suite)}"`);
  }
  const pages = module.pages ?? [];
  const entities = module.entities ?? [];
  const hasContributions =
    pages.length > 0 ||
    entities.length > 0 ||
    (module.recordExtensions?.length ?? 0) > 0 ||
    (module.commands?.length ?? 0) > 0 ||
    (module.searchProviders?.length ?? 0) > 0 ||
    (module.studioActions?.length ?? 0) > 0 ||
    (module.shortcuts?.length ?? 0) > 0 ||
    (module.panels?.length ?? 0) > 0 ||
    (module.settingsTabs?.length ?? 0) > 0 ||
    (module.adminModules?.length ?? 0) > 0 ||
    (module.hooks?.length ?? 0) > 0 ||
    (module.languages?.length ?? 0) > 0;
  if (!hasContributions) {
    errors.push(`Module "${module.id}" declares no pages, entities, or platform contributions`);
  }
  const seenPaths = new Set<string>();
  for (const page of pages) {
    if (!page.href && !page.load) {
      errors.push(`Module "${module.id}" page "${page.path}" must declare either load or href`);
    }
    if (seenPaths.has(page.path)) {
      errors.push(`Module "${module.id}" repeats path "${page.path}"`);
    }
    seenPaths.add(page.path);
  }
  for (const surface of entities) {
    if (seenPaths.has(surface.id)) {
      errors.push(`Module "${module.id}" repeats path "${surface.id}"`);
    }
    seenPaths.add(surface.id);
  }
  errors.push(...recordExtensionErrors(module));
  return { ok: errors.length === 0, errors };
}

/** Validates and returns a unified `PlatformModule` manifest (throws on invalid config). */
export function defineModule(module: PlatformModule): PlatformModule {
  const { ok, errors } = validateModule(module);
  if (!ok) {
    throw new Error(`Invalid LinearBits module:\n- ${errors.join('\n- ')}`);
  }
  return module;
}

/** Validates a pack's default export (one `PlatformModule` or a list of them). */
export function modulesOf(value: unknown, source: string): readonly PlatformModule[] {
  const list = Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : null;
  if (!list || list.length === 0) {
    throw new Error(`${source}: default-export defineModule(...) or defineModule(...)[]`);
  }
  return list.map((entry) => {
    const mod = entry as PlatformModule;
    if (!mod || typeof mod !== 'object' || typeof mod.id !== 'string') {
      throw new Error(`${source}: every module entry must come from defineModule(...)`);
    }
    return defineModule(mod);
  });
}

/** Validates and returns a declarative ERP entity surface. */
export function defineEntitySurface(surface: EntitySurface): EntitySurface {
  if (!ID_RE.test(surface.id)) {
    throw new Error(`Entity surface id "${surface.id}" must be kebab-case`);
  }
  if (surface.fields.length === 0) {
    throw new Error(`Entity surface "${surface.id}" has no fields`);
  }
  const keys = new Set<string>();
  for (const field of surface.fields) {
    if (keys.has(field.key)) {
      throw new Error(`Entity surface "${surface.id}" repeats "${field.key}"`);
    }
    keys.add(field.key);
    if (field.type === 'enum' && !field.options?.length) {
      throw new Error(`Enum field "${surface.id}.${field.key}" needs options`);
    }
  }
  if (surface.statusTabs?.length) {
    const status = surface.fields.find((f) => f.key === (surface.statusField ?? 'status'));
    if (status?.type !== 'enum') {
      throw new Error(`Entity surface "${surface.id}" has status tabs but no enum status field`);
    }
    for (const tab of surface.statusTabs) {
      if (!status.options?.some((o) => o.value === tab)) {
        throw new Error(`Entity surface "${surface.id}" tab "${tab}" is not a status option`);
      }
    }
  }
  const actionIds = new Set<string>();
  for (const action of surface.actions ?? []) {
    if (actionIds.has(action.id)) {
      throw new Error(`Entity surface "${surface.id}" repeats action "${action.id}"`);
    }
    actionIds.add(action.id);
  }
  return surface;
}

/** Resolves a module's effective suite (`'kernel'` default). */
export function moduleSuite(module: PlatformModule): ErpSuiteId {
  return module.suite ?? 'kernel';
}

/** Resolves a module's effective execution scope (`'personal' | 'workspace' | 'both'`). */
export function moduleScope(module: PlatformModule): ModuleScope {
  return module.scope ?? 'workspace';
}

/** True when a module works in Personal & Learning Mode without a company workspace. */
export function isPersonalReady(module: PlatformModule): boolean {
  const scope = moduleScope(module);
  return scope === 'personal' || scope === 'both';
}

/** Backend module codes a module needs, applying the `[id]` default for workspace modules. */
export function moduleBackendCodes(module: PlatformModule): readonly string[] {
  if (module.backendModules !== undefined) return module.backendModules;
  return moduleScope(module) === 'workspace' ? [module.id] : [];
}

/** True when the module requires the embedded ERP runtime (`/api/v1`) to run. */
export function moduleNeedsWorkspace(module: PlatformModule): boolean {
  if (!isPersonalReady(module)) return true;
  if (moduleBackendCodes(module).length > 0 || (module.entities?.length ?? 0) > 0) return true;
  return (module.pages ?? []).some((page) => (page.backendModules?.length ?? 0) > 0);
}

/**
 * Platform services every tenant has: the bootstrap's `plugins` never lists
 * them, so a screen gated on one stays available.
 */
const PLATFORM_SERVICES: ReadonlySet<string> = new Set([
  'accounting',
  'ai',
  'apikeys',
  'core_dashboard',
  'export',
  'system',
  'templates',
  'webhooks',
]);

/** True when any one of `codes` is enabled (or no codes / no enablement data). */
export function areBackendCodesEnabled(
  codes: readonly string[] | undefined,
  enabled: ReadonlySet<string> | undefined,
): boolean {
  if (!codes?.length || !enabled || enabled.size === 0) return true;
  return codes.some((raw) => {
    const code = raw.toLowerCase();
    return PLATFORM_SERVICES.has(code) || enabled.has(code);
  });
}

export interface ModuleHomePathOptions {
  readonly pagePath?: string | undefined;
  readonly workspaceMode?: 'personal' | 'company' | undefined;
  readonly query?: string | undefined;
}

type ModulePathTarget = Pick<
  PlatformModule,
  'id' | 'basePath' | 'scope' | 'backendModules' | 'entities' | 'pages'
>;

function appendPathSuffix(path: string, subPath: string, query?: string): string {
  const trimmedSub = subPath.replace(/^\/+|\/+$/g, '');
  const base = path === '/' ? '/' : path.replace(/\/+$/g, '');
  const combined = trimmedSub ? (base === '/' ? `/${trimmedSub}` : `${base}/${trimmedSub}`) : base;
  if (!query) return combined;
  const normalizedQuery = query.startsWith('?') ? query : `?${query}`;
  return `${combined}${normalizedQuery}`;
}

/**
 * Resolves the canonical URL path for a module (or module ID) across explicit
 * page `href`, `basePath`, Personal Mode (`/ext/<id>`), and ERP Workspace (`/erp/<id>`).
 */
export function moduleHomePath(
  moduleOrId: ModulePathTarget | string,
  options: ModuleHomePathOptions = {},
): string {
  const pagePath = (options.pagePath ?? '').replace(/^\/+|\/+$/g, '');
  if (typeof moduleOrId === 'string') {
    const root = options.workspaceMode === 'company' ? `/erp/${moduleOrId}` : `/ext/${moduleOrId}`;
    return appendPathSuffix(root, pagePath, options.query);
  }
  const matchedPage = (moduleOrId.pages ?? []).find(
    (page) => page.path.replace(/^\/+|\/+$/g, '') === pagePath,
  );
  if (matchedPage?.href) {
    return appendPathSuffix(matchedPage.href, '', options.query);
  }
  if (moduleOrId.basePath) {
    const normalizedBase = moduleOrId.basePath.startsWith('/')
      ? moduleOrId.basePath
      : `/${moduleOrId.basePath}`;
    return appendPathSuffix(normalizedBase, pagePath, options.query);
  }
  const root =
    options.workspaceMode === 'company' || moduleNeedsWorkspace(moduleOrId as PlatformModule)
      ? `/erp/${moduleOrId.id}`
      : `/ext/${moduleOrId.id}`;
  return appendPathSuffix(root, pagePath, options.query);
}
