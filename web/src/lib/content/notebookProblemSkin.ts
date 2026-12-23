/**
 * Kill switch for the Big Fat Notebook problem-book skin. Mirrors the
 * `notebook_skin` site-config flag: SiteConfigProvider publishes it here so
 * non-React callers keep a synchronous read.
 */
let notebookProblemSkinEnabled = true;

export function setNotebookProblemSkinEnabled(enabled: boolean): void {
  notebookProblemSkinEnabled = enabled;
}

/**
 * The skin is on for every problem that renders the overview book
 * (AnimatedOverviewBody); text-only concept courses never reach this gate.
 * List ids here to opt individual problems back OUT to the standard book.
 */
export const NOTEBOOK_PROBLEM_SKIN_EXCLUDED_IDS: ReadonlySet<string> = new Set<string>([]);

export function isNotebookProblemSkinItem(itemId: string): boolean {
  return (
    notebookProblemSkinEnabled &&
    itemId.trim().length > 0 &&
    !NOTEBOOK_PROBLEM_SKIN_EXCLUDED_IDS.has(itemId)
  );
}
