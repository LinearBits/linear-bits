/**
 * Master switch for the Big Fat Notebook lesson skin. Mirrors the
 * `notebook_skin` site-config flag: SiteConfigProvider publishes it here so
 * non-React callers (lessonBookLayout) keep a synchronous read.
 */
let notebookSkinEnabled = true;

export function setNotebookSkinEnabled(enabled: boolean): void {
  notebookSkinEnabled = enabled;
}

/**
 * Lessons that keep the classic reading view. The lesson book (two-page
 * notebook spread, text page | code page, problem study row) is the standard
 * for every course; add an id here only to opt one lesson out.
 */
const NOTEBOOK_SKIN_EXCLUDED_LESSON_IDS: readonly string[] = Object.freeze([]);

export function isNotebookSkinLesson(lessonId: string): boolean {
  return (
    notebookSkinEnabled &&
    lessonId.trim().length > 0 &&
    !NOTEBOOK_SKIN_EXCLUDED_LESSON_IDS.includes(lessonId)
  );
}
