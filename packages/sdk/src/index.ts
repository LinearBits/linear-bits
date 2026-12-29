export const LINEARBITS_SDK_VERSION = 3;

export {
  areBackendCodesEnabled,
  defineEntitySurface,
  defineModule,
  ERP_SUITE_METADATA,
  ERP_SUITES,
  isPersonalReady,
  moduleBackendCodes,
  moduleNeedsWorkspace,
  moduleScope,
  modulesOf,
  moduleSuite,
  normalizeErpSuiteId,
  parseErpSuitesProfile,
  PLATFORM_CATEGORIES,
  validateModule,
  type EntityAction,
  type EntityActionInput,
  type EntityField,
  type EntityFieldOption,
  type EntityFieldType,
  type EntityRecord,
  type EntitySurface,
  type ErpSuiteId,
  type ErpSuiteMeta,
  type LazyComponentModule,
  type ModuleAccess,
  type ModuleAdminModule,
  type ModuleCommand,
  type ModuleFeatureFlag,
  type ModuleHook,
  type ModuleLanguageAdapter,
  type ModulePage,
  type ModulePanel,
  type ModuleScope,
  type ModuleSearchProvider,
  type ModuleSearchResult,
  type ModuleSettingsTab,
  type ModuleShortcut,
  type ModuleStudioAction,
  type ModuleTone,
  type ModuleValidationResult,
  type PlatformCategory,
  type PlatformEventHandlers,
  type PlatformEventMap,
  type PlatformEventName,
  type PlatformModule,
} from './module';

export type {
  RecordActionExtension,
  RecordActionProps,
  RecordExtension,
  RecordExtensionProps,
  RecordViewExtension,
} from './module';

export {
  DEFAULT_PLATFORM_CONTEXT,
  PlatformContextProvider,
  PlatformHostProvider,
  useOptionalPlatformHost,
  usePlatformContext,
  usePlatformHost,
  type EntityApi,
  type EntityListParams,
  type EntityPage,
  type ModuleStateStore,
  type NotifyTone,
  type PlatformContext,
  type PlatformHost,
  type PlatformViewer,
  type PlatformWorkspace,
} from './host';

export type {
  CourseStudyApi,
  CourseStudyCalculator,
  CourseStudyCalculatorInput,
  CourseStudyCalculatorPreset,
  CourseStudyCheatsheet,
  CourseStudyCheatsheetSection,
  CourseStudyComparisonMatrix,
  CourseStudyComparisonRow,
  CourseStudyDecisionNode,
  CourseStudyDecisionOption,
  CourseStudyDecisionTree,
  CourseStudyEncyclopediaCard,
  CourseStudyEncyclopediaEntry,
  CourseStudyFlashcard,
  CourseStudyGlossaryTerm,
  CourseStudyIdiomPair,
  CourseStudyIdiomTranslator,
  CourseStudyKitInfo,
  CourseStudyMemoryInspector,
  CourseStudyMemoryScenario,
  CourseStudyMemoryStep,
  CourseStudyPart,
  CourseStudyParts,
  CourseStudyRealWorldScenario,
  CourseStudyReferenceCard,
  CourseStudyReferenceDeck,
  CourseStudyRefactorClinic,
  CourseStudyRefactorDrill,
  CourseStudyToolkit,
} from './courseStudy';

export {
  defineRoute,
  validateRoute,
  type RouteChangeFrequency,
  type RouteChrome,
  type RouteCommand,
  type RouteDefinition,
  type RouteFlagGate,
  type RouteNav,
  type RoutePlan,
  type RoutePrefetch,
  type RouteRedirect,
  type RouteSeo,
  type RouteSeoDisallow,
  type RouteSeoRow,
  type RouteTarget,
} from './route';

export {
  createRestEntityApi,
  createStateEntityApi,
  queryEntityRecords,
  type StateEntityApiOptions,
} from './entityClient';

export { isValidApiScope, moduleApiPrefixes } from './module';

export {
  EntityResponseError,
  type EntityResponseSchema,
  type RestEntityApiOptions,
} from './entityClient';

export { hueForCategory, hueForName, initialsOf, MODULE_HUES, type ModuleHue } from './hues';

export {
  canAccessPermission,
  RBAC_ACTION_ALIASES,
  RBAC_RESOURCE_ALIASES,
  type PermissionMap,
} from './rbac';
export { registerRbacAliases } from './rbac';
export type { EntityActionContext } from './module';
export type { EntityRowField, EntityRows } from './module';
export {
  moduleHomePath,
  type ModuleHomePathOptions,
  type ModuleNotificationEvent,
} from './module';
export type {
  EntityDynamicDefault,
  EntityFormPreset,
  EntityRefAutoSelect,
  EntityStarterTemplate,
} from './module';
