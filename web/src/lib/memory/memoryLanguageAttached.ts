/**
 * Whether this build mounts the linear-memory-language-oss checkout. A detached
 * (OSS) build serves the `unavailableMemoryLanguage` stubs instead, so nothing
 * may advertise Memory Language: no nav entry, no sitemap row.
 *
 * The build defines `VITE_MEMORY_LANGUAGE_ATTACHED` from vite.config's
 * `MEMORY_LANGUAGE_ATTACHED`; only an explicit 'false' reads as detached.
 */
export function memoryLanguageAttached(): boolean {
  return import.meta.env.VITE_MEMORY_LANGUAGE_ATTACHED !== 'false';
}
