import { CANONICAL_INTERVIEW_STUBS } from '@/store/persistence/canonicalInterviewStubs';
import { loadAllPublishedStatementMetadata } from '@/content/_generated/publicProblemStatementMetadataShards';
import type { PublishedStatementMetadata } from '@/content/publicStatementMetadataContract';

// Published statement metadata arrives through the lazy shards so the merged
// tooling module stays out of the browser graph.
const EMPTY_PUBLISHED_STATEMENTS: Readonly<Record<string, PublishedStatementMetadata>> =
  Object.freeze({});

export function preloadPublishedStatementMetadata(): Promise<
  Readonly<Record<string, PublishedStatementMetadata>>
> {
  return loadAllPublishedStatementMetadata();
}

import {
  DESIGN_CLASSES,
  PROBLEM_SIGNATURE_REGISTRY,
  type ProblemDifficulty,
  type ProblemSignatureEntry,
} from './problemSignatures';

export type { ProblemDifficulty };

interface DetectedProblemMatch {
  readonly id: string;
  readonly title: string;
  readonly difficulty: ProblemDifficulty;
  readonly pattern: string;
  readonly summary: string;
  readonly tags: readonly string[];
  readonly confidence: number; // 0 to 100
  readonly source: 'url' | 'comment' | 'method_name' | 'class_name' | 'signature' | 'fallback';
}

export interface ProblemDetectionResult {
  readonly primaryMatch: DetectedProblemMatch | null;
  readonly rankedMatches: readonly DetectedProblemMatch[];
  readonly detectedMethodName: string | null;
  readonly detectedClassName: string | null;
  readonly isDesignClass: boolean;
  readonly rawParams: readonly string[];
}

/**
 * Normalizes an identifier or slug for fuzzy comparison.
 */
function normalizeIdent(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Commas inside generics (`Map<String, Integer>`) do not split parameters. */
function splitParams(raw: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of raw) {
    if (char === '<' || char === '[' || char === '(' || char === '{') depth++;
    else if (char === '>' || char === ']' || char === ')' || char === '}')
      depth = Math.max(0, depth - 1);
    if (char === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else current += char;
  }
  parts.push(current);
  return parts;
}

/**
 * Bare parameter names from a TS/JS (`nums: number[]`) or Java/C-style
 * (`int[] nums`, `final List<Integer> xs`) parameter list.
 */
export function paramNames(raw: string): string[] {
  const names: string[] = [];
  for (const part of splitParams(raw)) {
    const head = part.split('=')[0] ?? '';
    const beforeColon = head.includes(':') ? (head.split(':')[0] ?? '') : head;
    const tokens = beforeColon
      .replace(/@\w+(\([^)]*\))?/g, ' ')
      .replace(/\.\.\./g, ' ')
      .trim()
      .split(/[\s\]>*&]+/)
      .filter(Boolean);
    const name = tokens[tokens.length - 1]?.replace(/\?$/, '');
    if (name && /^[A-Za-z_$][\w$]*$/.test(name)) names.push(name);
  }
  return names;
}

/**
 * Extracts candidate function/class names and parameter lists from code.
 */
