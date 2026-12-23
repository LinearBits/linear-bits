/**
 * Java lab: the entry method's body opens with
 * `if (__LbPerf.claim()) __LbPerf.run(new __LbPerfCase(args…));`. The case
 * class is generated from the method's declared parameter types and times
 * fresh receivers on scaled copies (System.out and System.err muted);
 * the original call then proceeds untouched.
 */
import { inputArgs, splitTopLevel } from '../harness/callables';
import { jsonShape } from './ladder';
import { JAVA_LIMITS, JAVA_RUNTIME } from './javaRuntime';
import { braceDepth, escapeRegExp, maskCLike, matchingClose } from './source';

type Instrumented =
  { ok: true; code: string; params: string[]; scaled: string[] } | { ok: false; reason: string };

interface JavaPlan {
  /** Parameter type as declared (whitespace normalized). */
  field: string;
  /** Present when the parameter can grow with n. */
  scaled?: (v: string) => string;
  base?: (v: string) => string;
  cells?: (v: string) => string;
  gen?: (v: string) => string;
  /** Present for mutable values: a fresh copy for one call (null-safe). */
  copy?: (x: string) => string;
  /** Staged copies live in an ArrayList (generic element type). */
  generic?: boolean;
  /** Deep equality of a staged copy with its base: false means the call mutated it. */
  equal?: (x: string, y: string) => string;
  /** How the example JSON for this parameter looks when it scales. */
  grows?: (json: unknown) => boolean;
}

const INT = 'Integer.MIN_VALUE, Integer.MAX_VALUE';
const LONG = 'Long.MIN_VALUE, Long.MAX_VALUE';
const clone = (x: string) => `(${x} == null ? null : ${x}.clone())`;
const listCopy = (x: string) => `(${x} == null ? null : new java.util.ArrayList<>(${x}))`;
const oneD = (json: unknown) => jsonShape(json) === 'array';
const twoD = (json: unknown) =>
  jsonShape(json) === 'grid' ||
  (Array.isArray(json) &&
    json.length > 0 &&
    json.every(
      (row) => typeof row === 'string' && row.length > 0 && row.length === json[0].length,
    ));

const SCALARS = new Set([
  'int',
  'long',
  'double',
  'float',
  'short',
  'byte',
  'char',
  'boolean',
  'Integer',
  'Long',
  'Double',
  'Float',
  'Short',
  'Byte',
  'Character',
  'Boolean',
]);

