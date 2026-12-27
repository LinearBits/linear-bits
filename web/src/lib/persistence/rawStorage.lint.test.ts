import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Shrink-only guard for direct `localStorage` / `sessionStorage` access.
 *
 * New code must use `safeLocal` / `safeSession` (or `safeLocalStorage` /
 * `safeSessionStorage` / `eachStorageKey`) from `@/lib/persistence/safeStorage`
 * so SecurityError thrown by the getter itself is handled uniformly.
 */
const SRC = join(dirname(fileURLToPath(import.meta.url)), '../..');
const MODULES_DIR = join(SRC, 'modules');
const SAFE_STORAGE_FILE = join(SRC, 'lib/persistence/safeStorage.ts');

const RAW_STORAGE_CALL =
  /\b(?:window\.)?(?:localStorage|sessionStorage)\.(?:getItem|setItem|removeItem|key|clear|length)\b/;

/**
 * Remaining files with intentional non-trivial storage semantics (shrink-only).
 * Remove an entry once its file no longer accesses raw storage.
 */
const ALLOWED: ReadonlyMap<string, string> = new Map([
  ['src/lib/analytics/engagement.ts', 'volatile in-memory session id fallback on storage error'],
  ['src/lib/navigation/ideaBoardInbox.ts', 'caller branches on writeInbox boolean success'],
  ['src/lib/runtime/staleChunkRecovery.ts', 'sets persisted flag to fall back to history.state'],
  ['src/shell/ErrorBoundary.tsx', 'enumerates storage keys with custom preservation rules'],
  ['src/shell/chrome/GlobalCodeLanguageSelect.tsx', 'returns true when storage access throws'],
  ['src/store/dojo/dojoShell.tsx', 'verifies write read-back and returns boolean success'],
  [
    'src/store/persistence/memoryLanguageQuizProgress.ts',
    'tracks storageWriteFailed flag across reads and writes',
  ],
  [
    'src/surfaces/career/interview/board/BoardChromeAutoHide.tsx',
    'takeCoachMark returns false on storage error',
  ],
  [
    'src/surfaces/career/interview/board/IdeaBoardPresenter.tsx',
    'skips setHint(true) when storage throws',
  ],
  [
    'src/surfaces/career/interview/board/boardLocalOwner.ts',
    'atomic unowned-to-owned migration keeping unowned copy on failure',
  ],
  [
    'src/surfaces/career/interview/board/ideaBoardPrivateLayer.ts',
    'reports save errors and warns on restore failure',
  ],
  ['src/surfaces/career/interview/board/localDraftStore.ts', 'tracks failed save state'],
  [
    'src/surfaces/career/interview/board/localIdeaBoardDoc.ts',
    'reports save errors and logs console.error on persistence failure',
  ],
  [
    'src/surfaces/career/interview/board/problemCanvasDoc.ts',
    'reports save errors and handles quota/restore failures',
  ],
  [
    'src/surfaces/career/interview/board/useBoardFullWindow.ts',
    'falls back to runtime in-memory mode flag on storage error',
  ],
  [
    'src/surfaces/career/interview/study/localStudyBoardDoc.ts',
    'reports save errors and logs persistence failure',
  ],
  [
    'src/surfaces/collaboration/games/shell/puzzle/lib.ts',
    'writeGallery/writeBest return boolean success and sync stateStore',
  ],
  [
    'src/surfaces/learning/article-studio/articleDraftStorage.ts',
    'intentionally unguarded so callers handle quota errors',
  ],
  [
    'src/surfaces/learning/learn/memory-room/study/roomNotes.ts',
    'writeLog returns boolean success so UI warns on unsaved notes',
  ],
]);

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    if (entry === 'node_modules' || entry === '_generated') return [];
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry) && !/\.(test|testSupport)\.tsx?$/.test(entry) ? [full] : [];
  });
}

function findRawStorageFiles(): Set<string> {
  const hits = new Set<string>();
  for (const file of sourceFiles(SRC)) {
    if (file.startsWith(MODULES_DIR) || file === SAFE_STORAGE_FILE) continue;
    const code = stripComments(readFileSync(file, 'utf8'));
    if (RAW_STORAGE_CALL.test(code)) {
      hits.add(file.replace(SRC, 'src'));
    }
  }
  return hits;
}

describe('browser storage goes through safeStorage', () => {
  it('forbids new direct localStorage/sessionStorage access outside ALLOWED', () => {
    const found = findRawStorageFiles();
    const offenders = [...found].filter((rel) => !ALLOWED.has(rel)).sort();
    expect(
      offenders,
      'Use safeLocal / safeSession from @/lib/persistence/safeStorage instead of raw localStorage/sessionStorage.',
    ).toEqual([]);
  });

  it('keeps ALLOWED shrink-only with no stale entries', () => {
    const found = findRawStorageFiles();
    const stale = [...ALLOWED.keys()].filter((rel) => !found.has(rel)).sort();
    expect(stale, 'Remove stale entries from ALLOWED in rawStorage.lint.test.ts.').toEqual([]);
  });
});
