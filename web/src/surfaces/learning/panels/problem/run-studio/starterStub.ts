import { normalizeRunLang } from '@/lib/run/runnerTypes';
import { escapeRegExp } from '@linearbits/shared/escapeRegExp';
import { memoizeByObject } from '@/lib/utils/pureMemo';

function maskCommentsAndStrings(source: string): string {
  let state: 'code' | 'line-comment' | 'block-comment' | 'string' = 'code';
  let quote = '';
  let escaped = false;
  let masked = '';
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]!;
    const next = source[index + 1] ?? '';
    if (state === 'line-comment') {
      if (char === '\n') {
        state = 'code';
        masked += '\n';
      } else masked += ' ';
      continue;
    }
    if (state === 'block-comment') {
      if (char === '*' && next === '/') {
        masked += '  ';
        index += 1;
        state = 'code';
      } else masked += char === '\n' ? '\n' : ' ';
      continue;
    }
    if (state === 'string') {
      if (char === '\n' && quote !== '`') {
        masked += '\n';
        state = 'code';
        escaped = false;
      } else if (escaped) {
        masked += ' ';
        escaped = false;
      } else if (char === '\\') {
        masked += ' ';
        escaped = true;
      } else if (char === quote) {
        masked += char;
        state = 'code';
      } else masked += char === '\n' ? '\n' : ' ';
      continue;
    }
    if (char === '/' && next === '/') {
      masked += '  ';
      index += 1;
      state = 'line-comment';
    } else if (char === '/' && next === '*') {
      masked += '  ';
      index += 1;
      state = 'block-comment';
    } else if (char === '#') {
      masked += ' ';
      state = 'line-comment';
    } else if (char === '"' || char === "'" || char === '`') {
      masked += char;
      quote = char;
      state = 'string';
    } else masked += char;
  }
  return masked;
}

function blockEnd(source: string, open: number): number {
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;
  for (let index = open; index < source.length; index += 1) {
    const char = source[index]!;
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      continue;
    }
    if (char === '{') depth += 1;
    if (char !== '}') continue;
    depth -= 1;
    if (depth === 0) return index;
  }
  return -1;
}

const globalSignature = memoizeByObject(
  (signature: RegExp) =>
    new RegExp(
      signature.source,
      signature.flags.includes('g') ? signature.flags : `${signature.flags}g`,
    ),
);

function globalSignatureMatcher(signature: RegExp): RegExp {
  const matcher = globalSignature(signature);
  matcher.lastIndex = 0;
  return matcher;
}

function signatureRanges(
  source: string,
  signatures: RegExp[],
): Array<{ start: number; open: number; end: number }> {
  const safeSource = maskCommentsAndStrings(source);
  const ranges: Array<{ start: number; open: number; end: number }> = [];
  for (const signature of signatures) {
    const matcher = globalSignatureMatcher(signature);
    for (const match of safeSource.matchAll(matcher)) {
      const open = safeSource.indexOf('{', match.index);
      if (open < 0) continue;
      const end = blockEnd(safeSource, open);
      if (end > open && match.index != null) ranges.push({ start: match.index, open, end });
    }
  }
  const outermost = ranges.filter(
    (candidate) =>
      !ranges.some(
        (other) => other !== candidate && other.open < candidate.open && other.end > candidate.end,
      ),
  );
  return outermost.sort((a, b) => a.start - b.start);
}

