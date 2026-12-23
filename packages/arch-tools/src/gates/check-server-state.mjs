/**
 * Zero-dependency server-state scanner and ratchet gate.
 *
 * Counts two patterns per production `.ts`/`.tsx` file:
 * - `module-state`: a top-level `let`, an empty `new Map()`/`WeakMap()`/`Set()`,
 *   or a top-level cache-named binding initialized with an object, array, `new`,
 *   or call expression.
 * - `effect-guard`: a `useEffect`/`useLayoutEffect` callback whose body guards
 *   its own request with `new AbortController` or a `let cancelled`-style
 *   boolean flag.
 *
 * Zero external dependencies so sibling CI jobs that sparse-checkout only
 * `packages/arch-tools` (without `npm ci`) can run it directly.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

export const SERVER_STATE_KINDS = ['module-state', 'effect-guard'];

const GUARD_FLAG =
  /^(?:is)?(?:cancell?ed|active|alive|ignore|mounted|disposed|stale|live|current)$/i;
const EMPTY_COLLECTIONS = new Set(['Map', 'WeakMap', 'Set']);
const EFFECT_NAMES = new Set(['useEffect', 'useLayoutEffect']);
const PREV_FOR_REGEX = new Set([
  '(',
  '[',
  '{',
  ',',
  ';',
  ':',
  '?',
  '=',
  '==',
  '===',
  '!=',
  '!==',
  '<',
  '<=',
  '>',
  '>=',
  '+',
  '-',
  '*',
  '%',
  '&',
  '&&',
  '|',
  '||',
  '!',
  '~',
  '^',
  '??',
  '=>',
  'return',
  'throw',
  'case',
  'in',
  'of',
  'typeof',
  'void',
  'delete',
  'new',
  'yield',
  'await',
  'else',
  'do',
  'export',
  'default',
  'extends',
  'satisfies',
]);

export function isServerStateScannedFile(rel) {
  return (
    /\.(?:ts|tsx)$/.test(rel) &&
    !/\.d\.ts$/.test(rel) &&
    !/(?:^|\/)__tests__\//.test(rel) &&
    !/\.(?:test|spec|testSupport|stories)\.tsx?$/.test(rel) &&
    !/(?:^|[./_])generated(?:[./_]|$)/.test(rel) &&
    !/(?:^|\/)test-?support\//.test(rel)
  );
}

const isIdentStart = (ch) =>
  (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_' || ch === '$';
const isIdentPart = (ch) => isIdentStart(ch) || (ch >= '0' && ch <= '9');

function isWordKeywordThatTakesRegex(tok) {
  return tok && (tok.type === 'ident' || tok.type === 'punct') && PREV_FOR_REGEX.has(tok.value);
}

/**
 * Tokenizes JS/TS/TSX into a flat token array while skipping comments and
 * tracking template-literal `${...}` nesting. Designed for structural scanning
 * of variable declarations and effect callbacks; tolerates JSX text apostrophes
 * by recovering at newlines when a quoted string hits EOF/EOL unclosed.
 */
