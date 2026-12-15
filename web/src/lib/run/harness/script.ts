/** JavaScript/TypeScript harness, plus the shared script callable scanner Python reuses. */

import { bestCallable, inputArgs, splitTopLevel } from './callables';
import {
  SUITE_MARKER_BEGIN_CLOSE,
  SUITE_MARKER_END_CLOSE,
  SUITE_MARKER_ERROR_CLOSE,
  SUITE_MARKER_OPEN,
} from './suiteMarkers';
import { countLabel } from '../../utils/plural';
import type { Callable, PythonCallable, RunnableProgramResult } from './types';

function stripScriptCommentsStringsAndBodies(code: string): string {
  let out = '';
  let depth = 0;
  let i = 0;
  const n = code.length;
  while (i < n) {
    const ch = code[i]!;
    const next = code[i + 1];
    if (ch === '/' && next === '/') {
      out += '  ';
      i += 2;
      while (i < n && code[i] !== '\n') {
        out += ' ';
        i += 1;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      out += '  ';
      i += 2;
      while (i < n && !(code[i] === '*' && code[i + 1] === '/')) {
        out += code[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      if (i < n) {
        out += '  ';
        i += 2;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      out += ' ';
      i += 1;
      while (i < n && code[i] !== quote) {
        if (code[i] === '\\' && i + 1 < n) {
          out += code[i] === '\n' ? '\n' : ' ';
          i += 1;
        }
        out += code[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      if (i < n) {
        out += ' ';
        i += 1;
      }
      continue;
    }
    if (ch === '{') {
      if (depth === 0) out += '{';
      else out += ' ';
      depth += 1;
      i += 1;
      continue;
    }
    if (ch === '}') {
      depth = Math.max(0, depth - 1);
      if (depth === 0) out += '}';
      else out += ' ';
      i += 1;
      continue;
    }
    out += depth === 0 || ch === '\n' ? ch : ' ';
    i += 1;
  }
  return out;
}

export function scriptCallables(
  code: string,
  lang: 'python' | 'javascript' | 'typescript',
): Callable[] {
  const callables: Callable[] = [];
  if (lang === 'python') {
    let owner: string | undefined;
    const ownerByLine: Array<string | undefined> = [];
    const lines = code.split('\n');
    for (const [index, line] of lines.entries()) {
      const classMatch = line.match(/^class\s+([A-Za-z_]\w*)\s*[:(]/);
      if (classMatch) owner = classMatch[1];
      else if (line.trim() && !/^[ \t]/.test(line)) owner = undefined;
      ownerByLine[index] = owner;
    }
    const pattern =
      /^([ \t]*)(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(([\s\S]*?)\)\s*(?:->\s*([^:\n]+))?\s*:/gm;
    for (const match of code.matchAll(pattern)) {
      if (!match || /^__|^_/.test(match[2] ?? '')) continue;
      const params: string[] = [];
      const paramTypes: string[] = [];
      splitTopLevel(match[3] ?? '').forEach((rawParam) => {
        const withoutDefault = rawParam.split('=', 1)[0]?.trim() ?? '';
        const separator = withoutDefault.indexOf(':');
        const name = (separator >= 0 ? withoutDefault.slice(0, separator) : withoutDefault).trim();
        if (!name || name === 'self' || name === 'cls') return;
        params.push(name);
        paramTypes.push(separator >= 0 ? withoutDefault.slice(separator + 1).trim() : '');
      });
      const indentation = (match[1] ?? '').replace(/\t/g, '    ').length;
      const lineIndex = code.slice(0, match.index).split('\n').length - 1;
      const callableOwner = ownerByLine[lineIndex];
      callables.push({
        name: match[2] ?? '',
        params,
        paramTypes,
        returnType: (match[4] ?? '').trim(),
        ...(indentation > 0 && indentation <= 4 && callableOwner ? { owner: callableOwner } : {}),
      } as PythonCallable);
    }
    return callables;
  }
  const parseJsParams = (raw: string): string[] =>
    splitTopLevel(raw)
      .map((param) => param.replace(/\?.*$/, '').split(/[:=]/, 1)[0]?.trim() ?? '')
      .filter(Boolean);

  const topLevelCode = stripScriptCommentsStringsAndBodies(code);

  const functionPattern =
    /(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*(?:<[^>{}()]*>)?\s*\(([^)]*)\)/g;
  for (const match of topLevelCode.matchAll(functionPattern)) {
    callables.push({
      name: match[1] ?? '',
      params: parseJsParams(match[2] ?? ''),
      paramTypes: [],
      returnType: '',
    });
  }

  // const/let/var name = (...) => / = async (...) => / = function (...). TypeScript
  // may annotate the binding (`const f: Fn =`) or the arrow's return
  // (`(a: number[]): number =>`); missing the latter left the learner's typed
  // entry point unfound, or picked an untyped inner helper instead.
  const arrowPattern =
    /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::\s*[^=;]+?)?\s*=\s*(?:async\s*)?(?:function\s*\(([^)]*)\)|\(([^)]*)\)\s*(?::\s*[^=;{]+?)?\s*=>|([A-Za-z_$][\w$]*)\s*=>)/g;
  for (const match of topLevelCode.matchAll(arrowPattern)) {
    const name = match[1] ?? '';
    if (!name || callables.some((callable) => callable.name === name && !callable.owner)) continue;
    const rawParams = match[2] ?? match[3] ?? (match[4] ? match[4] : '');
    callables.push({ name, params: parseJsParams(rawParams), paramTypes: [], returnType: '' });
  }

  // Class methods — reasonable entry points when the harness can `new Owner().method(...)`.
  const classPattern = /\bclass\s+([A-Za-z_$][\w$]*)\s*(?:extends\s+[^{]+)?\{/g;
  for (const classMatch of topLevelCode.matchAll(classPattern)) {
    const owner = classMatch[1] ?? '';
    if (!owner) continue;
    const bodyStart = (classMatch.index ?? 0) + classMatch[0].length;
    const bodyEnd = topLevelCode.indexOf('}', bodyStart);
    const rawClassBody = code.slice(bodyStart, bodyEnd >= 0 ? bodyEnd : code.length);
    const classBody = stripScriptCommentsStringsAndBodies(rawClassBody);
    const methodPattern =
      /(?:(?:public|private|protected|static|async|readonly|override)\s+)*([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*(?::\s*[^{]+)?\{/g;
    for (const methodMatch of classBody.matchAll(methodPattern)) {
      const name = methodMatch[1] ?? '';
      if (!name || name === 'constructor' || /^(if|for|while|switch|catch)$/.test(name)) continue;
      const isStatic = /(?:^|\s)static\s/.test(methodMatch[0]);
      if (callables.some((callable) => callable.name === name && callable.owner === owner))
        continue;
      callables.push({
        name,
        params: parseJsParams(methodMatch[2] ?? ''),
        paramTypes: [],
        returnType: '',
        owner,
        static: isStatic,
      });
    }
  }

  return callables;
}

function scriptInvocationArgs(callable: Callable, lang: 'javascript' | 'typescript'): string {
  return lang === 'typescript'
    ? callable.params.map((_, index) => `__runnerArgs[${index}] as any`).join(', ')
    : '...__runnerArgs';
}

function scriptCallTarget(callable: Callable): string {
  if (!callable.owner) return callable.name;
  return callable.static
    ? `${callable.owner}.${callable.name}`
    : `new ${callable.owner}().${callable.name}`;
}

export function buildScriptProgram(
  code: string,
  input: unknown,
  lang: 'javascript' | 'typescript',
  slug?: string,
): RunnableProgramResult {
  const callable = bestCallable(scriptCallables(code, lang), input, slug);
  if (!callable) return { ok: false, error: `No runnable ${lang} function was found.` };
  const args = inputArgs(input, callable.params);
  const invocationArgs = scriptInvocationArgs(callable, lang);
  const support = scriptSupportBlocks(code, lang);
  const callTarget = scriptCallTarget(callable);
  const argsLine = `const __runnerArgs = JSON.parse(${JSON.stringify(JSON.stringify(args))});`;
  const printLine = (indent: string) =>
    `${indent}console.log(JSON.stringify(__runnerResult === undefined ? (__runnerArgs.length === 1 ? __runnerArgs[0] : __runnerArgs) : __runnerResult));`;
  // A rejected async solution left the .then() callback unreached, so the run was
  // reported as a successful empty pass. JavaScript executes as an async function
  // body in the worker, so awaiting lets the rejection reach the runner; TypeScript
  // compiles to CommonJS in the sandbox (no top-level await), so it logs the reason
  // and rethrows to keep the process exit non-zero.
  const harness =
    lang === 'javascript'
      ? [
          argsLine,
          `const __runnerResult = await ${callTarget}(${invocationArgs});`,
          printLine(''),
        ].join('\n')
      : [
          // The sandbox's tsc may compile against the ES5 lib, where `Promise` is
          // only a type; a thenable check prints sync and async results alike.
          argsLine,
          'const __runnerPrint = (__runnerResult: any) => {',
          printLine('  '),
          '};',
          `const __runnerOut: any = ${callTarget}(${invocationArgs});`,
          "if (__runnerOut && typeof __runnerOut.then === 'function') {",
          '  __runnerOut.then(__runnerPrint, (__runnerError: any) => {',
          '    console.error((__runnerError && __runnerError.stack) || String(__runnerError));',
          '    throw __runnerError;',
          '  });',
          '} else {',
          '  __runnerPrint(__runnerOut);',
          '}',
        ].join('\n');
  return {
    ok: true,
    program: {
      source: `${code.trim()}\n\n${support.join('\n')}\n\n${harness}\n`,
      harness,
      stdin: '',
      entrypoint: callable.owner ? `${callable.owner}.${callable.name}` : callable.name,
    },
  };
}

function scriptSupportBlocks(code: string, lang: 'javascript' | 'typescript'): string[] {
  const support: string[] = [];
  if (
    lang === 'typescript' &&
    /\bpartition\s*\(/.test(code) &&
    !/function\s+partition\b/.test(code)
  ) {
    support.push(
      'function partition(nums: number[], lo: number, hi: number): number {',
      '  const pivot = nums[hi]; let index = lo;',
      '  for (let cursor = lo; cursor < hi; cursor++) { if (nums[cursor] <= pivot) { [nums[index], nums[cursor]] = [nums[cursor], nums[index]]; index++; } }',
      '  [nums[index], nums[hi]] = [nums[hi], nums[index]]; return index;',
      '}',
    );
  }
  if (
    lang === 'typescript' &&
    /\bbuildMaxHeap\s*\(/.test(code) &&
    !/function\s+buildMaxHeap\b/.test(code)
  ) {
    support.push(
      'function siftDown(nums: number[], root: number, size: number): void {',
      '  while (true) { let largest = root; const left = root * 2 + 1; const right = left + 1; if (left < size && nums[left] > nums[largest]) largest = left; if (right < size && nums[right] > nums[largest]) largest = right; if (largest === root) return; [nums[root], nums[largest]] = [nums[largest], nums[root]]; root = largest; }',
      '}',
      'function buildMaxHeap(nums: number[]): void { for (let index = Math.floor(nums.length / 2) - 1; index >= 0; index--) siftDown(nums, index, nums.length); }',
    );
  }
  return support;
}

/**
 * One script program that awaits every canonical case in order, bracketing
 * each case's console output with stdout markers. A thrown error is logged
 * inside the failing case's own markers — stderr is one undivided stream the
 * suite cannot attribute — and the loop continues with the next case.
 */
export function buildScriptSuiteProgram(
  code: string,
  inputs: readonly unknown[],
  lang: 'javascript' | 'typescript',
  slug?: string,
): RunnableProgramResult {
  const callables = scriptCallables(code, lang);
  const callable = bestCallable(callables, inputs[0], slug);
  if (!callable) return { ok: false, error: `No runnable ${lang} function was found.` };
  for (const input of inputs) {
    const candidate = bestCallable(callables, input, slug);
    if (
      !candidate ||
      candidate.name !== callable.name ||
      candidate.owner !== callable.owner ||
      candidate.static !== callable.static
    ) {
      return {
        ok: false,
        error: 'Suite cases resolve to different entry functions, so cases run one by one.',
      };
    }
  }
  const argsPerCase = inputs.map((input) => inputArgs(input, callable.params));
  const support = scriptSupportBlocks(code, lang);
  const begin = `${JSON.stringify(SUITE_MARKER_OPEN)} + __runnerIndex + ${JSON.stringify(SUITE_MARKER_BEGIN_CLOSE)}`;
  const end = `${JSON.stringify(SUITE_MARKER_OPEN)} + __runnerIndex + ${JSON.stringify(SUITE_MARKER_END_CLOSE)}`;
  const err = `${JSON.stringify(SUITE_MARKER_OPEN)} + __runnerIndex + ${JSON.stringify(SUITE_MARKER_ERROR_CLOSE)}`;
  const argsDeclaration = `const __runnerSuiteArgs = JSON.parse(${JSON.stringify(JSON.stringify(argsPerCase))});`;
  const callExpr = `${scriptCallTarget(callable)}(${scriptInvocationArgs(callable, lang)})`;
  const printResultLine = (indent: string) =>
    `${indent}console.log(JSON.stringify(__runnerResult === undefined ? (__runnerArgs.length === 1 ? __runnerArgs[0] : __runnerArgs) : __runnerResult));`;
  const harness =
    lang === 'javascript'
      ? [
          argsDeclaration,
          'await (async () => {',
          '  for (let __runnerIndex = 0; __runnerIndex < __runnerSuiteArgs.length; __runnerIndex += 1) {',
          `    console.log(${begin});`,
          '    const __runnerArgs = __runnerSuiteArgs[__runnerIndex];',
          '    let __runnerCrashed = false;',
          '    try {',
          `      const __runnerResult = await ${callExpr};`,
          printResultLine('      '),
          '    } catch (__runnerError) {',
          '      __runnerCrashed = true;',
          '      console.log((__runnerError && __runnerError.stack) || String(__runnerError));',
          '    }',
          `    console.log(__runnerCrashed ? (${err}) : (${end}));`,
          '  }',
          '})();',
        ].join('\n')
      : [
          argsDeclaration,
          'const __runnerRunSuiteCase = (__runnerIndex: number): void => {',
          '  if (__runnerIndex >= __runnerSuiteArgs.length) return;',
          `  console.log(${begin});`,
          '  const __runnerArgs = __runnerSuiteArgs[__runnerIndex];',
          '  const __runnerFinishCase = (__runnerCrashed: boolean): void => {',
          `    console.log(__runnerCrashed ? (${err}) : (${end}));`,
          '    __runnerRunSuiteCase(__runnerIndex + 1);',
          '  };',
          '  const __runnerPrintCase = (__runnerResult: any): void => {',
          printResultLine('    '),
          '    __runnerFinishCase(false);',
          '  };',
          '  try {',
          `    const __runnerOut: any = ${callExpr};`,
          "    if (__runnerOut && typeof __runnerOut.then === 'function') {",
          '      __runnerOut.then(__runnerPrintCase, (__runnerError: any) => {',
          '        console.log((__runnerError && __runnerError.stack) || String(__runnerError));',
          '        __runnerFinishCase(true);',
          '      });',
          '    } else {',
          '      __runnerPrintCase(__runnerOut);',
          '    }',
          '  } catch (__runnerError: any) {',
          '    console.log((__runnerError && __runnerError.stack) || String(__runnerError));',
          '    __runnerFinishCase(true);',
          '  }',
          '};',
          '__runnerRunSuiteCase(0);',
        ].join('\n');
  return {
    ok: true,
    program: {
      source: `${code.trim()}\n\n${support.join('\n')}\n\n${harness}\n`,
      harness,
      stdin: '',
      entrypoint: `suite of ${countLabel(inputs.length, 'case')}`,
    },
  };
}