function findMatchingParen(text: string, openIndex: number): number {
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;
  for (let i = openIndex; i < text.length; i += 1) {
    const ch = text[i]!;
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function parseGoHeader(header: string): { name: string; returnType: string } {
  const withoutFunc = header.replace(/^func\s+/, '').trim();
  let rest = withoutFunc;
  if (rest.startsWith('(')) {
    const closeRecv = findMatchingParen(rest, 0);
    if (closeRecv >= 0) rest = rest.slice(closeRecv + 1).trim();
  }
  const nameMatch = rest.match(/^([A-Za-z_]\w*)/);
  const name = nameMatch?.[1] ?? 'solution';
  const paramOpen = rest.indexOf('(', name.length);
  if (paramOpen < 0) return { name, returnType: '' };
  const paramClose = findMatchingParen(rest, paramOpen);
  if (paramClose < 0) return { name, returnType: '' };
  const returnType = rest.slice(paramClose + 1).trim();
  return { name, returnType };
}

function goBodyForHeader(header: string): string {
  const { name, returnType } = parseGoHeader(header);
  if (!returnType) {
    return `\n\t// TODO: implement ${name}\n`;
  }
  if (returnType.startsWith('(')) {
    return `\n\t// TODO: implement ${name}\n\tpanic("TODO: implement")\n`;
  }
  return `\n\t// TODO: implement ${name}\n\tvar result ${returnType}\n\treturn result\n`;
}

function pythonStarter(reference: string): string {
  const lines = maskCommentsAndStrings(reference).split('\n');
  const originals = reference.split('\n');
  // The masked line decides what matches; the original supplies the text, cut
  // where the masked code ends so a trailing `# comment` stays out of the stub.
  const signatureAt = (index: number): string =>
    (originals[index] ?? '').slice(0, (lines[index] ?? '').trimEnd().length).trim();
  const fnNameFromSig = (sig: string): string =>
    sig.match(/^(?:async\s+)?def\s+([A-Za-z_]\w*)/)?.[1] ?? 'solution';
  const output: string[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if (/^(?:async\s+)?def\s+[A-Za-z_]\w*\s*\(.*\)\s*(?:->\s*[^:]+)?\s*:\s*$/.test(line)) {
      const sig = signatureAt(index);
      const fnName = fnNameFromSig(sig);
      output.push(
        sig,
        `    # TODO: implement ${fnName}`,
        '    result = None',
        '    return result',
        '',
      );
      continue;
    }
    const classMatch = line.match(/^class\s+([A-Za-z_]\w*)[^:]*:\s*$/);
    if (!classMatch) continue;
    const methods: string[] = [];
    // Members sit at the class body's own indent; a deeper `def` is a helper
    // nested in a method and must not surface as a method of its own.
    let memberIndent: number | null = null;
    for (let member = index + 1; member < lines.length; member += 1) {
      const candidate = lines[member]!;
      if (candidate.trim() && !/^\s/.test(candidate)) break;
      if (!candidate.trim()) continue;
      const indent = candidate.length - candidate.trimStart().length;
      memberIndent ??= indent;
      if (indent !== memberIndent) continue;
      if (
        /^\s+(?:async\s+)?def\s+[A-Za-z_]\w*\s*\(.*\)\s*(?:->\s*[^:]+)?\s*:\s*$/.test(candidate)
      ) {
        const sig = signatureAt(member);
        const fnName = fnNameFromSig(sig);
        if (fnName === '__init__') {
          methods.push(`    ${sig}`, `        # TODO: implement ${fnName}`, '        pass');
        } else {
          methods.push(
            `    ${sig}`,
            `        # TODO: implement ${fnName}`,
            '        result = None',
            '        return result',
          );
        }
      }
    }
    if (methods.length) output.push(`class ${classMatch[1]}:`, ...methods, '');
  }
  if (!output.length) return '';
  return `from typing import Any, Dict, List, Optional, Set, Tuple\n\n${output.join('\n').trim()}\n`;
}

function javascriptStarter(reference: string, isTypeScript = false): string {
  const declaration =
    /(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+[A-Za-z_$][\w$]*\s*(?:<[^>{}]*>)?\s*\([^)]*\)\s*(?::\s*[^={]+)?\s*\{/m;
  const assigned =
    /(?:export\s+)?(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*(?::\s*[^=]+)?=>\s*\{/m;
  const ranges = signatureRanges(reference, [declaration, assigned]);
  const stubs = ranges.map((range) => {
    const headerWithBrace = reference.slice(range.start, range.open + 1).trim();
    const fnName =
      headerWithBrace.match(/function\s+([A-Za-z_$][\w$]*)/)?.[1] ??
      headerWithBrace.match(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)/)?.[1] ??
      'solution';
    const declLine = isTypeScript ? 'let result: any;' : 'let result;';
    return `${headerWithBrace}\n  // TODO: implement ${fnName}\n  ${declLine}\n  return result;\n}`;
  });
  return stubs.length ? `${stubs.join('\n\n')}\n` : '';
}

function javaDefaultLiteral(returnType: string): string {
  const clean = returnType.trim();
  if (clean === 'boolean') return 'false';
  if (clean === 'byte' || clean === 'short' || clean === 'int' || clean === 'long') return '0';
  if (clean === 'float') return '0.0f';
  if (clean === 'double') return '0.0';
  if (clean === 'char') return "'\\0'";
  return 'null';
}

function parseJavaMethodHeader(header: string): { name: string; returnType: string } {
  const openParen = header.indexOf('(');
  if (openParen < 0) return { name: 'solution', returnType: '' };
  let prefix = header
    .slice(0, openParen)
    .replace(/^\s*(?:(?:public|protected|private|static|final|synchronized)\s+)+/, '')
    .trim();
  if (prefix.startsWith('<')) {
    let depth = 0;
    for (let i = 0; i < prefix.length; i += 1) {
      if (prefix[i] === '<') depth += 1;
      else if (prefix[i] === '>') {
        depth -= 1;
        if (depth === 0) {
          prefix = prefix.slice(i + 1).trim();
          break;
        }
      }
    }
  }
  const nameMatch = prefix.match(/([A-Za-z_$][\w$]*)\s*$/);
  const name = nameMatch?.[1] ?? 'solution';
  const returnType = nameMatch ? prefix.slice(0, nameMatch.index).trim() : '';
  return { name, returnType };
}

function javaStarter(reference: string): string {
  const method =
    /^[ \t]*(?:(?:public|protected|private)\s+)?(?:static\s+)?(?:final\s+)?(?:<[^>{}]+>\s+)?(?!(?:record|class|interface|enum)\b)[A-Za-z_$][\w$<>, ?\[\].]*\s+[A-Za-z_$][\w$]*\s*\([^;{}]*\)\s*(?:throws\s+[^{}]+)?\{/m;
  // A record header (`record Pair(int a, int b) {`) is a type, not a method:
  // stubbing it with a bare throw did not compile. It is kept as an empty
  // record so the stubbed methods can still name it.
  const recordHeader =
    /^[ \t]*(?:(?:public|protected|private)\s+)?(?:static\s+)?(record\s+[A-Za-z_$][\w$]*\s*(?:<[^>{}]*>)?\s*\([^)]*\))/gm;
  const safeSource = maskCommentsAndStrings(reference);
  const className =
    safeSource.match(/\b(?:public\s+)?(?:final\s+)?class\s+([A-Za-z_$][\w$]*)\b/)?.[1] ??
    'Solution';
  const ranges = signatureRanges(reference, [method]);
  const methods = ranges.map((range) => {
    const headerWithBrace = reference.slice(range.start, range.open + 1).trim();
    const headerOnly = reference.slice(range.start, range.open).trim();
    const { name, returnType } = parseJavaMethodHeader(headerOnly);
    if (!returnType || returnType === 'void') {
      return `${headerWithBrace}\n  // TODO: implement ${name}\n}`;
    }
    const literal = javaDefaultLiteral(returnType);
    return `${headerWithBrace}\n  // TODO: implement ${name}\n  ${returnType} result = ${literal};\n  return result;\n}`;
  });
  if (!methods.length) return '';
  const records = [...safeSource.matchAll(recordHeader)].map(
    (match) =>
      `${reference.slice(match.index + match[0].length - (match[1] ?? '').length, match.index + match[0].length)} {}`,
  );
  const headers = ranges.map((range) => safeSource.slice(range.start, range.open));
  const classHeader =
    /^[ \t]*(?:(?:public|protected|private|static|final)\s+)*class\s+([A-Za-z_$][\w$]*)[^;{}]*\{/gm;
  const valueClasses = [...safeSource.matchAll(classHeader)].flatMap((match) => {
    const name = match[1]!;
    if (name === className) return [];
    const identRe = new RegExp(`(?<![A-Za-z0-9_$])${escapeRegExp(name)}(?![A-Za-z0-9_$])`);
    if (!headers.some((header) => identRe.test(header))) {
      return [];
    }
    const open = safeSource.indexOf('{', match.index);
    const end = blockEnd(safeSource, open);
    if (end <= open || signatureRanges(safeSource.slice(open + 1, end), [method]).length) {
      return [];
    }
    return [reference.slice(match.index, end + 1).trim()];
  });
  const body = [...records, ...valueClasses, ...methods]
    .map((stub) => stub.replace(/^/gm, '  '))
    .join('\n\n');
  return `import java.util.*;\n\nclass ${className} {\n${body}\n}\n`;
}

function goStarter(reference: string): string {
  const method =
    /^func\s+(?:\([^)]*\)\s*)?[A-Za-z_]\w*\s*\([^)]*\)\s*(?:(?:\([^{}]*\)|[^\n{]+)\s*)?\{/gm;
  const ranges = signatureRanges(reference, [method]);
  const headers = ranges.map((range) => reference.slice(range.start, range.open).trim());
  const stubs = ranges.map((range) => {
    const headerWithBrace = reference.slice(range.start, range.open + 1).trim();
    const headerOnly = reference.slice(range.start, range.open).trim();
    return `${headerWithBrace}${goBodyForHeader(headerOnly)}}`;
  });
  if (!stubs.length) return '';
  const receiverTypes = new Set<string>();
  for (const stub of stubs) {
    const name = stub.match(/^func\s+\(\s*[A-Za-z_]\w*\s+\*?([A-Za-z_]\w*)\s*\)/)?.[1];
    if (name) receiverTypes.add(name);
  }
  const publicHeaders = headers.map((header) => header.replace(/^func\s+\([^)]*\)\s*/, 'func '));
  const safeSource = maskCommentsAndStrings(reference);
  const namedStruct = /^[ \t]*type\s+([A-Za-z_]\w*)\s+struct\s*\{/gm;
  const publicStructs = new Map<string, string>();
  for (const match of safeSource.matchAll(namedStruct)) {
    const name = match[1]!;
    const identRe = new RegExp(`\\b${escapeRegExp(name)}\\b`);
    if (!publicHeaders.some((header) => identRe.test(header))) continue;
    const open = safeSource.indexOf('{', match.index);
    const end = blockEnd(safeSource, open);
    if (end > open) publicStructs.set(name, reference.slice(match.index, end + 1).trim());
  }
  const types = [
    ...publicStructs.values(),
    ...[...receiverTypes]
      .filter((name) => !publicStructs.has(name))
      .map((name) => `type ${name} struct{}`),
  ].join('\n\n');
  return `package main\n\n${types ? `${types}\n\n` : ''}${stubs.join('\n\n')}\n`;
}

const DIGIT_WORDS: Record<string, string> = {
  '0': 'zero',
  '1': 'one',
  '2': 'two',
  '3': 'three',
  '4': 'four',
  '5': 'five',
  '6': 'six',
  '7': 'seven',
  '8': 'eight',
  '9': 'nine',
};

function deriveEntrypointWords(itemId?: string, title?: string): string[] {
  const raw = (itemId || title || 'solve')
    .trim()
    .toLowerCase()
    .replace(/^prep-[a-z-]+?-/, '')
    .replace(/^imp-(?:\d+-)+/, '')
    .replace(/-core$/, '');
  const tokens = raw
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .flatMap((token) => {
      const m = token.match(/^(\d)([a-z]+)$/);
      if (m && DIGIT_WORDS[m[1]!]) return [DIGIT_WORDS[m[1]!]!, m[2]!];
      if (DIGIT_WORDS[token]) return [DIGIT_WORDS[token]!];
      return [token];
    })
    .map((token) => (/^\d/.test(token) ? `n${token}` : token));
  return tokens.length ? tokens : ['solve'];
}

function toCamelCase(words: string[]): string {
  return words.map((w, i) => (i === 0 ? w : w.charAt(0).toUpperCase() + w.slice(1))).join('');
}

function toSnakeCase(words: string[]): string {
  return words.join('_');
}

function inferTypeForLang(value: unknown, lang: string): string {
  if (Array.isArray(value)) {
    const inner = value.length > 0 ? inferTypeForLang(value[0], lang) : inferTypeForLang(0, lang);
    switch (lang) {
      case 'go':
        return `[]${inner}`;
      case 'python':
        return `List[${inner}]`;
      case 'java':
        if (inner === 'int' || inner === 'double' || inner === 'boolean' || inner === 'String') {
          return `${inner}[]`;
        }
        return `List<${inner === 'int[]' ? 'List<Integer>' : inner}>`;
      case 'typescript':
        return `${inner}[]`;
      default:
        return '';
    }
  }
  if (typeof value === 'boolean') {
    if (lang === 'go' || lang === 'python') return 'bool';
    if (lang === 'java' || lang === 'typescript') return 'boolean';
    return '';
  }
  if (typeof value === 'string') {
    if (lang === 'go' || lang === 'typescript') return 'string';
    if (lang === 'python') return 'str';
    if (lang === 'java') return 'String';
    return '';
  }
  if (typeof value === 'number') {
    const isFloat = !Number.isInteger(value);
    if (lang === 'go') return isFloat ? 'float64' : 'int';
    if (lang === 'python') return isFloat ? 'float' : 'int';
    if (lang === 'java') return isFloat ? 'double' : 'int';
    if (lang === 'typescript') return 'number';
    return '';
  }
  if (lang === 'go') return 'any';
  if (lang === 'python') return 'Any';
  if (lang === 'java') return 'Object';
  if (lang === 'typescript') return 'any';
  return '';
}

function sanitizeParamName(rawKey: string, index: number): string {
  const cleaned = rawKey.replace(/[^A-Za-z0-9_]/g, '');
  if (!cleaned) return `arg${index + 1}`;
  if (/^\d/.test(cleaned)) return `p_${cleaned}`;
  return cleaned;
}

/**
 * Synthesizes a complete, runnable function skeleton when the server solution
 * source is withheld (e.g. read-tier preview) or not yet loaded, using either
 * the animation plugin's code metadata or the problem's title/slug and first
 * testcase input/output shape.
 */
export function inferFallbackStarterStub(options: {
  lang: string;
  itemId?: string | undefined;
  title?: string | undefined;
  pluginCode?: string | undefined;
  sampleInput?: unknown;
  sampleExpected?: unknown;
}): string {
  const normalizedLang = normalizeRunLang(options.lang);
  if (!normalizedLang) return '';
  if (options.pluginCode?.trim()) {
    const fromPlugin = starterStubFor(options.pluginCode, normalizedLang);
    if (fromPlugin) return fromPlugin;
  }

  const words = deriveEntrypointWords(options.itemId, options.title);
  const camelName = toCamelCase(words);
  const snakeName = toSnakeCase(words);

  const rawEntries: Array<[string, unknown]> =
    options.sampleInput !== null &&
    typeof options.sampleInput === 'object' &&
    !Array.isArray(options.sampleInput)
      ? Object.entries(options.sampleInput as Record<string, unknown>)
      : options.sampleInput !== undefined
        ? [['input', options.sampleInput]]
        : [['nums', [0]]];

  const params: Array<[string, unknown]> = rawEntries.length > 0 ? rawEntries : [['nums', [0]]];
  const expectedVal = options.sampleExpected !== undefined ? options.sampleExpected : 0;

  switch (normalizedLang) {
    case 'go': {
      const goParams = params
        .map(([k, v], i) => `${sanitizeParamName(k, i)} ${inferTypeForLang(v, 'go')}`)
        .join(', ');
      const retType = inferTypeForLang(expectedVal, 'go');
      return `package main\n\nfunc ${camelName}(${goParams}) ${retType} {\n\t// TODO: implement ${camelName}\n\tvar result ${retType}\n\treturn result\n}\n`;
    }
    case 'python': {
      const pyParams = params
        .map(([k, v], i) => `${sanitizeParamName(k, i)}: ${inferTypeForLang(v, 'python')}`)
        .join(', ');
      const retType = inferTypeForLang(expectedVal, 'python');
      return `from typing import Any, Dict, List, Optional, Set, Tuple\n\ndef ${snakeName}(${pyParams}) -> ${retType}:\n    # TODO: implement ${snakeName}\n    result = None\n    return result\n`;
    }
    case 'java': {
      const javaParams = params
        .map(([k, v], i) => `${inferTypeForLang(v, 'java')} ${sanitizeParamName(k, i)}`)
        .join(', ');
      const retType = inferTypeForLang(expectedVal, 'java');
      const lit = javaDefaultLiteral(retType);
      return `import java.util.*;\n\nclass Solution {\n  public ${retType} ${camelName}(${javaParams}) {\n    // TODO: implement ${camelName}\n    ${retType} result = ${lit};\n    return result;\n  }\n}\n`;
    }
    case 'typescript': {
      const tsParams = params
        .map(([k, v], i) => `${sanitizeParamName(k, i)}: ${inferTypeForLang(v, 'typescript')}`)
        .join(', ');
      const retType = inferTypeForLang(expectedVal, 'typescript');
      return `function ${camelName}(${tsParams}): ${retType} {\n  // TODO: implement ${camelName}\n  let result: any;\n  return result;\n}\n`;
    }
    case 'javascript': {
      const jsParams = params.map(([k], i) => sanitizeParamName(k, i)).join(', ');
      return `function ${camelName}(${jsParams}) {\n  // TODO: implement ${camelName}\n  let result;\n  return result;\n}\n`;
    }
    default:
      return '';
  }
}

/** Generate an answer-free signature starter for every shipping runner language. */
export function starterStubFor(reference: string, lang: string): string {
  const source = reference.trim();
  if (!source) return '';
  const normalized = normalizeRunLang(lang);
  switch (normalized) {
    case 'go': {
      return goStarter(reference);
    }
    case 'python':
      return pythonStarter(reference);
    case 'java':
      return javaStarter(reference);
    case 'javascript':
      return javascriptStarter(reference, false);
    case 'typescript':
      return javascriptStarter(reference, true);
    default:
      return '';
  }
}