function tokenize(source, isTsx) {
  const tokens = [];
  const len = source.length;
  let i = 0;
  // Stack of brace depths for template expressions `${ ... }`.
  const templateBraceStack = [];
  let braceDepth = 0;
  // Lightweight JSX text mode for `.tsx` so apostrophes like `Don't` never eat code.
  const jsxStack = [];

  const lastTok = () => (tokens.length > 0 ? tokens[tokens.length - 1] : null);

  function readTemplateChunk() {
    while (i < len) {
      const ch = source[i];
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '`') {
        i += 1;
        return;
      }
      if (ch === '$' && source[i + 1] === '{') {
        i += 2;
        templateBraceStack.push(braceDepth);
        braceDepth += 1;
        tokens.push({ type: 'punct', value: '{', depth: braceDepth - 1, templateExpr: true });
        return;
      }
      i += 1;
    }
  }

  function skipLineComment() {
    i += 2;
    while (i < len && source[i] !== '\n') i += 1;
  }

  function skipBlockComment() {
    i += 2;
    while (i + 1 < len && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
    i += 2;
  }

  function readString(quote) {
    const start = i;
    i += 1;
    while (i < len) {
      const ch = source[i];
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) {
        i += 1;
        tokens.push({ type: 'string', value: quote, depth: braceDepth });
        return;
      }
      if (ch === '\n' || ch === '\r') {
        // Unterminated quote (typically an apostrophe in TSX text). Advance one char.
        i = start + 1;
        return;
      }
      i += 1;
    }
    i = start + 1;
  }

  function readRegex() {
    i += 1;
    let inClass = false;
    while (i < len) {
      const ch = source[i];
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '[') {
        inClass = true;
        i += 1;
        continue;
      }
      if (ch === ']') {
        inClass = false;
        i += 1;
        continue;
      }
      if (ch === '/' && !inClass) {
        i += 1;
        while (i < len && isIdentPart(source[i])) i += 1;
        tokens.push({ type: 'regex', value: '//', depth: braceDepth });
        return;
      }
      if (ch === '\n' || ch === '\r') {
        return;
      }
      i += 1;
    }
  }

  // Heuristic: does a `<` start a JSX opening/closing/fragment tag in TSX?
  function isLikelyJsxStart() {
    if (!isTsx) return false;
    if (jsxStack.length > 0 && jsxStack[jsxStack.length - 1].mode === 'children') {
      const next = source[i + 1];
      if (next === '>') return true;
      if (next === '/') {
        const after = source[i + 2];
        return after === '>' || (after && isIdentStart(after));
      }
      return Boolean(next && isIdentStart(next));
    }
    const prev = lastTok();
    const canStartJsx =
      !prev ||
      (prev.type === 'punct' &&
        (prev.value === '(' ||
          prev.value === '{' ||
          prev.value === '[' ||
          prev.value === ',' ||
          prev.value === ':' ||
          prev.value === '?' ||
          prev.value === '=' ||
          prev.value === '=>' ||
          prev.value === '&&' ||
          prev.value === '||' ||
          prev.value === '??' ||
          prev.value === ';' ||
          prev.value === '>' ||
          prev.value === '/>' ||
          prev.value === '</>' ||
          prev.value === '}')) ||
      (prev.type === 'ident' &&
        (prev.value === 'return' ||
          prev.value === 'case' ||
          prev.value === 'yield' ||
          prev.value === 'default'));
    if (!canStartJsx) return false;
    const next = source[i + 1];
    if (next === '>') return true; // <>
    if (next === '/') {
      const after = source[i + 2];
      return after === '>' || (after && isIdentStart(after));
    }
    return Boolean(next && isIdentStart(next));
  }

  function skipJsxAttributeString(quote) {
    i += 1;
    while (i < len) {
      const ch = source[i];
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) {
        i += 1;
        return;
      }
      i += 1;
    }
  }

  function maybeSkipJsxTextAfterClose() {
    if (jsxStack.length === 0 || jsxStack[jsxStack.length - 1].mode !== 'children') return false;
    // Skip raw text until `<` or `{`.
    let consumed = false;
    while (i < len && source[i] !== '<' && source[i] !== '{') {
      i += 1;
      consumed = true;
    }
    return consumed;
  }

  while (i < len) {
    if (isTsx && jsxStack.length > 0 && jsxStack[jsxStack.length - 1].mode === 'children') {
      const ch = source[i];
      if (ch !== '<' && ch !== '{') {
        maybeSkipJsxTextAfterClose();
        continue;
      }
    }

    const ch = source[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v') {
      i += 1;
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') {
      skipLineComment();
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      skipBlockComment();
      continue;
    }
    if (ch === '"' || ch === "'") {
      if (isTsx && jsxStack.length > 0 && jsxStack[jsxStack.length - 1].mode === 'tag') {
        skipJsxAttributeString(ch);
        tokens.push({ type: 'string', value: ch, depth: braceDepth });
        continue;
      }
      readString(ch);
      continue;
    }
    if (ch === '`') {
      i += 1;
      tokens.push({ type: 'template', value: '`', depth: braceDepth });
      readTemplateChunk();
      continue;
    }
    if (ch === '/') {
      if (
        isTsx &&
        jsxStack.length > 0 &&
        jsxStack[jsxStack.length - 1].mode === 'tag' &&
        source[i + 1] === '>'
      ) {
        tokens.push({ type: 'punct', value: '/>', depth: braceDepth });
        i += 2;
        jsxStack.pop();
        continue;
      }
      if (isWordKeywordThatTakesRegex(lastTok()) || lastTok() === null) {
        readRegex();
        continue;
      }
    }
    if (
      isTsx &&
      ch === '>' &&
      jsxStack.length > 0 &&
      jsxStack[jsxStack.length - 1].mode === 'tag'
    ) {
      const top = jsxStack[jsxStack.length - 1];
      if (top.braceDepth === braceDepth && top.parenDepth === 0) {
        tokens.push({ type: 'punct', value: '>', depth: braceDepth });
        i += 1;
        if (top.closing) {
          jsxStack.pop();
          if (jsxStack.length > 0 && jsxStack[jsxStack.length - 1].mode === 'children') {
            jsxStack.pop();
          }
        } else {
          top.mode = 'children';
        }
        continue;
      }
    }
    if (isTsx && ch === '<' && isLikelyJsxStart()) {
      const isClosing = source[i + 1] === '/';
      if (!isClosing) {
        // Avoid misclassifying TS generic arrow `<T>(...)` or `<Foo, Bar>` in `.tsx`.
        // In `.tsx`, `<T,>` or `<T extends ...>` is generic; `<TagName ...>` or `<>` is JSX.
        const next = source[i + 1];
        if (next === '>') {
          jsxStack.push({ mode: 'children', closing: false, braceDepth, parenDepth: 0 });
          tokens.push({ type: 'punct', value: '<>', depth: braceDepth });
          i += 2;
          continue;
        }
        // Scan ident to distinguish `<T extends` / `<T,` from JSX tags.
        let j = i + 1;
        while (j < len && isIdentPart(source[j])) j += 1;
        let k = j;
        while (k < len && (source[k] === ' ' || source[k] === '\t')) k += 1;
        const looksGeneric =
          source[k] === ',' ||
          (source.slice(k, k + 7) === 'extends' && !isIdentPart(source[k + 7] ?? ''));
        if (!looksGeneric) {
          // Only enter tag mode when preceded by unambiguous JSX position (or closing in children).
          const prev = lastTok();
          const inChildren =
            jsxStack.length > 0 && jsxStack[jsxStack.length - 1].mode === 'children';
          const afterJsxKeyword =
            prev &&
            (prev.value === 'return' ||
              prev.value === '=>' ||
              prev.value === '(' ||
              prev.value === '{' ||
              prev.value === '?' ||
              prev.value === ':' ||
              prev.value === '&&' ||
              prev.value === '||' ||
              prev.value === '??' ||
              prev.value === ',' ||
              prev.value === '=');
          if (inChildren || afterJsxKeyword) {
            jsxStack.push({ mode: 'tag', closing: false, braceDepth, parenDepth: 0 });
            tokens.push({ type: 'punct', value: '<', depth: braceDepth });
            i += 1;
            continue;
          }
        }
      } else {
        const inChildren = jsxStack.length > 0 && jsxStack[jsxStack.length - 1].mode === 'children';
        if (inChildren) {
          if (source[i + 2] === '>') {
            jsxStack.pop();
            tokens.push({ type: 'punct', value: '</>', depth: braceDepth });
            i += 3;
            continue;
          }
          jsxStack.push({ mode: 'tag', closing: true, braceDepth, parenDepth: 0 });
          tokens.push({ type: 'punct', value: '</', depth: braceDepth });
          i += 2;
          continue;
        }
      }
    }
    if (ch === '{') {
      if (isTsx && jsxStack.length > 0 && jsxStack[jsxStack.length - 1].mode === 'children') {
        jsxStack.push({ mode: 'expr', braceDepth: braceDepth + 1 });
      }
      tokens.push({ type: 'punct', value: '{', depth: braceDepth });
      braceDepth += 1;
      i += 1;
      continue;
    }
    if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      if (
        templateBraceStack.length > 0 &&
        templateBraceStack[templateBraceStack.length - 1] === braceDepth
      ) {
        templateBraceStack.pop();
        i += 1;
        tokens.push({ type: 'punct', value: '}', depth: braceDepth, templateExprEnd: true });
        readTemplateChunk();
        continue;
      }
      if (
        isTsx &&
        jsxStack.length > 0 &&
        jsxStack[jsxStack.length - 1].mode === 'expr' &&
        jsxStack[jsxStack.length - 1].braceDepth === braceDepth + 1
      ) {
        jsxStack.pop();
      }
      tokens.push({ type: 'punct', value: '}', depth: braceDepth });
      i += 1;
      continue;
    }
    if (isIdentStart(ch)) {
      const start = i;
      i += 1;
      while (i < len && isIdentPart(source[i])) i += 1;
      tokens.push({ type: 'ident', value: source.slice(start, i), depth: braceDepth });
      continue;
    }
    if (ch >= '0' && ch <= '9') {
      const start = i;
      i += 1;
      while (i < len && (isIdentPart(source[i]) || source[i] === '.')) i += 1;
      tokens.push({ type: 'number', value: source.slice(start, i), depth: braceDepth });
      continue;
    }
    const three = source.slice(i, i + 3);
    if (three === '===' || three === '!==' || three === '...') {
      tokens.push({ type: 'punct', value: three, depth: braceDepth });
      i += 3;
      continue;
    }
    const two = source.slice(i, i + 2);
    if (
      two === '=>' ||
      two === '==' ||
      two === '!=' ||
      two === '<=' ||
      two === '>=' ||
      two === '&&' ||
      two === '||' ||
      two === '??' ||
      two === '+=' ||
      two === '-=' ||
      two === '?.'
    ) {
      tokens.push({ type: 'punct', value: two, depth: braceDepth });
      i += 2;
      continue;
    }
    if (
      isTsx &&
      jsxStack.length > 0 &&
      jsxStack[jsxStack.length - 1].mode === 'tag' &&
      jsxStack[jsxStack.length - 1].braceDepth === braceDepth
    ) {
      if (ch === '(') jsxStack[jsxStack.length - 1].parenDepth += 1;
      else if (ch === ')')
        jsxStack[jsxStack.length - 1].parenDepth = Math.max(
          0,
          jsxStack[jsxStack.length - 1].parenDepth - 1,
        );
    }
    tokens.push({ type: 'punct', value: ch, depth: braceDepth });
    i += 1;
  }
  return tokens;
}

