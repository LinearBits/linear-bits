import { CANONICAL_INTERVIEW_STUBS } from '@/store/persistence/canonicalInterviewStubs';

export interface DetectedTestCase {
  readonly id: string;
  readonly name: string;
  readonly rawInput: string;
  readonly rawOutput: string;
  readonly args: readonly unknown[];
  readonly expected: unknown;
  readonly enabled: boolean;
  readonly source: 'comment_example' | 'inline_assertion' | 'catalog' | 'synthesized';
}

/**
 * Python's `True` / `False` / `None` as JSON. Quoted strings are matched first
 * and kept whole, so `"None of the above"` stays the string it was.
 */
function pythonKeywordsAsJson(expr: string): string {
  return expr.replace(
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(True|False|None)\b/g,
    (_match, quoted: string | undefined, word: string | undefined) =>
      quoted ?? (word === 'True' ? 'true' : word === 'False' ? 'false' : 'null'),
  );
}

/**
 * Safely parses a pseudo-JSON / JS / Python literal expression into a JavaScript value.
 */
export function safeEvaluateLiteral(expr: string): unknown {
  const trimmed = expr.trim();
  if (!trimmed) return undefined;

  const normalized = pythonKeywordsAsJson(trimmed);

  try {
    return JSON.parse(normalized);
  } catch {
    try {
      const quoted = normalized.replace(/'((?:\\.|[^'\\])*)'/g, (_match, value: string) =>
        JSON.stringify(value.replace(/\\'/g, "'")),
      );
      return JSON.parse(quoted);
    } catch {
      return trimmed;
    }
  }
}

/**
 * Parses raw input text like:
 * `nums = [2,7,11,15], target = 9`
 * or
 * `s = "anagram", t = "nagaram"`
 * or
 * `[2, 7, 11, 15], 9`
 * into an ordered array of arguments.
 */
export function parseInputToArgs(rawInput: string): unknown[] {
  const trimmed = rawInput.trim();
  if (!trimmed) return [];

  // Check if input is structured as `param1 = val1, param2 = val2`
  const paramAssignments = splitArguments(trimmed);
  const args: unknown[] = [];

  for (const part of paramAssignments) {
    // `name = value` takes the value; a positional literal such as `"a=b"` keeps its `=`.
    const assignment = /^\s*[A-Za-z_$][\w$]*\s*=(?!=)/.exec(part);
    const valExpr = (assignment ? part.slice(assignment[0].length) : part).trim();
    if (valExpr) {
      args.push(safeEvaluateLiteral(valExpr));
    }
  }

  return args;
}

/**
 * Splits a comma-separated argument string while respecting brackets, braces, and strings.
 */
