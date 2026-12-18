import type { ReactNode } from 'react';
import type { BundledLanguage } from 'shiki';
import { ENTRY_SIG, funcLineTone, type FuncLineTone } from './snippetMeta';
import { normalizeEditorLanguage } from './languageAliases';

type ShikiToken = {
  content: string;
  color?: string;
  fontStyle?: number;
  offset: number;
  type?: number;
  explanation?: Array<{ scopes: Array<{ scopeName: string }> }>;
};

const LANG_IMPORTS: Partial<Record<BundledLanguage, () => Promise<{ default: unknown }>>> = {
  go: () => import('@shikijs/langs/go'),
  javascript: () => import('@shikijs/langs/javascript'),
  typescript: () => import('@shikijs/langs/typescript'),
  python: () => import('@shikijs/langs/python'),
  sql: () => import('@shikijs/langs/sql'),
  java: () => import('@shikijs/langs/java'),
  rust: () => import('@shikijs/langs/rust'),
};

const LANG_MAP: Record<string, BundledLanguage> = {
  go: 'go',
  js: 'javascript',
  javascript: 'javascript',
  ts: 'typescript',
  typescript: 'typescript',
  py: 'python',
  python: 'python',
  sql: 'sql',
  java: 'java',
  rust: 'rust',
};

/** Map TextMate scopes to existing puzzle-tray CSS classes. */
function scopeToClass(scope: string): string | undefined {
  if (scope.includes('comment')) return 'hl-comment';
  if (scope.includes('string')) return 'hl-string';
  if (
    scope.includes('keyword') ||
    scope.includes('storage.type') ||
    scope.includes('storage.modifier')
  ) {
    return 'hl-keyword';
  }
  if (scope.includes('constant.language') || scope.includes('constant.numeric')) return 'hl-number';
  if (scope.includes('entity.name.function')) return 'hl-name';
  if (
    scope.includes('entity.name.type') ||
    scope.includes('support.type') ||
    scope.includes('entity.name.struct')
  ) {
    return 'hl-type';
  }
  if (scope.includes('punctuation') || scope.includes('meta.brace')) return 'hl-punct';
  return undefined;
}

function tokenToClass(token: ShikiToken): string | undefined {
  if (token.type === 1 || token.content.trimStart().startsWith('//')) return 'hl-comment';
  if (token.type === 2) return 'hl-string';
  const explanations = token.explanation;
  if (explanations) {
    for (let i = 0; i < explanations.length; i++) {
      const exp = explanations[i];
      if (!exp) continue;
      const scopes = exp.scopes;
      for (let j = 0; j < scopes.length; j++) {
        const scope = scopes[j];
        if (!scope) continue;
        const cls = scopeToClass(scope.scopeName);
        if (cls) return cls;
      }
    }
  }
  return undefined;
}

function tokensToSpans(tokens: ShikiToken[]): ReactNode {
  return tokens.map((token, i) => {
    const cls = tokenToClass(token);
    return (
      <span key={i} className={cls}>
        {token.content}
      </span>
    );
  });
}

let highlighterPromise: ReturnType<typeof createHighlighterLazy> | null = null;
const loadedLangs = new Set<BundledLanguage>();
const languageLoadPromises = new Map<BundledLanguage, Promise<void>>();
let languageLoadQueue: Promise<void> = Promise.resolve();

/**
 * The bundled `shiki/bundle/web` highlighter statically pulls in the ~225 KiB
 * oniguruma WASM engine even though this file only loads it lazily. Building the
 * highlighter through the fine-grained core API instead lets us swap in the pure-JS
 * regex engine (oniguruma-to-es, compiled to native RegExp) — no WASM fetch/instantiate.
 */
async function createHighlighterLazy() {
  const [{ createHighlighterCore }, { createJavaScriptRegexEngine }, theme] = await Promise.all([
    import('shiki/core'),
    import('shiki/engine/javascript'),
    import('@shikijs/themes/github-dark'),
  ]);
  return createHighlighterCore({
    themes: [theme.default],
    langs: [],
    engine: createJavaScriptRegexEngine(),
  });
}

