/**
 * The ONE alias table for language ids, deliberately free of CodeMirror imports.
 *
 * This lived in `languageExtension.ts` next to the CodeMirror language loaders.
 * Read-only consumers that only need to resolve an alias — Shiki snippet highlighting,
 * and `HighlightedCode` through it — must not pull those packs. Keep this module
 * dependency-free so it stays cheap to import: `@/lib/run/runnerTypes` and
 * `@/lib/programmingLanguage` both sit near the boot graph and now import it.
 *
 * WHY ONE TABLE. Three normalizers used to carry their own hand-copied alias list
 * and drift apart, and the drift was silent: `golang` was missing from the editor's
 * copy, so DB content tagged `golang` ran as Go in the sandbox while the editor fell
 * through to plain text — no syntax highlighting, no Go grammar, 2-space indent
 * instead of tabs. `jsx`/`tsx` were missing from the runner's copy the same way.
 * `languageAliases.test.ts` is the gate that replaced the "keep these in sync"
 * comment; it walks this table and asserts all three normalizers agree.
 */

/**
 * Alias -> canonical language id. Values must themselves be canonical: an alias
 * that resolves to another alias would need a second pass that no normalizer makes.
 */
export const LANGUAGE_ALIASES: Readonly<Record<string, string>> = {
  golang: 'go',
  node: 'javascript',
  jsx: 'javascript',
  js: 'javascript',
  tsx: 'typescript',
  ts: 'typescript',
  python3: 'python',
  py: 'python',
};

/**
 * WHY THE ACCEPT-SETS STAY SEPARATE. Sharing the alias table is safe; sharing an
 * accept-set is not. `normalizeProgrammingLanguage` is a closed three-value enum
 * whose `null` return is load-bearing — `runnerVariantIdentity` uses it to decide
 * which solution variants are executable at all, and two build-time generators
 * (`runnerVariantSupportGeneration.mts`, `check-production-runner-compatibility.mts`)
 * read it, so widening it moves generated artifacts and the runner-compat
 * attestation digest. Each normalizer therefore resolves the alias here and then
 * applies its OWN membership test.
 */

/** Canonical lowercase editor language id. Unknown ids pass through unchanged. */
export function normalizeEditorLanguage(lang?: string): string {
  const normalized = (lang ?? '').trim().toLowerCase();
  return LANGUAGE_ALIASES[normalized] ?? normalized;
}