function extractSignatures(code: string): {
  methodNames: string[];
  classNames: string[];
  params: string[];
  isDesignClass: boolean;
} {
  const methodNames: string[] = [];
  const classNames: string[] = [];
  const params: string[] = [];
  let isDesignClass = false;

  // Class detection (JS, TS, Python)
  const classRegex = /\bclass\s+([A-Za-z0-9_]+)/g;
  let classMatch: RegExpExecArray | null;
  while ((classMatch = classRegex.exec(code)) !== null) {
    const name = classMatch[1];
    if (name) {
      classNames.push(name);
      if (DESIGN_CLASSES.has(name)) {
        isDesignClass = true;
      }
    }
  }

  // Function / Method detection
  // JS/TS: function foo(a, b) / const foo = (a, b) =>
  const funcRegex =
    /(?:function\s+([A-Za-z0-9_]+)|(?:const|let|var)\s+([A-Za-z0-9_]+)\s*=\s*(?:async\s*)?(?:function\b[^(]*\(([^)]*)\)|(?:\([^)]*\)|[A-Za-z0-9_]+)\s*=>)|(?:public|private|protected|async|static)?\s*([A-Za-z0-9_]+)\s*\(([^)]*)\)\s*(?::\s*[^=;{]+)?\s*\{)/g;
  let funcMatch: RegExpExecArray | null;
  while ((funcMatch = funcRegex.exec(code)) !== null) {
    const name = funcMatch[1] || funcMatch[2] || funcMatch[4];
    if (
      name &&
      name !== 'if' &&
      name !== 'while' &&
      name !== 'for' &&
      name !== 'switch' &&
      name !== 'catch' &&
      name !== 'function' &&
      name !== 'constructor' &&
      !name.startsWith('_')
    ) {
      methodNames.push(name);
      const rawArgs = funcMatch[5] ?? funcMatch[3] ?? '';
      for (const clean of paramNames(rawArgs)) {
        if (clean !== 'this') params.push(clean);
      }
    }
  }

  // Python: def foo(self, a, b):
  const pyDefRegex = /def\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)/g;
  let pyMatch: RegExpExecArray | null;
  while ((pyMatch = pyDefRegex.exec(code)) !== null) {
    const name = pyMatch[1];
    if (name && !name.startsWith('__')) {
      methodNames.push(name);
      const rawArgs = pyMatch[2] || '';
      rawArgs.split(',').forEach((p) => {
        const clean = p.split(':')[0]?.split('=')[0]?.trim();
        if (clean && clean !== 'self' && clean !== 'cls') params.push(clean);
      });
    }
  }

  // Go: func foo(a int, b string)
  const goFuncRegex = /func\s+(?:\([^)]+\)\s*)?([A-Za-z0-9_]+)\s*\(([^)]*)\)/g;
  let goMatch: RegExpExecArray | null;
  while ((goMatch = goFuncRegex.exec(code)) !== null) {
    const name = goMatch[1];
    if (name && name !== 'main') {
      methodNames.push(name);
      const rawArgs = goMatch[2] || '';
      rawArgs.split(',').forEach((p) => {
        const clean = p.trim().split(/\s+/)[0];
        if (clean) params.push(clean);
      });
    }
  }

  return {
    methodNames: Array.from(new Set(methodNames)),
    classNames: Array.from(new Set(classNames)),
    params: Array.from(new Set(params)),
    isDesignClass,
  };
}

/**
 * Extracts URL or comment-based hints like:
 * example.com/problems/two-sum
 * // 1. Two Sum
 * # 42. Trapping Rain Water
 */