function findMatching(tokens, startIdx, openVal, closeVal) {
  let depth = 0;
  for (let i = startIdx; i < tokens.length; i += 1) {
    const v = tokens[i].value;
    if (v === openVal) depth += 1;
    else if (v === closeVal) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Skips a balanced `<...>` type-argument list starting at `startIdx`, or returns -1. */
function skipAngleBrackets(tokens, startIdx) {
  if (tokens[startIdx]?.value !== '<') return -1;
  let angle = 0;
  let brace = 0;
  let paren = 0;
  let bracket = 0;
  for (let i = startIdx; i < tokens.length; i += 1) {
    const v = tokens[i].value;
    if (v === '{') brace += 1;
    else if (v === '}') {
      if (brace === 0) return -1;
      brace -= 1;
    } else if (v === '(') paren += 1;
    else if (v === ')') {
      if (paren === 0) return -1;
      paren -= 1;
    } else if (v === '[') bracket += 1;
    else if (v === ']') {
      if (bracket === 0) return -1;
      bracket -= 1;
    } else if (v === '<') {
      angle += 1;
    } else if (v === '>') {
      angle -= 1;
      if (angle === 0 && brace === 0 && paren === 0 && bracket === 0) return i;
    } else if (v === ';' && brace === 0 && paren === 0 && bracket === 0) {
      return -1;
    }
  }
  return -1;
}

function isEmptyCollectionInit(tokens, idx) {
  if (tokens[idx]?.type !== 'ident' || tokens[idx].value !== 'new') return false;
  const ctor = tokens[idx + 1];
  if (!ctor || ctor.type !== 'ident' || !EMPTY_COLLECTIONS.has(ctor.value)) return false;
  let after = idx + 2;
  if (tokens[after]?.value === '<') {
    const closeAngle = skipAngleBrackets(tokens, after);
    if (closeAngle === -1) return false;
    after = closeAngle + 1;
  }
  if (tokens[after]?.value !== '(') return true; // `new Map` with omitted parens
  return tokens[after + 1]?.value === ')';
}

function isTopLevelExprEnd(tokens, idx) {
  const t = tokens[idx];
  if (!t) return true;
  if (t.value === ';') return true;
  return false;
}

/**
 * Checks whether an initializer starting at `initIdx` and ending before `endIdx`
 * (exclusive) matches `holdsState` from the TypeScript AST gate:
 * ObjectLiteral, ArrayLiteral, NewExpression, or CallExpression.
 */
function initHoldsState(tokens, initIdx, endIdx) {
  if (initIdx >= endIdx) return false;
  const first = tokens[initIdx];
  if (!first) return false;
  if (first.value === '{' || first.value === '[') {
    const closeVal = first.value === '{' ? '}' : ']';
    const close = findMatching(tokens, initIdx, first.value, closeVal);
    if (close === -1 || close >= endIdx) return false;
    return close + 1 === endIdx;
  }
  if (first.type === 'ident' && first.value === 'new') {
    // Reject `new Foo() as Bar` / `new Foo() satisfies Bar` since TS wraps them.
    for (let j = initIdx + 1; j < endIdx; j += 1) {
      const t = tokens[j];
      if (t.value === '(') {
        const close = findMatching(tokens, j, '(', ')');
        if (close === -1 || close >= endIdx) return true;
        j = close;
      } else if (t.value === '<') {
        const close = skipAngleBrackets(tokens, j);
        if (close === -1 || close >= endIdx) return true;
        j = close;
      } else if (t.value === 'as' || t.value === 'satisfies') {
        return false;
      }
    }
    return true;
  }

  // Check if the top-level expression ends as a call expression (possibly chained,
  // e.g. `foo().bar<T>()` or `new Set()` or `getCache()`), while rejecting
  // arrow functions `() => ...`, `function() {}`, ternaries, and binary ops.
  if (first.type === 'ident' && (first.value === 'function' || first.value === 'async')) {
    return false;
  }

  let paren = 0;
  let bracket = 0;
  let brace = 0;
  let angle = 0;
  let i = initIdx;
  let lastWasCall = false;
  let seenTopLevelOp = false;

  // Skip leading `(` if parenthesized? In TS AST, ParenthesizedExpression is NOT holdsState.
  if (first.value === '(') return false;

  while (i < endIdx) {
    const t = tokens[i];
    const v = t.value;
    if (paren === 0 && bracket === 0 && brace === 0 && angle === 0) {
      if (
        v === '=>' ||
        v === '?' ||
        v === '||' ||
        v === '&&' ||
        v === '??' ||
        v === '+' ||
        v === '-' ||
        v === '*' ||
        v === '/' ||
        v === '==' ||
        v === '===' ||
        v === '!=' ||
        v === '!==' ||
        v === 'as' ||
        v === 'satisfies'
      ) {
        seenTopLevelOp = true;
        break;
      }
      if (v === '(') {
        const close = findMatching(tokens, i, '(', ')');
        if (close === -1 || close >= endIdx) break;
        lastWasCall = true;
        i = close + 1;
        continue;
      }
      if (v === '[') {
        const close = findMatching(tokens, i, '[', ']');
        if (close === -1 || close >= endIdx) break;
        lastWasCall = false;
        i = close + 1;
        continue;
      }
      if (v === '<') {
        const close = skipAngleBrackets(tokens, i);
        if (close !== -1 && close < endIdx && tokens[close + 1]?.value === '(') {
          i = close + 1;
          continue;
        }
        seenTopLevelOp = true;
        break;
      }
      if (v === '.' || v === '?.') {
        lastWasCall = false;
        i += 1;
        continue;
      }
      if (t.type === 'ident') {
        lastWasCall = false;
        i += 1;
        continue;
      }
      break;
    }
    if (v === '(') paren += 1;
    else if (v === ')') paren -= 1;
    else if (v === '[') bracket += 1;
    else if (v === ']') bracket -= 1;
    else if (v === '{') brace += 1;
    else if (v === '}') brace -= 1;
    i += 1;
  }

  return !seenTopLevelOp && lastWasCall;
}

/** Advances past a variable name (identifier or destructuring) and optional `: Type`. */
function scanDeclarationNameAndInit(tokens, startIdx) {
  let i = startIdx;
  let name = '';
  const tok = tokens[i];
  if (!tok) return null;
  if (tok.type === 'ident') {
    name = tok.value;
    i += 1;
  } else if (tok.value === '{') {
    const close = findMatching(tokens, i, '{', '}');
    if (close === -1) return null;
    i = close + 1;
  } else if (tok.value === '[') {
    const close = findMatching(tokens, i, '[', ']');
    if (close === -1) return null;
    i = close + 1;
  } else {
    return null;
  }

  if (tokens[i]?.value === '!') i += 1;

  // Skip optional TypeScript type annotation `: ...` up to `=`, `,`, or `;` at depth 0.
  if (tokens[i]?.value === ':') {
    i += 1;
    let p = 0;
    let b = 0;
    let c = 0;
    let a = 0;
    while (i < tokens.length) {
      const v = tokens[i].value;
      if (p === 0 && b === 0 && c === 0 && a === 0) {
        if (v === '=' || v === ',' || v === ';') break;
      }
      if (v === '(') p += 1;
      else if (v === ')') p = Math.max(0, p - 1);
      else if (v === '[') b += 1;
      else if (v === ']') b = Math.max(0, b - 1);
      else if (v === '{') c += 1;
      else if (v === '}') {
        if (c === 0) break;
        c -= 1;
      } else if (v === '<') a += 1;
      else if (v === '>') {
        // Ignore `=>` arrow inside type annotation.
        if (a > 0) a -= 1;
      } else if (v === '=>') {
        i += 1;
        continue;
      }
      i += 1;
    }
  }

  let initIdx = -1;
  if (tokens[i]?.value === '=') {
    initIdx = i + 1;
    i += 1;
  }

  // Scan to end of this declarator (`,` or `;` at nesting depth 0).
  const startDepth = tok.depth;
  let p = 0;
  let b = 0;
  let c = 0;
  let prev = null;
  while (i < tokens.length) {
    const t = tokens[i];
    const v = t.value;
    if (p === 0 && b === 0 && c === 0) {
      if (v === ',' || v === ';') break;
      if (v === '}' && t.depth < startDepth) break;
      // ASI heuristic: next line top-level statement keyword if no operator pending.
      if (
        initIdx !== -1 &&
        i > initIdx &&
        t.depth === startDepth &&
        t.type === 'ident' &&
        (v === 'const' ||
          v === 'let' ||
          v === 'var' ||
          v === 'export' ||
          v === 'import' ||
          v === 'function' ||
          v === 'class' ||
          v === 'interface' ||
          v === 'type' ||
          v === 'enum' ||
          v === 'if' ||
          v === 'for' ||
          v === 'while' ||
          v === 'return' ||
          v === 'declare') &&
        prev &&
        prev.value !== '=' &&
        prev.value !== ':' &&
        prev.value !== '?' &&
        prev.value !== ',' &&
        prev.value !== '.' &&
        prev.value !== '?.' &&
        prev.value !== '=>' &&
        prev.value !== '&&' &&
        prev.value !== '||' &&
        prev.value !== '??' &&
        prev.value !== 'return' &&
        prev.value !== 'new' &&
        prev.value !== 'typeof' &&
        prev.value !== 'as' &&
        prev.value !== 'satisfies' &&
        prev.value !== 'export' &&
        prev.value !== 'async' &&
        prev.value !== 'default'
      ) {
        break;
      }
    }
    if (v === '(') p += 1;
    else if (v === ')') p = Math.max(0, p - 1);
    else if (v === '[') b += 1;
    else if (v === ']') b = Math.max(0, b - 1);
    else if (v === '{') c += 1;
    else if (v === '}') c = Math.max(0, c - 1);
    else if (p === 0 && b === 0 && c === 0 && v === '<') {
      const closeAngle = skipAngleBrackets(tokens, i);
      if (
        closeAngle !== -1 &&
        (tokens[closeAngle + 1]?.value === '(' || tokens[closeAngle + 1]?.value === '{')
      ) {
        prev = tokens[closeAngle];
        i = closeAngle + 1;
        continue;
      }
    }
    prev = t;
    i += 1;
  }

  return { name, initIdx, endIdx: i };
}

function countTopLevelModuleState(tokens) {
  let count = 0;
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i];
    if (t.depth !== 0) {
      i += 1;
      continue;
    }
    const prev = i > 0 ? tokens[i - 1] : null;
    const isStatementStart =
      !prev ||
      prev.value === ';' ||
      prev.value === '}' ||
      (prev.type === 'ident' && (prev.value === 'export' || prev.value === 'declare'));
    if (
      isStatementStart &&
      t.type === 'ident' &&
      (t.value === 'let' || t.value === 'const') &&
      // Ignore `export { ... }` or property access `.let`
      (!prev || (prev.value !== '.' && prev.value !== '?.'))
    ) {
      const isLet = t.value === 'let';
      i += 1;
      while (i < tokens.length) {
        const decl = scanDeclarationNameAndInit(tokens, i);
        if (!decl) break;
        if (
          isLet ||
          (decl.initIdx !== -1 && isEmptyCollectionInit(tokens, decl.initIdx)) ||
          (decl.initIdx !== -1 &&
            /cache/i.test(decl.name) &&
            initHoldsState(tokens, decl.initIdx, decl.endIdx))
        ) {
          count += 1;
        }
        i = decl.endIdx;
        if (tokens[i]?.value === ',') {
          i += 1;
          continue;
        }
        if (tokens[i]?.value === ';') i += 1;
        break;
      }
      continue;
    }
    i += 1;
  }
  return count;
}

