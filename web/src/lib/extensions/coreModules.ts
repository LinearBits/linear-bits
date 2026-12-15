import type { HostModuleSpec } from '@linearbits/sdk/plugin';
import type { FeatureFlagKey } from '@/lib/featureFlags';
import { CORE_MODULE_ROUTES } from '@/lib/navigation/routeManifest.generated';

/**
 * A module built into Learn. Extension packs name one in `requires` to build
 * on it (an invoicing pack requiring `billing`), and are off whenever its
 * switch is off.
 */
export interface CoreModuleSpec {
  /** Kebab-case ID packs use in `requires`. No pack may take it. */
  id: string;
  title: string;
  /** Catalog group, shared with the Go core modules in `backend/internal/app/core_modules.go`. */
  category: string;
  description: string;
  /** Module switch: a core feature flag, evaluated with its dependencies. */
  flag: FeatureFlagKey;
  /** Gated app routes this module owns: the pages whose `*.route.ts` names it in `core`. */
  routes: readonly string[];
  /**
   * Go core modules that serve its API, by catalog name. The first is the
   * primary one: a pack's Go module that builds on this core module requires it.
   */
  backend: readonly string[];
}

const CORE_MODULE_SPECS = [
  {
    id: 'learn',
    title: 'Learn',
    category: 'Learning',
    description:
      'Courses, problems, practice plans, Memory Rooms, articles, and learning analytics.',
    flag: 'learn',
    backend: ['learning', 'content', 'prep', 'games', 'problem-canvases', 'credentials', 'orbit'],
  },
  {
    // The reader lives in the sibling memory-language checkout; its progress
    // API is part of the Go learning module.
    id: 'memory-language',
    title: 'Memory Language',
    category: 'Learning',
    description: 'The BigO City field grammar, its chapter pages, and the City Decoder quiz.',
    flag: 'memory_language',
    backend: ['learning'],
  },
  {
    id: 'certifications',
    title: 'Certifications',
    category: 'Learning',
    description: 'Certification tracks with proctored exams and verifiable credentials.',
    flag: 'certifications',
    backend: ['certifications'],
  },
  {
    id: 'dojo',
    title: 'Dojo',
    category: 'Learning',
    description: 'Per-problem practice games and recall drills.',
    flag: 'dojo',
    backend: ['games'],
  },
  {
    id: 'pattern-verse',
    title: 'BigO City',
    category: 'Learning',
    description: 'The algorithm character universe.',
    flag: 'pattern_verse',
    backend: [],
  },
  {
    id: 'tech',
    title: 'Tech Encyclopedia',
    category: 'Learning',
    description: 'Technology skill pages and the knowledge base.',
    flag: 'tech',
    backend: ['tech-skills'],
  },
  {
    id: 'mobile',
    title: 'Mobile deck',
    category: 'Learning',
    description: 'Phone-sized memorize and practice cards.',
    flag: 'mobile',
    backend: [],
  },
  {
    id: 'interview',
    title: 'Interviews',
    category: 'Career',
    description: 'Mock interviews, the interview canvas, and scheduling.',
    flag: 'interview',
    backend: ['interview', 'scheduling', 'company', 'canvas', 'collab'],
  },
  {
    id: 'jobs',
    title: 'Jobs',
    category: 'Career',
    description: 'Job search, applications, résumés, and AI Apply.',
    flag: 'jobs',
    backend: ['jobs', 'resume'],
  },
  {
    id: 'billing',
    title: 'Billing',
    category: 'Commerce',
    description: 'Plans, pricing, checkout, and unlocks.',
    flag: 'billing',
    backend: ['billing'],
  },
  {
    id: 'erp',
    title: 'Linear ERP',
    category: 'Operations',
    description:
      'Multi-tenant ERP core (Finance, Inventory, POS, Purchasing, Receiving, HR, Payroll, Workflows, and domain modules).',
    flag: 'erp',
    // The `/erp` shell stays open; this switch gates its company screens there,
    // so no page declares `core: 'erp'`.
    backend: ['erp'],
  },
  {
    id: 'games',
    title: 'Games arcade',
    category: 'Workspace',
    description: 'Multiplayer party games, board classics, and a shared timer in live rooms.',
    flag: 'games',
    backend: ['games'],
  },
  {
    id: 'experiments',
    title: 'Experiments Lab',
    category: 'Labs',
    description: 'Prototype surfaces before they ship.',
    flag: 'experiments',
    backend: [],
  },
] satisfies Omit<CoreModuleSpec, 'routes'>[];

/** The core modules, each with the routes whose `*.route.ts` declares it as their `core`. */
export const CORE_MODULES: readonly CoreModuleSpec[] = Object.freeze(
  CORE_MODULE_SPECS.map((spec) => ({
    ...spec,
    routes: (CORE_MODULE_ROUTES as Partial<Record<string, readonly string[]>>)[spec.id] ?? [],
  })),
);

/** What the SDK registry needs to resolve `requires` on a core module. */
export const CORE_HOST_MODULES: readonly HostModuleSpec[] = CORE_MODULES.map(({ id, flag }) => ({
  id,
  flag,
}));

const CORE_MODULE_FLAGS: ReadonlySet<string> = new Set(CORE_MODULES.map((module) => module.flag));

/** True when `key` is the switch of a core module. */
export function isCoreModuleFlag(key: string): key is FeatureFlagKey {
  return CORE_MODULE_FLAGS.has(key);
}

const byId = new Map(CORE_MODULES.map((module) => [module.id, module]));

/** The core module with this ID, if any. */
export function coreModuleById(id: string): CoreModuleSpec | undefined {
  return byId.get(id);
}
