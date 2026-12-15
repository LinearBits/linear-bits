import { useMemo } from 'react';
import { useMlTool } from '@/hooks/useMlInsight';
import { growthLabel, growthWeight, parseGrowth } from '@/lib/codeanalysis/growth';
import { fnv1a32 } from '@/lib/utils/fnv1a';

/**
 * One reading of a code snapshot by the gateway's code tools (approach and
 * complexity from the learner's own AI provider key, or the platform key for
 * staff; language from a Go keyword check), shared by every surface that
 * analyzes a learner's code: the Analyze popover, the accepted-run line and the
 * submission chips. They all build the request body here, so the same snapshot
 * is the same body and the `mlApi` cache answers the second surface without a
 * request of its own.
 */

export const LANG_LABELS: Record<string, string> = {
  python: 'Python',
  java: 'Java',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  go: 'Go',
  cpp: 'C++',
  c: 'C',
  csharp: 'C#',
  rust: 'Rust',
  kotlin: 'Kotlin',
  swift: 'Swift',
  ruby: 'Ruby',
  php: 'PHP',
  sql: 'SQL',
  bash: 'Bash',
  plaintext: 'Plain text',
};

const LANG_ALIASES: Record<string, string> = {
  py: 'python',
  js: 'javascript',
  ts: 'typescript',
  golang: 'go',
  'c++': 'cpp',
  cs: 'csharp',
  'c#': 'csharp',
  kt: 'kotlin',
  rb: 'ruby',
  sh: 'bash',
  shell: 'bash',
};

const APPROACH_LABELS: Record<string, string> = {
  bfs: 'BFS',
  dfs: 'DFS',
  dynamic_programming: 'Dynamic programming',
  union_find: 'Union-Find',
};

/**
 * Below this a passive surface (the accepted-run line, a history chip) says
 * nothing: the learner did not ask, so a coin-flip guess is noise. The Analyze
 * popover still prints any answer, with its confidence beside it.
 */
export const MIN_PASSIVE_CONFIDENCE = 0.5;

export function canonicalLang(raw: string | undefined): string {
  const value = (raw ?? '').trim().toLowerCase();
  return LANG_ALIASES[value] ?? value;
}

export function approachLabel(raw: string): string {
  const known = APPROACH_LABELS[raw];
  if (known) return known;
  const words = raw.replace(/_/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : raw;
}

export interface CodeToolPayload {
  code: string;
  lang?: string;
}

/** The approach/complexity body for a snapshot; null for blank code (nothing to ask). */
export function codeInsightPayload(code: string, lang: string): CodeToolPayload | null {
  const snapshot = code.trim();
  if (!snapshot) return null;
  const editorLang = canonicalLang(lang);
  return { code: snapshot, ...(editorLang ? { lang: editorLang } : {}) };
}

/**
 * Identity of a snapshot for "once per code" bookkeeping: the language and a
 * hash of the trimmed source, so a reformat-free re-run of the same code is the
 * same key and any edit is a new one.
 */
export function codeSnapshotKey(code: string, lang: string): string {
  const snapshot = code.trim();
  return `${canonicalLang(lang)}:${snapshot.length}:${fnv1a32(snapshot).toString(36)}`;
}

/**
 * Approach, time class and detected language for one snapshot; `code: null`
 * keeps every tool idle. `language: false` skips the language tool.
 */
export function useCodeInsight(
  code: string | null,
  lang: string,
  { language = true }: { language?: boolean } = {},
) {
  const codePayload = useMemo(
    () => (code === null ? null : codeInsightPayload(code, lang)),
    [code, lang],
  );
  const langPayload = useMemo(
    () => (codePayload && language ? { code: codePayload.code } : null),
    [codePayload, language],
  );
  return {
    approach: useMlTool('approach', codePayload),
    complexity: useMlTool('complexity', codePayload),
    detected: useMlTool('codelang', langPayload),
  };
}

/** `O(n^2)` (the model's spelling) as the app prints it, `O(n²)`; unknown shapes pass through. */
export function complexityLabel(raw: string): string {
  const profile = parseGrowth(raw);
  return profile ? growthLabel(profile) : raw.trim();
}

export interface ReferenceComparison {
  verdict: 'matches' | 'slower' | 'faster';
  /** The published bound as the catalog spells it. */
  reference: string;
}

/**
 * The estimate against the problem's published bound, or null when either side
 * is a shape this cannot compare honestly (a qualified or prose bound).
 */
export function compareWithReference(
  estimate: string,
  reference: string | undefined,
): ReferenceComparison | null {
  const ours = parseGrowth(estimate);
  const theirs = parseGrowth(reference);
  if (!ours || !theirs || !reference) return null;
  const gap = growthWeight(ours) - growthWeight(theirs);
  return {
    verdict: gap > 0 ? 'slower' : gap < 0 ? 'faster' : 'matches',
    reference: reference.trim(),
  };
}

/**
 * A FIFO gate for list surfaces that analyze many rows: at most `limit`
 * requests in flight, and a queued task whose row scrolled away or unmounted
 * (its signal aborted) is dropped before it spends a request.
 */
export function createTaskLimiter(limit: number) {
  let active = 0;
  const queue: Array<{ run: () => Promise<void>; signal: AbortSignal }> = [];
  const pump = () => {
    while (active < limit && queue.length > 0) {
      const next = queue.shift();
      if (!next || next.signal.aborted) continue;
      active += 1;
      void next.run().finally(() => {
        active -= 1;
        pump();
      });
    }
  };
  return function schedule<T>(task: () => Promise<T>, signal: AbortSignal): Promise<T | null> {
    return new Promise<T | null>((resolve) => {
      if (signal.aborted) {
        resolve(null);
        return;
      }
      const onAbort = () => resolve(null);
      signal.addEventListener('abort', onAbort, { once: true });
      const settle = (value: T | null) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      };
      queue.push({
        signal,
        run: () =>
          task().then(
            (value) => settle(signal.aborted ? null : value),
            () => settle(null),
          ),
      });
      pump();
    });
  };
}