function javaPlan(type: string): JavaPlan | null {
  const t = type.replace(/\bjava\.(?:util|lang)\./g, '');
  const array1 = (gen: (v: string) => string): JavaPlan => ({
    field: type,
    scaled: (v) => `${v} != null`,
    base: (v) => `${v}.length`,
    cells: () => 'n',
    gen,
    copy: clone,
    equal: (x, y) => `java.util.Arrays.equals(${x}, ${y})`,
    grows: oneD,
  });
  const grid = (gen: (v: string) => string): JavaPlan => ({
    field: type,
    scaled: (v) => `__LbPerf.rect(${v})`,
    base: (v) => `${v}.length`,
    cells: (v) => `__LbPerf.cells2(${v}.length, ${v}[0].length, n)`,
    gen,
    copy: (x) => `__LbPerf.copy(${x})`,
    equal: (x, y) => `java.util.Arrays.deepEquals(${x}, ${y})`,
    grows: twoD,
  });
  const list = (gen: (v: string) => string): JavaPlan => ({
    field: type,
    scaled: (v) => `${v} != null`,
    base: (v) => `${v}.size()`,
    cells: () => 'n',
    gen,
    copy: listCopy,
    generic: true,
    equal: (x, y) => `java.util.Objects.equals(${x}, ${y})`,
    grows: oneD,
  });
  switch (t) {
    case 'int[]':
      return array1((v) => `__LbPerf.I(__LbPerf.nums(__LbPerf.L(${v}), n, ${INT}, r))`);
    case 'long[]':
      return array1((v) => `__LbPerf.nums(${v}.clone(), n, ${LONG}, r)`);
    case 'double[]':
      return array1((v) => `__LbPerf.dbls(${v}, n, r)`);
    case 'String[]':
      return array1((v) => `__LbPerf.words(${v}, n, r)`);
    case 'char[]':
      return {
        ...array1((v) => `__LbPerf.rep(new String(${v}), n).toCharArray()`),
        scaled: (v) => `${v} != null && ${v}.length > 0`,
        grows: (json) => jsonShape(json) === 'string' || jsonShape(json) === 'array',
      };
    case 'String':
      return {
        field: type,
        scaled: (v) => `${v} != null && !${v}.isEmpty()`,
        base: (v) => `${v}.length()`,
        cells: () => 'n',
        gen: (v) => `__LbPerf.rep(${v}, n)`,
        grows: (json) => jsonShape(json) === 'string',
      };
    case 'int[][]':
      return grid((v) => `__LbPerf.I2(__LbPerf.grid(__LbPerf.L2(${v}), n, ${INT}, r))`);
    case 'long[][]':
      return grid((v) => `__LbPerf.grid(__LbPerf.L2(${v}), n, ${LONG}, r)`);
    case 'char[][]':
      return grid((v) => `__LbPerf.cgrid(${v}, n, r)`);
    case 'List<Integer>':
    case 'ArrayList<Integer>':
      return list((v) => `__LbPerf.BI(__LbPerf.nums(__LbPerf.LI(${v}), n, ${INT}, r))`);
    case 'List<Long>':
    case 'ArrayList<Long>':
      return list((v) => `__LbPerf.BL(__LbPerf.nums(__LbPerf.LI(${v}), n, ${LONG}, r))`);
    case 'List<String>':
    case 'ArrayList<String>':
      return list(
        (v) =>
          `new java.util.ArrayList<>(java.util.Arrays.asList(__LbPerf.words(${v}.toArray(new String[0]), n, r)))`,
      );
    case 'List<List<Integer>>':
      return {
        field: type,
        scaled: (v) => `__LbPerf.rectL(${v})`,
        base: (v) => `${v}.size()`,
        cells: (v) => `__LbPerf.cells2(${v}.size(), ${v}.get(0).size(), n)`,
        gen: (v) => `__LbPerf.B2(__LbPerf.grid(__LbPerf.LL2(${v}), n, ${INT}, r))`,
        copy: (x) => `__LbPerf.copyLL(${x})`,
        generic: true,
        equal: (x, y) => `java.util.Objects.equals(${x}, ${y})`,
        grows: twoD,
      };
    default:
      return SCALARS.has(t) ? { field: type } : null;
  }
}

const JAVA_KEYWORDS_BEFORE_CALL = new Set([
  'new',
  'return',
  'throw',
  'else',
  'case',
  'assert',
  'yield',
  'do',
  'instanceof',
]);

interface JavaDeclaration {
  start: number;
  modifiers: string;
  returnType: string;
  paramsOpen: number;
  paramsClose: number;
  bodyOpen: number;
}

