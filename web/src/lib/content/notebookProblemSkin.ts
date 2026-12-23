import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

/**
 * Kill switch for the Big Fat Notebook problem-book skin. Mirrors the
 * `notebook_skin` site-config flag: SiteConfigProvider publishes it onto
 * `AppRuntime` so non-React callers keep a synchronous read.
 */
interface NotebookProblemSkinState {
  enabled: boolean;
}

const NOTEBOOK_PROBLEM_SKIN_TOKEN = createRuntimeToken<NotebookProblemSkinState>(
  'lib/content/notebookProblemSkin',
);

function skinState(runtime: AppRuntime): NotebookProblemSkinState {
  return runtime.get(NOTEBOOK_PROBLEM_SKIN_TOKEN, () => ({ enabled: true }));
}

export function setNotebookProblemSkinEnabled(
  enabled: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  skinState(runtime).enabled = enabled;
}

/**
 * The skin is on for every problem that renders the overview book
 * (AnimatedOverviewBody); text-only concept courses never reach this gate.
 * List ids here to opt individual problems back OUT to the standard book.
 */
export const NOTEBOOK_PROBLEM_SKIN_EXCLUDED_IDS: ReadonlySet<string> = new Set<string>([]);

export function isNotebookProblemSkinItem(
  itemId: string,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  const enabled = skinState(runtime).enabled;
  return enabled && itemId.trim().length > 0 && !NOTEBOOK_PROBLEM_SKIN_EXCLUDED_IDS.has(itemId);
}