function splitArguments(input: string): string[] {
  const parts: string[] = [];
  let depthBracket = 0;
  let depthBrace = 0;
  let depthParen = 0;
  let inQuote: string | null = null;
  let current = '';

  for (let i = 0; i < input.length; i++) {
    const char = input[i];

    if (inQuote) {
      current += char;
      if (char === '\\' && i + 1 < input.length) {
        current += input[++i];
      } else if (char === inQuote) {
        inQuote = null;
      }
      continue;
    }

    if (char === '"' || char === "'" || char === '`') {
      inQuote = char;
      current += char;
      continue;
    }

    if (char === '[') depthBracket++;
    else if (char === ']') depthBracket = Math.max(0, depthBracket - 1);
    else if (char === '{') depthBrace++;
    else if (char === '}') depthBrace = Math.max(0, depthBrace - 1);
    else if (char === '(') depthParen++;
    else if (char === ')') depthParen = Math.max(0, depthParen - 1);

    if (char === ',' && depthBracket === 0 && depthBrace === 0 && depthParen === 0) {
      parts.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  if (current.trim()) {
    parts.push(current.trim());
  }

  return parts;
}

/**
 * The text between the `(` at `open` and its matching `)`, skipping parens
 * inside quoted strings. Null when the call never closes.
 */
function parenthesizedBody(source: string, open: number): string | null {
  let depth = 0;
  let inQuote: string | null = null;
  for (let i = open; i < source.length; i++) {
    const char = source[i];
    if (inQuote) {
      if (char === '\\') i++;
      else if (char === inQuote) inQuote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') inQuote = char;
    else if (char === '(') depth++;
    else if (char === ')' && --depth === 0) return source.slice(open + 1, i);
  }
  return null;
}

/**
 * Extracts test cases from comments, docstrings, catalog stubs, or synthesizes fallbacks.
 */
export function detectTestCases(
  code: string,
  problemId?: string | null,
  methodName?: string | null,
  params?: readonly string[],
): DetectedTestCase[] {
  const cases: DetectedTestCase[] = [];

  // 1. Parse comments and docstring examples line-by-line:
  // Example 1:
  // Input: nums = [2,7,11,15], target = 9
  // Output: [0,1]
  const lines = code.split('\n');
  let currentInput: string | null = null;
  let currentCaseName = 'Example';
  let caseIndex = 1;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i]?.trim() || '';
    // Strip comment prefixes: //, *, #, /*
    const stripped = rawLine.replace(/^(?:\/\*+|\*+|\/\/+|#+)\s*/, '').trim();

    // Check for "Example 1:" or "Test Case 2:"
    const exampleLabelMatch = stripped.match(/^(?:Example|Test\s*Case)\s*(\d+)?:?/i);
    if (exampleLabelMatch) {
      currentCaseName = stripped.replace(/:$/, '').trim() || `Example ${caseIndex}`;
    }

    const inputMatch = stripped.match(/^Input:\s*(.+)$/i);
    if (inputMatch && inputMatch[1]) {
      currentInput = inputMatch[1].trim();
      continue;
    }

    const outputMatch = stripped.match(/^Output:\s*(.+)$/i);
    if (outputMatch && outputMatch[1] && currentInput) {
      const rawOutput = outputMatch[1].trim();
      cases.push({
        id: `case-comment-${caseIndex}`,
        name: currentCaseName || `Example ${caseIndex}`,
        rawInput: currentInput,
        rawOutput,
        args: parseInputToArgs(currentInput),
        expected: safeEvaluateLiteral(rawOutput),
        enabled: true,
        source: 'comment_example',
      });
      caseIndex++;
      currentInput = null;
      currentCaseName = `Example ${caseIndex}`;
    }
  }

  // 2. Parse inline assertions:
  // assertEqual(twoSum([2, 7, 11, 15], 9), [1, 2], 'Standard')
  // The argument list is read bracket- and quote-aware: an expected value is
  // usually a list, and its commas are not argument separators.
  const assertEqualCall = /\bassertEqual\s*\(/g;
  let match: RegExpExecArray | null;
  while ((match = assertEqualCall.exec(code)) !== null) {
    const body = parenthesizedBody(code, match.index + match[0].length - 1);
    if (body === null) continue;
    const [call = '', expectedArg = '', labelArg = ''] = splitArguments(body);
    const rawInput = /^[A-Za-z0-9_.]+\s*\(([\s\S]*)\)$/.exec(call.trim())?.[1]?.trim() || '';
    const rawOutput = expectedArg.trim();
    const quotedLabel = /^(['"`])([^'"`]+)\1$/.exec(labelArg.trim())?.[2]?.trim();
    const label = quotedLabel || `Assertion ${caseIndex}`;
    if (rawInput && rawOutput) {
      cases.push({
        id: `case-assert-${caseIndex}`,
        name: label,
        rawInput,
        rawOutput,
        args: parseInputToArgs(rawInput),
        expected: safeEvaluateLiteral(rawOutput),
        enabled: true,
        source: 'inline_assertion',
      });
      caseIndex++;
    }
  }

  // Python: assert two_sum([2, 7, 11, 15], 9) == [1, 2], "message"
  // The call is read paren-aware, like assertEqual: a lazy match ran a bare
  // `assert is_ok(...)` on into the next line's assertion and swallowed it.
  const pyAssertCall = /^[ \t]*assert\s+[A-Za-z0-9_.]+\s*\(/gm;
  while ((match = pyAssertCall.exec(code)) !== null) {
    const open = match.index + match[0].length - 1;
    const body = parenthesizedBody(code, open);
    if (body === null) continue;
    const comparison = /^[ \t]*==[ \t]*(.+)/.exec(code.slice(open + body.length + 2));
    if (!comparison) continue;
    const rawInput = body.trim();
    const rawExpectedWithMsg = comparison[1]?.trim() || '';
    if (rawInput && rawExpectedWithMsg) {
      const parts = splitArguments(rawExpectedWithMsg);
      const rawOutput = parts[0] || rawExpectedWithMsg;
      cases.push({
        id: `case-pyassert-${caseIndex}`,
        name: `Assert Case ${caseIndex}`,
        rawInput,
        rawOutput,
        args: parseInputToArgs(rawInput),
        expected: safeEvaluateLiteral(rawOutput),
        enabled: true,
        source: 'inline_assertion',
      });
      caseIndex++;
    }
  }

  // 3. If cases are still empty, check canonical interview stubs
  if (cases.length === 0 && problemId) {
    const stub = CANONICAL_INTERVIEW_STUBS.find(
      (s) => s.id === problemId || s.tags.includes(problemId),
    );
    if (stub) {
      // Recursively parse the stub's typescriptContent or pythonContent assertions!
      const stubCases = detectTestCases(stub.typescriptContent, undefined, methodName, params);
      if (stubCases.length > 0) {
        return stubCases.map((c, i) => ({
          ...c,
          id: `case-catalog-${i + 1}`,
          source: 'catalog',
        }));
      }
    }
  }

  // 4. Fallback: synthesize default sanity cases based on parameters and method name
  if (cases.length === 0) {
    const synthCases = generateFallbackTestCases(methodName, params);
    cases.push(...synthCases);
  }

  return cases;
}

/**
 * Synthesizes intelligent fallback cases for recognized problem categories.
 */
function generateFallbackTestCases(
  methodName?: string | null,
  params?: readonly string[],
): DetectedTestCase[] {
  const normMethod = (methodName || '').toLowerCase();
  const paramNames = (params || []).map((p) => p.toLowerCase());

  // Two Sum / Two Pointers
  if (
    normMethod.includes('twosum') ||
    (paramNames.includes('nums') && paramNames.includes('target'))
  ) {
    return [
      {
        id: 'synth-1',
        name: 'Standard Sorted Pair',
        rawInput: 'nums = [2, 7, 11, 15], target = 9',
        rawOutput: '[0, 1]',
        args: [[2, 7, 11, 15], 9],
        expected: [0, 1],
        enabled: true,
        source: 'synthesized',
      },
      {
        id: 'synth-2',
        name: 'Adjacent Target Sum',
        rawInput: 'nums = [3, 2, 4], target = 6',
        rawOutput: '[1, 2]',
        args: [[3, 2, 4], 6],
        expected: [1, 2],
        enabled: true,
        source: 'synthesized',
      },
      {
        id: 'synth-3',
        name: 'Duplicate Values',
        rawInput: 'nums = [3, 3], target = 6',
        rawOutput: '[0, 1]',
        args: [[3, 3], 6],
        expected: [0, 1],
        enabled: true,
        source: 'synthesized',
      },
    ];
  }

  // Palindrome / String
  if (normMethod.includes('palindrome') || (paramNames.length === 1 && paramNames[0] === 's')) {
    return [
      {
        id: 'synth-1',
        name: 'Valid Palindrome with Punctuation',
        rawInput: 's = "A man, a plan, a canal: Panama"',
        rawOutput: 'true',
        args: ['A man, a plan, a canal: Panama'],
        expected: true,
        enabled: true,
        source: 'synthesized',
      },
      {
        id: 'synth-2',
        name: 'Invalid Palindrome',
        rawInput: 's = "race a car"',
        rawOutput: 'false',
        args: ['race a car'],
        expected: false,
        enabled: true,
        source: 'synthesized',
      },
      {
        id: 'synth-3',
        name: 'Empty String',
        rawInput: 's = " "',
        rawOutput: 'true',
        args: [' '],
        expected: true,
        enabled: true,
        source: 'synthesized',
      },
    ];
  }

  // Linked list
  if (normMethod.includes('list') || paramNames.includes('head')) {
    return [
      {
        id: 'synth-1',
        name: 'Standard Linked List',
        rawInput: 'head = [1, 2, 3, 4, 5]',
        rawOutput: '[5, 4, 3, 2, 1]',
        args: [[1, 2, 3, 4, 5]],
        expected: [5, 4, 3, 2, 1],
        enabled: true,
        source: 'synthesized',
      },
      {
        id: 'synth-2',
        name: 'Two-node List',
        rawInput: 'head = [1, 2]',
        rawOutput: '[2, 1]',
        args: [[1, 2]],
        expected: [2, 1],
        enabled: true,
        source: 'synthesized',
      },
    ];
  }

  // Generic fallback:
  return [
    {
      id: 'synth-1',
      name: 'Default Test Case 1',
      rawInput: '[1, 2, 3]',
      rawOutput: 'true',
      args: [[1, 2, 3]],
      expected: true,
      enabled: true,
      source: 'synthesized',
    },
  ];
}