function javaDeclarations(code: string, masked: string, name: string): JavaDeclaration[] {
  const found: JavaDeclaration[] = [];
  for (const match of masked.matchAll(new RegExp(`\\b${escapeRegExp(name)}\\s*\\(`, 'g'))) {
    // A declaration's name follows its return type (an identifier, `]` or `>`),
    // never `.`, an operator, or a keyword like `return`.
    let cursor = match.index - 1;
    while (cursor >= 0 && /\s/.test(masked[cursor]!)) cursor -= 1;
    const previous = masked[cursor];
    if (!previous || !/[\w$\]>]/.test(previous)) continue;
    if (previous === '>' && masked[cursor - 1] === '-') continue;
    const word = /([A-Za-z_$][\w$]*)$/.exec(masked.slice(0, cursor + 1))?.[1];
    if (word && JAVA_KEYWORDS_BEFORE_CALL.has(word)) continue;
    const paramsOpen = match.index + match[0].length - 1;
    const paramsClose = matchingClose(masked, paramsOpen);
    if (paramsClose < 0) continue;
    const after = /^\s*(?:throws\s+[\w$.,\s<>]+?)?\s*([{;])/.exec(masked.slice(paramsClose + 1));
    if (!after) continue;
    const headerStart = Math.max(
      masked.lastIndexOf(';', match.index),
      masked.lastIndexOf('{', match.index),
      masked.lastIndexOf('}', match.index),
    );
    const header = code
      .slice(headerStart + 1, match.index)
      .replace(/@[A-Za-z_$][\w$.]*(?:\([^)]*\))?/g, ' ')
      .trim()
      .replace(/\s+/g, ' ');
    const modifierMatch =
      /^((?:(?:public|protected|private|static|final|synchronized|abstract|native|strictfp|default)\s+)*)([\s\S]*)$/.exec(
        header,
      )!;
    found.push({
      start: headerStart + 1,
      modifiers: modifierMatch[1] ?? '',
      returnType: (modifierMatch[2] ?? '').trim(),
      paramsOpen,
      paramsClose,
      bodyOpen: after[1] === '{' ? paramsClose + 1 + after[0].length - 1 : -1,
    });
  }
  return found;
}

interface JavaClass {
  name: string;
  kind: string;
  header: string;
  open: number;
  close: number;
  depth: number;
}