function bodyGuardsItself(tokens, startIdx, endIdx) {
  for (let i = startIdx; i < endIdx; i += 1) {
    const t = tokens[i];
    if (
      t.type === 'ident' &&
      t.value === 'new' &&
      tokens[i + 1]?.type === 'ident' &&
      tokens[i + 1].value === 'AbortController'
    ) {
      return true;
    }
    if (t.type === 'ident' && t.value === 'let') {
      const prev = i > startIdx ? tokens[i - 1] : null;
      if (prev && (prev.value === '.' || prev.value === '?.')) continue;
      let j = i + 1;
      while (j < endIdx) {
        const decl = scanDeclarationNameAndInit(tokens, j);
        if (!decl) break;
        if (
          decl.initIdx !== -1 &&
          GUARD_FLAG.test(decl.name) &&
          tokens[decl.initIdx]?.type === 'ident' &&
          (tokens[decl.initIdx].value === 'true' || tokens[decl.initIdx].value === 'false')
        ) {
          return true;
        }
        j = Math.min(endIdx, decl.endIdx);
        if (tokens[j]?.value === ',') {
          j += 1;
          continue;
        }
        break;
      }
    }
  }
  return false;
}

function findEffectCallbackRange(tokens, openParenIdx, closeParenIdx) {
  let i = openParenIdx + 1;
  if (i >= closeParenIdx) return null;
  if (tokens[i]?.type === 'ident' && tokens[i].value === 'async') i += 1;

  // `function name?(...) { ... }`
  if (tokens[i]?.type === 'ident' && tokens[i].value === 'function') {
    i += 1;
    if (tokens[i]?.value === '*') i += 1;
    if (tokens[i]?.type === 'ident') i += 1;
    if (tokens[i]?.value === '<') {
      const closeAngle = skipAngleBrackets(tokens, i);
      if (closeAngle !== -1) i = closeAngle + 1;
    }
    if (tokens[i]?.value !== '(') return null;
    const paramsClose = findMatching(tokens, i, '(', ')');
    if (paramsClose === -1 || paramsClose >= closeParenIdx) return null;
    i = paramsClose + 1;
    // Skip return type annotation if present
    while (i < closeParenIdx && tokens[i].value !== '{') i += 1;
    if (tokens[i]?.value !== '{') return null;
    const bodyClose = findMatching(tokens, i, '{', '}');
    if (bodyClose === -1 || bodyClose > closeParenIdx) return null;
    return [i + 1, bodyClose];
  }

  // Arrow function: `(...) => ...` or `x => ...`
  let afterParams = -1;
  if (tokens[i]?.value === '<') {
    const closeAngle = skipAngleBrackets(tokens, i);
    if (closeAngle !== -1) i = closeAngle + 1;
  }
  if (tokens[i]?.value === '(') {
    const paramsClose = findMatching(tokens, i, '(', ')');
    if (paramsClose === -1 || paramsClose >= closeParenIdx) return null;
    afterParams = paramsClose + 1;
  } else if (tokens[i]?.type === 'ident') {
    afterParams = i + 1;
  } else {
    return null;
  }

  // Skip optional return type annotation up to `=>`
  let p = 0;
  let b = 0;
  let c = 0;
  while (afterParams < closeParenIdx) {
    const v = tokens[afterParams].value;
    if (p === 0 && b === 0 && c === 0) {
      if (v === '=>') break;
      if (v === ',') return null;
    }
    if (v === '(') p += 1;
    else if (v === ')') p = Math.max(0, p - 1);
    else if (v === '[') b += 1;
    else if (v === ']') b = Math.max(0, b - 1);
    else if (v === '{') c += 1;
    else if (v === '}') c = Math.max(0, c - 1);
    afterParams += 1;
  }
  if (tokens[afterParams]?.value !== '=>') return null;
  const bodyStart = afterParams + 1;
  if (tokens[bodyStart]?.value === '{') {
    const bodyClose = findMatching(tokens, bodyStart, '{', '}');
    if (bodyClose === -1 || bodyClose > closeParenIdx) return null;
    return [bodyStart + 1, bodyClose];
  }
  // Concise arrow body up to first top-level comma or close paren.
  let end = bodyStart;
  let ep = 0;
  let eb = 0;
  let ec = 0;
  while (end < closeParenIdx) {
    const v = tokens[end].value;
    if (ep === 0 && eb === 0 && ec === 0 && v === ',') break;
    if (v === '(') ep += 1;
    else if (v === ')') ep = Math.max(0, ep - 1);
    else if (v === '[') eb += 1;
    else if (v === ']') eb = Math.max(0, eb - 1);
    else if (v === '{') ec += 1;
    else if (v === '}') ec = Math.max(0, ec - 1);
    end += 1;
  }
  return [bodyStart, end];
}

