import {
  DEFAULT_SCRATCH_LANG,
  isScratchLang,
  SCRATCH_TEMPLATES,
  type ScratchLang,
  type ScratchType,
} from '@/store/persistence/scratchTemplates';
import { blocksJsonFromMarkdown, isBlocksJson } from '@/store/persistence/scratchNoteBlocks';
import type {
  ScratchExample,
  ScratchItem,
  ScratchLessonBinding,
  ScratchSnippetBinding,
} from './types';

export const GUEST_SCRATCH_SCOPE = 'guest';
export const DEFAULT_NOTE_ID = 'default-scratch-note';
const STARTER_SANDBOX_ID = 'starter-algorithm-sandbox';

/**
 * Starter pads carry fixed times older than any edit. Stamped with the clock,
 * the untouched template in a new browser was newer than the learner's saved
 * work, and the first sync replaced that work with the template.
 */
const STARTER_SANDBOX_STAMP = 1;
const STARTER_DESIGN_STAMP = 2;

/** True for the stamp of a starter pad nobody has edited. */
export function isStarterStamp(stamp: number): boolean {
  return stamp <= STARTER_DESIGN_STAMP;
}

export function defaultWidthsForCount(count: number): number[] {
  if (count <= 1) return [100];
  if (count === 2) return [50, 50];
  return [33.33, 33.33, 33.34];
}

export function createDefaultItems(): ScratchItem[] {
  const now = Date.now();
  const defaultNote: ScratchItem = {
    id: DEFAULT_NOTE_ID,
    title: 'My Notes',
    type: 'markdown',
    codeLang: DEFAULT_SCRATCH_LANG,
    content: '# My Scratch Notes\n\nJot down thoughts, edge cases, formulas, or reminders.\n',
    tags: ['notes'],
    pinned: true,
    createdAt: now - 3000,
    updatedAt: now - 3000,
  };

  const algoTemplate = SCRATCH_TEMPLATES.find((t) => t.id === 'algorithm-sandbox')!;
  const algoScratch: ScratchItem = {
    id: STARTER_SANDBOX_ID,
    title: algoTemplate.title,
    type: algoTemplate.type,
    codeLang: algoTemplate.codeLang,
    content: algoTemplate.content,
    tags: [...algoTemplate.tags],
    pinned: false,
    createdAt: STARTER_SANDBOX_STAMP,
    updatedAt: STARTER_SANDBOX_STAMP,
  };

  const sysDesignTemplate = SCRATCH_TEMPLATES.find((t) => t.id === 'system-design')!;
  const whiteboardScratch: ScratchItem = {
    id: 'starter-system-design',
    title: sysDesignTemplate.title,
    type: sysDesignTemplate.type,
    codeLang: sysDesignTemplate.codeLang,
    content: sysDesignTemplate.content,
    tags: [...sysDesignTemplate.tags],
    pinned: false,
    createdAt: STARTER_DESIGN_STAMP,
    updatedAt: STARTER_DESIGN_STAMP,
  };

  return [defaultNote, algoScratch, whiteboardScratch];
}

const SCRATCH_TYPES: ReadonlySet<string> = new Set<ScratchType>(['code', 'whiteboard', 'markdown']);

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function normalizeLesson(value: unknown): ScratchLessonBinding | undefined {
  if (value === null || typeof value !== 'object') return undefined;
  const row = value as Record<string, unknown>;
  const lessonId = optionalString(row.lessonId);
  if (!lessonId) return undefined;
  const lessonTitle = optionalString(row.lessonTitle);
  const blockId = optionalString(row.blockId);
  return {
    lessonId,
    ...(lessonTitle ? { lessonTitle } : {}),
    ...(blockId ? { blockId } : {}),
  };
}

function normalizeSnippet(value: unknown): ScratchSnippetBinding | undefined {
  if (value === null || typeof value !== 'object') return undefined;
  const row = value as Record<string, unknown>;
  const key = optionalString(row.key);
  const itemId = optionalString(row.itemId);
  const lang = optionalString(row.lang);
  if (!key || !itemId || !lang || typeof row.source !== 'string') return undefined;
  return {
    key,
    itemId,
    lang,
    source: row.source,
    // Empty stdin / expected output are authored values, not absent ones.
    ...(typeof row.stdin === 'string' ? { stdin: row.stdin } : {}),
    ...(typeof row.expectedStdout === 'string' ? { expectedStdout: row.expectedStdout } : {}),
    ...(optionalString(row.challenge) ? { challenge: row.challenge as string } : {}),
    ...(optionalString(row.gateItemId) ? { gateItemId: row.gateItemId as string } : {}),
  };
}

function normalizeExamples(value: unknown): ScratchExample[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const examples = value.flatMap((entry): ScratchExample[] => {
    if (entry === null || typeof entry !== 'object') return [];
    const row = entry as Record<string, unknown>;
    const id = optionalString(row.id);
    if (!id || typeof row.input !== 'string') return [];
    return [
      {
        id,
        label: optionalString(row.label) ?? id,
        input: row.input,
        ...(typeof row.expected === 'string' ? { expected: row.expected } : {}),
      },
    ];
  });
  return examples.length ? examples : undefined;
}

