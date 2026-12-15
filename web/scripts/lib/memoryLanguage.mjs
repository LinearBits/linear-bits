// The Memory Language sources live in the sibling checkout ../linear-memory-language-oss:
// the grammar, book and room-spec docs, the designed-asset catalog workstation,
// the authoring art, and Big O City (city/). Learn keeps the UI and the files
// generated from those sources; every script that reads a source resolves it here.

import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MEMORY_LANGUAGE_REPO = 'linear-memory-language-oss';
export const MEMORY_LANGUAGE_REQUIRE_ENV = 'LINEARBITS_REQUIRE_MEMORY_LANGUAGE_SOURCE';

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** The checkout beside linear-bits-oss, overridable with MEMORY_LANGUAGE_DIR. */
export const MEMORY_LANGUAGE_ROOT = path.resolve(
  process.env.MEMORY_LANGUAGE_DIR || path.join(webRoot, '../..', MEMORY_LANGUAGE_REPO),
);

/** An absolute path inside the linear-memory-language-oss checkout. */
export function memoryLanguagePath(...parts) {
  return path.join(MEMORY_LANGUAGE_ROOT, ...parts);
}

export function hasMemoryLanguage() {
  return existsSync(memoryLanguagePath('docs', 'memory-room-grammar.md'));
}

/** Throws unless the checkout is present. */
export function requireMemoryLanguage(what) {
  if (hasMemoryLanguage()) return MEMORY_LANGUAGE_ROOT;
  throw new Error(
    `${what} reads Memory Language sources from ../${MEMORY_LANGUAGE_REPO}; ` +
      `check it out beside linear-bits-oss (or set MEMORY_LANGUAGE_DIR).`,
  );
}

/**
 * Whether a missing checkout fails instead of skipping: when
 * LINEARBITS_REQUIRE_MEMORY_LANGUAGE_SOURCE=1, and in GitHub Actions unless a
 * detached job sets it to 0, since every host workflow checks the sibling out.
 */
function memoryLanguageSourceRequired(env = process.env) {
  const flag = env[MEMORY_LANGUAGE_REQUIRE_ENV];
  return flag === '1' || (flag !== '0' && env.GITHUB_ACTIONS === 'true');
}

/**
 * True when a source check should be skipped: the checkout is missing and the
 * source is not required (see memoryLanguageSourceRequired). The generated
 * files Learn ships are committed here, so a detached checkout still builds.
 */
export function skipWithoutMemoryLanguage(what) {
  if (hasMemoryLanguage()) return false;
  if (memoryLanguageSourceRequired()) requireMemoryLanguage(what);
  console.warn(`${what}: skipped, ../${MEMORY_LANGUAGE_REPO} is not checked out.`);
  return true;
}
