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
      example: { stdin: string; stdout: string };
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