function extractExplicitHints(code: string): {
  slugs: string[];
  titles: string[];
} {
  const slugs: string[] = [];
  const titles: string[] = [];

  // Problem-page URLs on any host: <host>/problems/<slug>
  const urlRegex = /\b(?:[a-z0-9-]+\.)+[a-z]{2,}\/problems\/([a-z0-9-]+)/gi;
  let urlMatch: RegExpExecArray | null;
  while ((urlMatch = urlRegex.exec(code)) !== null) {
    if (urlMatch[1]) slugs.push(urlMatch[1].toLowerCase());
  }

  // Comment header lines: // 1. Two Sum / # 15. 3Sum / * Problem: Course Schedule
  const commentLineRegex =
    /(?:\/\/|#|\*)\s*(?:Problem:\s*|\d+[\.\)]\s+)([A-Z0-9][A-Za-z0-9\s\-\(\)\'\,\:\/]{2,40})/g;
  let commentMatch: RegExpExecArray | null;
  while ((commentMatch = commentLineRegex.exec(code)) !== null) {
    const raw = commentMatch[1]?.trim();
    if (
      raw &&
      !raw.toLowerCase().includes('time complexity') &&
      !raw.toLowerCase().includes('space complexity')
    ) {
      titles.push(raw);
    }
  }

  return { slugs, titles };
}

/**
 * Multi-signal scoring problem detector.
 * Matches code against canonical problem registry and public catalog metadata.
 */
export function detectProblem(
  code: string,
  publishedStatements: Readonly<
    Record<string, PublishedStatementMetadata>
  > = EMPTY_PUBLISHED_STATEMENTS,
): ProblemDetectionResult {
  const trimmed = code.trim();
  if (!trimmed) {
    return {
      primaryMatch: null,
      rankedMatches: [],
      detectedMethodName: null,
      detectedClassName: null,
      isDesignClass: false,
      rawParams: [],
    };
  }

  const { methodNames, classNames, params, isDesignClass } = extractSignatures(code);
  const { slugs, titles } = extractExplicitHints(code);

  const primaryClass = classNames.find((c) => c !== 'Solution') || classNames[0] || null;
  const primaryMethod = methodNames[0] || null;

  const scores: Map<
    string,
    { entry: ProblemSignatureEntry; score: number; source: DetectedProblemMatch['source'] }
  > = new Map();

  for (const entry of PROBLEM_SIGNATURE_REGISTRY) {
    let score = 0;
    let source: DetectedProblemMatch['source'] = 'fallback';

    // 1. Direct URL Slug Match (highest confidence: 99)
    for (const slug of slugs) {
      if (entry.id === slug || entry.aliases.includes(slug)) {
        if (99 > score) {
          score = 99;
          source = 'url';
        }
      }
    }

    // 2. Direct Header Comment Title Match (confidence: 95)
    for (const title of titles) {
      const normTitle = normalizeIdent(title);
      const normEntry = normalizeIdent(entry.title);
      if (
        normTitle === normEntry ||
        normTitle.includes(normEntry) ||
        normEntry.includes(normTitle)
      ) {
        if (95 > score) {
          score = 95;
          source = 'comment';
        }
      }
    }

    // 3. Design Class Name Match (confidence: 92)
    if (entry.classNames && primaryClass && entry.classNames.includes(primaryClass)) {
      if (92 > score) {
        score = 92;
        source = 'class_name';
      }
    }

    // 4. Method Name Exact Match (confidence: 85)
    for (const m of methodNames) {
      if (entry.methodNames.includes(m)) {
        if (85 > score) {
          score = 85;
          source = 'method_name';
        }
      }
    }

    // 5. Parameter keywords bonus (+5 to +10)
    if (score > 0 && entry.paramKeywords) {
      const matchParams = params.filter((p) => entry.paramKeywords?.includes(p));
      if (matchParams.length > 0) {
        score = Math.min(100, score + Math.min(10, matchParams.length * 4));
      }
    }

    if (score > 40) {
      scores.set(entry.id, { entry, score, source });
    }
  }

  // Cross-reference with CANONICAL_INTERVIEW_STUBS for missing stubs
  for (const stub of CANONICAL_INTERVIEW_STUBS) {
    if (!scores.has(stub.id)) {
      let score = 0;
      let source: DetectedProblemMatch['source'] = 'fallback';

      for (const m of methodNames) {
        const method = normalizeIdent(m);
        // A one-to-three letter helper (`f`, `dfs`, `sum`) is inside half the titles.
        if (method.length >= 4 && normalizeIdent(stub.title).includes(method)) {
          score = Math.max(score, 80);
          source = 'method_name';
        }
      }

      for (const slug of slugs) {
        if (stub.id === slug || stub.tags.includes(slug)) {
          score = Math.max(score, 96);
          source = 'url';
        }
      }

      if (score > 50) {
        scores.set(stub.id, {
          entry: {
            id: stub.id,
            title: stub.title,
            difficulty: stub.difficulty,
            pattern: stub.pattern,
            summary: stub.summary,
            tags: stub.tags,
            methodNames: [],
            aliases: [stub.id],
          },
          score,
          source,
        });
      }
    }
  }

  // Published titles and course names are safe to match; lesson bodies are not.
  for (const [itemId, metadata] of Object.entries(publishedStatements)) {
    if (!scores.has(itemId)) {
      for (const slug of slugs) {
        if (slug === itemId || slug === metadata.briefKey || itemId.endsWith(slug)) {
          scores.set(itemId, {
            entry: {
              id: itemId,
              title: metadata.title,
              difficulty:
                metadata.difficulty === 'Easy' ||
                metadata.difficulty === 'Medium' ||
                metadata.difficulty === 'Hard'
                  ? metadata.difficulty
                  : 'Medium',
              pattern: metadata.course?.title || 'Algorithms',
              summary: 'Published catalog problem',
              tags: ['catalog', itemId],
              methodNames: [],
              aliases: [itemId, metadata.briefKey],
            },
            score: 95,
            source: 'url',
          });
        }
      }
    }
  }

  // Sort ranked matches by descending score
  const ranked = Array.from(scores.values())
    .sort((a, b) => b.score - a.score)
    .map(({ entry, score, source }): DetectedProblemMatch => ({
      id: entry.id,
      title: entry.title,
      difficulty: entry.difficulty,
      pattern: entry.pattern,
      summary: entry.summary,
      tags: entry.tags,
      confidence: score,
      source,
    }));

  const primaryMatch = ranked[0] || null;

  return {
    primaryMatch,
    rankedMatches: ranked,
    detectedMethodName: primaryMethod,
    detectedClassName: primaryClass,
    isDesignClass,
    rawParams: params,
  };
}