/**
 * Note tabs other than the synced pad hold a block document. A tab saved before
 * that holds markdown-ish text; it is converted once, line for line, and marked.
 */
export function noteContent(content: string): string {
  return isBlocksJson(content) ? content : blocksJsonFromMarkdown(content);
}

/**
 * One persisted row, or null when it cannot be rendered. A hand-edited or
 * older-shape blob used to reach the UI as-is, so a row missing `content` or
 * `tags` crashed the pad on its first string/array call.
 */
export function normalizeScratch(value: unknown, onMigrateNote?: () => void): ScratchItem | null {
  if (value === null || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || !row.id) return null;
  const now = Date.now();
  const createdAt = Number.isFinite(row.createdAt) ? (row.createdAt as number) : now;
  const type =
    typeof row.type === 'string' && SCRATCH_TYPES.has(row.type)
      ? (row.type as ScratchType)
      : 'code';
  const rawContent = typeof row.content === 'string' ? row.content : '';
  // The pinned My Notes tab mirrors the account-synced pad note, which keeps its
  // own encoding (see ScratchNoteCard); every other note tab is a block document.
  const blockNote =
    type === 'markdown' && (row.id !== DEFAULT_NOTE_ID || row.noteFormat === 'blocks');
  const lesson = normalizeLesson(row.lesson);
  const snippet = type === 'code' ? normalizeSnippet(row.snippet) : undefined;
  const examples = type === 'code' ? normalizeExamples(row.examples) : undefined;
  const codeLang = isScratchLang(row.codeLang) ? row.codeLang : 'typescript';
  let content = rawContent;
  if (blockNote && row.noteFormat !== 'blocks') {
    onMigrateNote?.();
    content = noteContent(rawContent);
  }
  return {
    id: row.id,
    title: typeof row.title === 'string' ? row.title : 'Untitled',
    type,
    codeLang,
    content,
    ...(blockNote ? { noteFormat: 'blocks' as const } : {}),
    ...(typeof row.problemId === 'string' && row.problemId ? { problemId: row.problemId } : {}),
    ...(typeof row.problemTitle === 'string' && row.problemTitle
      ? { problemTitle: row.problemTitle }
      : {}),
    ...(lesson ? { lesson } : {}),
    ...(snippet ? { snippet } : {}),
    ...(examples ? { examples } : {}),
    tags: Array.isArray(row.tags) ? row.tags.filter((t): t is string => typeof t === 'string') : [],
    pinned: row.pinned === true,
    // My Notes mirrors the synced pad note and is never archived.
    ...(row.archived === true && row.id !== DEFAULT_NOTE_ID
      ? {
          archived: true,
          ...(optionalString(row.archivedAt) ? { archivedAt: row.archivedAt as string } : {}),
        }
      : {}),
    createdAt,
    updatedAt: Number.isFinite(row.updatedAt) ? (row.updatedAt as number) : createdAt,
  };
}

/**
 * Text safe inside a Java comment: javac reads `\u` escapes even there, and a
 * stray star-slash would end the comment.
 */
function javaCommentText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\*\//g, '* /');
}

/** A runnable starter for a problem's scratch, in the scratch's language. */
export function problemStarterCode(subject: string, lang: ScratchLang): string {
  switch (lang) {
    case 'java':
      return `/**
 * Scratchpad for: ${javaCommentText(subject)}
 * Test ideas, edge cases, and helper methods.
 */
public class Main {
    static Object solution() {
        // TODO: implement
        return null;
    }

    public static void main(String[] args) {
        System.out.println("Testing: " + solution());
    }
}
`;
    case 'python':
      return `# Scratchpad for: ${subject}
# Test ideas, edge cases, and helper functions.

def solution():
    # TODO: implement
    return None

print("Testing:", solution())
`;
    case 'go':
      return `// Scratchpad for: ${subject}
// Test ideas, edge cases, and helper functions.
package main

import "fmt"

func solution() interface{} {
	// TODO: implement
	return nil
}

func main() {
	fmt.Println("Testing:", solution())
}
`;
    default:
      return `/**
 * Scratchpad for: ${subject}
 * Test ideas, edge cases, and helper functions.
 */

function solution() {
  // TODO: implement
}

console.log("Testing:", solution());
`;
  }
}

/** The snippet key a lesson draft and its certification row share. */
export function snippetScratchKey(itemId: string, lang: string): string {
  return `snippet:${itemId}:${lang}`;
}

const SNIPPET_LANGS: Readonly<Record<string, ScratchLang>> = {
  go: 'go',
  golang: 'go',
  python: 'python',
  python3: 'python',
  py: 'python',
  java: 'java',
  typescript: 'typescript',
  ts: 'typescript',
  javascript: 'javascript',
  js: 'javascript',
};

export function scratchLangFor(lang: string): ScratchLang | null {
  return SNIPPET_LANGS[lang.trim().toLowerCase()] ?? null;
}