async function getHighlighter() {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighterLazy().catch((error: unknown) => {
      highlighterPromise = null;
      throw error;
    });
  }
  return highlighterPromise;
}

async function ensureLang(lang: BundledLanguage) {
  const highlighter = await getHighlighter();
  if (!loadedLangs.has(lang)) {
    let pending = languageLoadPromises.get(lang);
    if (!pending) {
      pending = languageLoadQueue.then(async () => {
        if (loadedLangs.has(lang)) return;
        const loader = LANG_IMPORTS[lang];
        if (!loader) throw new Error(`Unsupported Shiki language: ${lang}`);
        const mod = await loader();
        await highlighter.loadLanguage(mod.default as never);
        loadedLangs.add(lang);
      });
      languageLoadPromises.set(lang, pending);
      languageLoadQueue = pending.catch(() => {});
    }
    try {
      await pending;
    } finally {
      if (languageLoadPromises.get(lang) === pending) languageLoadPromises.delete(lang);
    }
  }
  return highlighter;
}

function normalizeLang(lang: string): BundledLanguage | null {
  // Resolve aliases first. A raw lookup missed `golang`/`python3` and fell through to
  // plain text, so DB content using those ids rendered with no highlighting at all.
  const raw = lang.trim().toLowerCase();
  const key = Object.hasOwn(LANG_MAP, raw) ? raw : normalizeEditorLanguage(raw);
  return Object.hasOwn(LANG_MAP, key) ? (LANG_MAP[key] ?? null) : null;
}

function plainLine(line: string): ReactNode {
  return <span>{line}</span>;
}

const ENTRY_KEYWORD_RE = {
  func: /\bfunc\b/,
  function: /\bfunction\b/,
  def: /\bdef\b/,
  fn: /\bfn\b/,
} as const;

/** Domain-specific signature styling layered on top of Shiki token spans. */
function renderSignatureLine(line: string, tone: FuncLineTone, bodySpans: ReactNode): ReactNode {
  const trimmed = line.trimStart();
  const lead = line.slice(0, line.length - trimmed.length);
  const nameClass = tone === 'hl-line-entry' ? 'hl-sig-name' : 'hl-sig-name-func';

  if (tone === 'hl-line-entry') {
    const m = trimmed.match(ENTRY_SIG);
    if (m) {
      const funcName = m[1] ?? m[2] ?? m[3] ?? m[4] ?? '';
      const kw = m[1] ? 'func' : m[2] ? 'function' : m[3] ? 'def' : 'fn';
      const rest = m[5] ?? '';
      // Everything before the name stays as written: a Go method receiver
      // `(this *LRUCache)` or Rust `pub` sits around the keyword.
      const head = trimmed.slice(0, trimmed.length - rest.length - funcName.length);
      const kwAt = Math.max(0, head.search(ENTRY_KEYWORD_RE[kw]));
      return (
        <>
          {lead}
          {head.slice(0, kwAt)}
          <span className="hl-sig-kw">{kw}</span>
          {head.slice(kwAt + kw.length)}
          <span className={nameClass}>{funcName}</span>
          {rest ? <span>{rest}</span> : null}
        </>
      );
    }
  }

  return bodySpans;
}

/**
 * Rendered Shiki output per (lang, gutter, code). Puzzle pieces remount on every
 * tray/placed move, and each mount re-tokenized every line on Shiki's slow
 * includeExplanation path. Map insertion order is the LRU order.
 */
const SNIPPET_CACHE_MAX = 200;
const snippetCache = new Map<string, ReactNode>();

