import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

/**
 * Master switch for the Big Fat Notebook lesson skin. Mirrors the
 * `notebook_skin` site-config flag: SiteConfigProvider publishes it onto
 * `AppRuntime` so non-React callers (lessonBookLayout) keep a synchronous read.
 */
interface NotebookSkinState {
  enabled: boolean;
}

const NOTEBOOK_SKIN_TOKEN = createRuntimeToken<NotebookSkinState>('lib/content/notebookSkin');

function skinState(runtime: AppRuntime): NotebookSkinState {
  return runtime.get(NOTEBOOK_SKIN_TOKEN, () => ({ enabled: true }));
}

export function setNotebookSkinEnabled(
  enabled: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  skinState(runtime).enabled = enabled;
}

/**
 * Lessons that keep the classic reading view. The lesson book (two-page
 * notebook spread, text page | code page, problem study row) is the standard
 * for every course; add an id here only to opt one lesson out.
 */
const NOTEBOOK_SKIN_EXCLUDED_LESSON_IDS: readonly string[] = Object.freeze([]);

export function isNotebookSkinLesson(
  lessonId: string,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  const enabled = skinState(runtime).enabled;
  return (
    enabled && lessonId.trim().length > 0 && !NOTEBOOK_SKIN_EXCLUDED_LESSON_IDS.includes(lessonId)
  );
}