function countEffectGuards(tokens) {
  let count = 0;
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t.type !== 'ident' || !EFFECT_NAMES.has(t.value)) continue;
    if (tokens[i + 1]?.value !== '(') continue;
    const prev = i > 0 ? tokens[i - 1] : null;
    if (prev?.type === 'ident' && prev.value === 'function') continue;
    const closeParen = findMatching(tokens, i + 1, '(', ')');
    if (closeParen === -1) continue;
    const range = findEffectCallbackRange(tokens, i + 1, closeParen);
    if (!range) continue;
    if (bodyGuardsItself(tokens, range[0], range[1])) count += 1;
  }
  return count;
}

export function countServerState(source, fileName = 'file.tsx') {
  const isTsx = /\.tsx$/i.test(fileName);
  const tokens = tokenize(source, isTsx);
  return {
    'module-state': countTopLevelModuleState(tokens),
    'effect-guard': countEffectGuards(tokens),
  };
}

function walk(dir, skipDirs, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (!skipDirs.has(name)) walk(full, skipDirs, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

export function scanServerState(
  rootDir,
  { skipDirs = ['node_modules', 'dist', '.git'], isScannedFile = isServerStateScannedFile } = {},
) {
  const skip = skipDirs instanceof Set ? skipDirs : new Set(skipDirs);
  const found = {};
  for (const kind of SERVER_STATE_KINDS) found[kind] = {};
  for (const absPath of walk(rootDir, skip)) {
    const rel = relative(rootDir, absPath).split('\\').join('/');
    if (!isScannedFile(rel)) continue;
    const counts = countServerState(readFileSync(absPath, 'utf8'), rel);
    for (const kind of SERVER_STATE_KINDS) {
      if (counts[kind] > 0) found[kind][rel] = counts[kind];
    }
  }
  return found;
}

export function readServerStateBaseline(baselineFile) {
  if (!baselineFile || !existsSync(baselineFile)) {
    return { 'module-state': {}, 'effect-guard': {} };
  }
  return JSON.parse(readFileSync(baselineFile, 'utf8'));
}

export function compareServerState(found, baseline) {
  const problems = [];
  for (const kind of SERVER_STATE_KINDS) {
    const allowed = baseline[kind] ?? {};
    for (const [file, count] of Object.entries(found[kind] ?? {})) {
      if (!(file in allowed)) {
        problems.push(`${kind} ${file}: ${count} new; use the query layer or AppRuntime`);
      } else if (count > allowed[file]) {
        problems.push(`${kind} ${file}: ${count}, baseline ${allowed[file]}; counts may only fall`);
      }
    }
    for (const [file, count] of Object.entries(allowed)) {
      const got = found[kind]?.[file] ?? 0;
      if (got < count) {
        problems.push(`${kind} ${file}: ${got}, baseline ${count}; record the drop with --update`);
      }
    }
  }
  return problems.sort();
}

export function lowerServerStateBaseline(found, baseline) {
  const next = {};
  for (const kind of SERVER_STATE_KINDS) {
    next[kind] = {};
    for (const [file, allowed] of Object.entries(baseline[kind] ?? {})) {
      const got = found[kind]?.[file] ?? 0;
      if (got > 0) next[kind][file] = Math.min(got, allowed);
    }
  }
  return next;
}

export function writeServerStateBaseline(baselineFile, baseline) {
  const sorted = {};
  for (const kind of SERVER_STATE_KINDS) {
    sorted[kind] = Object.fromEntries(
      Object.entries(baseline[kind] ?? {}).sort(([a], [b]) => a.localeCompare(b)),
    );
  }
  writeFileSync(baselineFile, `${JSON.stringify(sorted, null, 2)}\n`);
}

export function totalServerState(baseline) {
  const sum = (kind) => Object.values(baseline[kind] ?? {}).reduce((total, n) => total + n, 0);
  return { 'module-state': sum('module-state'), 'effect-guard': sum('effect-guard') };
}