function javaTypes(masked: string): JavaClass[] {
  const types: JavaClass[] = [];
  for (const match of masked.matchAll(
    /\b(class|interface|enum|record)\s+([A-Za-z_$][\w$]*)([^{;]*)\{/g,
  )) {
    const open = match.index + match[0].length - 1;
    types.push({
      name: match[2]!,
      kind: match[1]!,
      header: match[3] ?? '',
      open,
      close: matchingClose(masked, open),
      depth: braceDepth(masked, match.index),
    });
  }
  return types;
}

/** True when `new Owner()` compiles: no constructors, or a non-private no-arg one. */
function hasNoArgConstructor(masked: string, owner: JavaClass): boolean {
  let constructors = 0;
  const pattern = new RegExp(`\\b${escapeRegExp(owner.name)}\\s*\\(`, 'g');
  pattern.lastIndex = owner.open + 1;
  const body = masked.slice(0, owner.close);
  for (let match = pattern.exec(body); match; match = pattern.exec(body)) {
    if (braceDepth(masked, match.index) !== 1) continue;
    const before = masked.slice(Math.max(owner.open + 1, match.index - 40), match.index);
    if (
      /(?:\bnew|[.\w$\]>])\s*$/.test(before) &&
      !/(?:^|[\s;{}])(?:public|protected|private)\s*$/.test(before)
    ) {
      continue;
    }
    const open = match.index + match[0].length - 1;
    const close = matchingClose(masked, open);
    if (close < 0 || !/^\s*(?:throws\s+[\w$.,\s<>]+?)?\s*\{/.test(masked.slice(close + 1)))
      continue;
    constructors += 1;
    if (!masked.slice(open + 1, close).trim() && !/\bprivate\s*$/.test(before)) return true;
  }
  return constructors === 0;
}

function normalizeType(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/\s*([<>,[\]])\s*/g, '$1')
    .replace(/,/g, ', ')
    .trim();
}

/**
 * `arity` is the argument count of the harness's call. Helpers that share the
 * entry's name (`total(nums)` delegating to `total(nums, 0)`) are told apart by
 * it; only declarations the harness call could equally mean are ambiguous.
 */
export function instrumentJava(
  code: string,
  entrypoint: string,
  exampleInput: unknown,
  token: string,
  arity: number | null,
): Instrumented {
  const masked = maskCLike(code, false);
  const found = javaDeclarations(code, masked, entrypoint);
  if (found.length === 0) {
    return {
      ok: false,
      reason: `The performance lab could not find the ${entrypoint} method to time.`,
    };
  }
  const declarations =
    found.length > 1 && arity !== null
      ? found.filter(
          (item) =>
            splitTopLevel(code.slice(item.paramsOpen + 1, item.paramsClose)).length === arity,
        )
      : found;
  if (declarations.length !== 1) {
    return {
      ok: false,
      reason: `The performance lab cannot time ${entrypoint} because it is overloaded or declared more than once.`,
    };
  }
  const declaration = declarations[0]!;
  if (declaration.bodyOpen < 0) {
    return { ok: false, reason: `The performance lab needs ${entrypoint} to have a method body.` };
  }
  if (declaration.returnType.startsWith('<')) {
    return { ok: false, reason: 'The performance lab cannot time generic methods yet.' };
  }
  const owner = javaTypes(masked)
    .filter((type) => type.open < declaration.start && type.close > declaration.bodyOpen)
    .sort((a, b) => b.open - a.open)[0];
  const ownerReason = {
    ok: false as const,
    reason: `The performance lab needs ${entrypoint} on a top-level class with a no-argument constructor.`,
  };
  if (
    !owner ||
    owner.kind !== 'class' ||
    owner.depth !== 0 ||
    owner.header.trim().startsWith('<') ||
    braceDepth(masked, declaration.paramsOpen) !== 1
  ) {
    return ownerReason;
  }
  const isStatic = /\bstatic\b/.test(declaration.modifiers);
  if (!isStatic && !hasNoArgConstructor(masked, owner)) return ownerReason;

  const names: string[] = [];
  const types: string[] = [];
  for (const raw of splitTopLevel(
    code.slice(declaration.paramsOpen + 1, declaration.paramsClose),
  )) {
    const cleaned = raw
      .replace(/@[A-Za-z_$][\w$.]*(?:\([^)]*\))?\s*/g, '')
      .replace(/^final\s+/, '')
      .trim();
    if (cleaned.includes('...')) {
      return { ok: false, reason: 'The performance lab cannot time varargs methods yet.' };
    }
    const match = /^([\s\S]+?)\s*\b([A-Za-z_$][\w$]*)\s*((?:\[\s*\])*)$/.exec(cleaned);
    if (!match) {
      return {
        ok: false,
        reason: `The performance lab could not read the ${entrypoint} signature.`,
      };
    }
    names.push(match[2]!);
    types.push(normalizeType(`${match[1]}${(match[3] ?? '').replace(/\s+/g, '')}`));
  }
  const plans: JavaPlan[] = [];
  for (const type of types) {
    const plan = javaPlan(type);
    if (!plan) {
      return {
        ok: false,
        reason: /Node\b/.test(type)
          ? 'The performance lab cannot generate linked lists or trees yet.'
          : `The performance lab cannot generate inputs of type ${type} yet.`,
      };
    }
    plans.push(plan);
  }
  const examples = inputArgs(exampleInput, names);
  const scaled = names.filter((_, index) => plans[index]!.grows?.(examples[index]) ?? false);
  if (scaled.length === 0) {
    return {
      ok: false,
      reason: 'None of this problem’s inputs grow with n, so there is nothing to time.',
    };
  }

  const returnsValue = declaration.returnType !== 'void';
  const indexes = plans.map((_, index) => index);
  const growing = indexes.filter((index) => plans[index]!.scaled);
  const any = (items: string[], fallback: string) => (items.length ? items.join(' ') : fallback);
  const stagedType = (plan: JavaPlan) =>
    plan.generic ? `java.util.ArrayList<${plan.field}>` : `${plan.field}[]`;
  const stagedNew = (plan: JavaPlan) => {
    if (plan.generic) return 'new java.util.ArrayList<>(k)';
    const dims = /(\[\])*$/.exec(plan.field)![0];
    return `new ${plan.field.slice(0, plan.field.length - dims.length)}[k]${dims}`;
  };
  const copied = indexes.filter((index) => plans[index]!.copy);
  const args = indexes.map((index) => {
    const plan = plans[index]!;
    if (plan.copy) return plan.generic ? `c${index}.get(j)` : `c${index}[j]`;
    return plan.scaled ? `(s${index} ? b${index} : v${index})` : `v${index}`;
  });
  const invocation = isStatic
    ? `${owner.name}.${entrypoint}(${args.join(', ')})`
    : `in[j].${entrypoint}(${args.join(', ')})`;
  const caseClass = [
    'final class __LbPerfCase implements __LbPerf.Case {',
    ...indexes.map((index) => `  final ${plans[index]!.field} v${index};`),
    ...growing.map((index) => `  final boolean s${index};`),
    ...growing.map((index) => `  ${plans[index]!.field} b${index};`),
    ...copied.map((index) => `  ${stagedType(plans[index]!)} c${index};`),
    ...(isStatic ? [] : [`  ${owner.name}[] in;`]),
    `  __LbPerfCase(${indexes.map((index) => `${plans[index]!.field} v${index}`).join(', ')}) {`,
    ...indexes.map((index) => `    this.v${index} = v${index};`),
    ...growing.map((index) => `    this.s${index} = ${plans[index]!.scaled!(`v${index}`)};`),
    '  }',
    `  public int scaled() { int c = 0; ${growing.map((index) => `if (s${index}) c++;`).join(' ')} return c; }`,
    `  public int base() { int m = 0; ${growing.map((index) => `if (s${index}) m = Math.max(m, ${plans[index]!.base!(`v${index}`)});`).join(' ')} return m; }`,
    `  public long cells(int n) { long m = 0; ${growing.map((index) => `if (s${index}) m = Math.max(m, ${plans[index]!.cells!(`v${index}`)});`).join(' ')} return m; }`,
    `  public long copied(int n) { long m = 0; ${growing
      .filter((index) => plans[index]!.copy)
      .map((index) => `if (s${index}) m += ${plans[index]!.cells!(`v${index}`)};`)
      .join(' ')} return m; }`,
    `  public boolean fresh() { return ${isStatic ? 'false' : 'true'}; }`,
    `  public void prep(int n, java.util.Random r) throws Throwable { ${any(
      growing.map((index) => `if (s${index}) b${index} = ${plans[index]!.gen!(`v${index}`)};`),
      '',
    )} }`,
    '  public void stage(int k, boolean shared) throws Throwable {',
    ...copied.map((index) => `    c${index} = ${stagedNew(plans[index]!)};`),
    ...(isStatic ? [] : [`    in = new ${owner.name}[k];`]),
    '    for (int j = 0; j < k; j++) {',
    ...copied.map((index) => {
      const plan = plans[index]!;
      const value = plan.scaled
        ? `s${index} ? (shared ? b${index} : ${plan.copy!(`b${index}`)}) : ${plan.copy!(`v${index}`)}`
        : plan.copy!(`v${index}`);
      return plan.generic ? `      c${index}.add(${value});` : `      c${index}[j] = ${value};`;
    }),
    ...(isStatic ? [] : [`      in[j] = new ${owner.name}();`]),
    '    }',
    '  }',
    `  public boolean same() { return true${growing
      .filter((index) => plans[index]!.copy)
      .map((index) => {
        const plan = plans[index]!;
        const staged = plan.generic ? `c${index}.get(0)` : `c${index}[0]`;
        return ` && (!s${index} || ${plan.equal!(staged, `b${index}`)})`;
      })
      .join('')}; }`,
    `  public void call(int k) throws Throwable { for (int j = 0; j < k; j++) ${
      returnsValue ? `__LbPerf.sink(${invocation})` : invocation
    }; }`,
    `  public void drop() { ${[...copied.map((index) => `c${index} = null;`), ...(isStatic ? [] : ['in = null;'])].join(' ')} }`,
    '}',
  ].join('\n');

  const prologue = ` if (__LbPerf.claim()) __LbPerf.run(new __LbPerfCase(${names.join(', ')}));`;
  const instrumented = `${code.slice(0, declaration.bodyOpen + 1)}${prologue}${code.slice(
    declaration.bodyOpen + 1,
  )}\n${JAVA_RUNTIME(JAVA_LIMITS.cells, JAVA_LIMITS.warmNs, token)}\n${caseClass}\n`;
  return { ok: true, code: instrumented, params: names, scaled };
}