function fnv1a(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function snippetCacheKey(code: string, lang: string, gutter: boolean | undefined): string {
  const g = gutter ? 1 : 0;
  if (code.length <= 128) {
    return `${lang}\0${g}\0${code}`;
  }
  return `${lang}\0${g}\0${code.length}\0${fnv1a(code)}\0${code.slice(0, 32)}`;
}

/** Synchronous read of an already-highlighted snippet, or undefined. */
export function peekSnippetShiki(
  code: string,
  lang = 'go',
  opts?: { gutter?: boolean },
): ReactNode | undefined {
  const key = snippetCacheKey(code, lang, opts?.gutter);
  const hit = snippetCache.get(key);
  if (hit === undefined) return undefined;
  snippetCache.delete(key);
  snippetCache.set(key, hit);
  return hit;
}

function rememberSnippet(key: string, node: ReactNode): ReactNode {
  snippetCache.delete(key);
  snippetCache.set(key, node);
  while (snippetCache.size > SNIPPET_CACHE_MAX) {
    snippetCache.delete(snippetCache.keys().next().value as string);
  }
  return node;
}

/** Lazy-loaded Shiki syntax coloring for reassemble puzzle snippets. */
export async function highlightSnippetShiki(
  code: string,
  lang = 'go',
  opts?: { gutter?: boolean },
): Promise<ReactNode> {
  const cached = peekSnippetShiki(code, lang, opts);
  if (cached !== undefined) return cached;
  const cacheKey = snippetCacheKey(code, lang, opts?.gutter);
  const shikiLang = normalizeLang(lang);
  const safeLang = lang.trim() || 'go';
  const lines = code.split('\n');

  if (!shikiLang) {
    return lines.map((line, li) => (
      <div key={li} className="piece-code-line">
        {opts?.gutter && (
          <span className="piece-code-gutter" aria-hidden>
            {li + 1}
          </span>
        )}
        <span className="piece-code-text">{plainLine(line)}</span>
      </div>
    ));
  }

  let highlighter: Awaited<ReturnType<typeof ensureLang>>;
  try {
    highlighter = await ensureLang(shikiLang);
  } catch {
    return highlightSnippetPlain(code, safeLang, opts);
  }
  const theme = 'github-dark';

  const renderLines = (activeHighlighter: typeof highlighter) => {
    const tokenized =
      code.length > 0
        ? activeHighlighter.codeToTokens(code, {
            lang: shikiLang as never,
            theme,
            includeExplanation: 'scopeName',
          })
        : null;
    return lines.map((line, li) => {
      const tone = funcLineTone(line.trim(), safeLang);
      const lineClass = `piece-code-line${tone ? ` ${tone}` : ''}`;

      let body: ReactNode;
      if (line.length === 0) {
        body = plainLine('');
      } else {
        const spans = tokensToSpans((tokenized?.tokens[li] ?? []) as ShikiToken[]);
        body = tone ? renderSignatureLine(line, tone, spans) : spans;
      }

      return (
        <div key={li} className={lineClass}>
          {opts?.gutter && (
            <span className="piece-code-gutter" aria-hidden>
              {li + 1}
            </span>
          )}
          <span className="piece-code-text">{body}</span>
        </div>
      );
    });
  };

  try {
    return rememberSnippet(cacheKey, renderLines(highlighter));
  } catch {
    highlighterPromise = null;
    loadedLangs.clear();
    languageLoadPromises.clear();
    languageLoadQueue = Promise.resolve();
    try {
      return rememberSnippet(cacheKey, renderLines(await ensureLang(shikiLang)));
    } catch {
      return highlightSnippetPlain(code, safeLang, opts);
    }
  }
}

/** Synchronous fallback while Shiki chunk loads (plain text, preserves layout). */
export function highlightSnippetPlain(
  code: string,
  lang = 'go',
  opts?: { gutter?: boolean },
): ReactNode {
  const safeLang = lang.trim() || 'go';
  const lines = code.split('\n');
  return lines.map((line, li) => {
    const tone = funcLineTone(line.trim(), safeLang);
    const body = tone ? renderSignatureLine(line, tone, plainLine(line)) : plainLine(line);
    return (
      <div key={li} className={`piece-code-line${tone ? ` ${tone}` : ''}`}>
        {opts?.gutter && (
          <span className="piece-code-gutter" aria-hidden>
            {li + 1}
          </span>
        )}
        <span className="piece-code-text">{body}</span>
      </div>
    );
  });
}
