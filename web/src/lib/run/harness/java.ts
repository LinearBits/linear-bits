/** Java harness: class/method discovery, literal rendering, and program assembly. */

import {
  callableScore,
  explicitSlugCallableScore,
  inputArgs,
  missingHarnessArgsError,
  normalizedOperationName,
  slugAffinity,
  splitTopLevel,
} from './callables';
import { countLabel } from '../../utils/plural';
import {
  goInputRecord,
  goRecordValue,
  goWeightedAdjacency,
  ioSolverPayload,
  runnerAdjacencyEdges,
  runnerOneIndexedGraph,
  synthesizedOps,
} from './inputShapes';
import { suiteCaseMarker } from './suiteMarkers';
import type { JavaCallable, RunnableProgram, RunnableProgramResult } from './types';

interface JavaClassInfo {
  readonly name: string;
  readonly path: string;
  readonly start: number;
  readonly bodyStart: number;
  readonly end: number;
}

type MutableJavaClassInfo = { -readonly [K in keyof JavaClassInfo]: JavaClassInfo[K] };

// One program build asks for the same source's classes a dozen-plus times (every
// javaClassForType/javaClassBody). The result is shared, hence readonly.
let lastClassesCode: string | null = null;
let lastClasses: readonly JavaClassInfo[] = [];

function javaClasses(code: string): readonly JavaClassInfo[] {
  if (code === lastClassesCode) return lastClasses;
  const classes = scanJavaClasses(code);
  lastClassesCode = code;
  lastClasses = classes;
  return classes;
}

function scanJavaClasses(code: string): readonly JavaClassInfo[] {
  const classes: MutableJavaClassInfo[] = [];
  // Records expose the same constructible type surface as classes for harness
  // discovery (nested Employee/Result helpers under Solution, etc.).
  const pattern = /\b(?:class|record)\s+([A-Za-z_$][\w$]*)[^\{]*\{/g;
  for (const match of code.matchAll(pattern)) {
    const bodyStart = (match.index ?? 0) + match[0].lastIndexOf('{');
    let depth = 1;
    let end = code.length;
    for (let index = bodyStart + 1; index < code.length; index += 1) {
      if (code[index] === '{') depth += 1;
      else if (code[index] === '}') depth -= 1;
      if (depth === 0) {
        end = index;
        break;
      }
    }
    classes.push({
      name: match[1] ?? 'Solution',
      path: match[1] ?? 'Solution',
      start: match.index ?? 0,
      bodyStart,
      end,
    });
  }
  classes.forEach((item) => {
    const parent = classes
      .filter(
        (candidate) =>
          candidate !== item && candidate.start < item.start && candidate.end > item.end,
      )
      .sort((a, b) => b.start - a.start)[0];
    if (parent) item.path = `${parent.path}.${item.name}`;
  });
  return classes;
}

function javaHarnessType(code: string, rawType: string): string {
  let type = rawType;
  for (const item of javaClasses(code)) {
    if (item.path === item.name) continue;
    const escaped = item.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    type = type.replace(new RegExp(`(?<![\\w$.])${escaped}(?![\\w$])`, 'g'), item.path);
  }
  return type;
}

function javaDeclarationStart(code: string, item: JavaClassInfo): number {
  const lineStart = code.lastIndexOf('\n', item.start - 1) + 1;
  const prefix = code.slice(lineStart, item.start);
  if (
    !/^[ \t]*(?:(?:public|protected|private|static|final|abstract|strictfp|sealed|non-sealed)[ \t]+)*$/.test(
      prefix,
    )
  ) {
    return item.start;
  }
  let start = lineStart;
  while (start > 0) {
    const previousEnd = start - 1;
    const previousStart = code.lastIndexOf('\n', previousEnd - 1) + 1;
    if (!code.slice(previousStart, previousEnd).trim().startsWith('@')) break;
    start = previousStart;
  }
  return start;
}

/** Put a declared Main before helper classes for runners that launch the first class in a file. */
export function javaMainFirstSource(code: string): string {
  const topLevel = javaClasses(code).filter((item) => !item.path.includes('.'));
  const main = topLevel.find((item) => item.name === 'Main');
  const first = topLevel[0];
  if (!main || !first || main === first) return code;

  const mainStart = javaDeclarationStart(code, main);
  const insertion = javaDeclarationStart(code, first);
  if (mainStart <= insertion) return code;
  let mainEnd = main.end + 1;
  while (mainEnd < code.length && /\s/.test(code[mainEnd] ?? '')) mainEnd += 1;
  const declaration = code.slice(mainStart, main.end + 1).trim();
  const remaining = code.slice(0, mainStart) + code.slice(mainEnd);
  return `${remaining.slice(0, insertion)}${declaration}\n\n${remaining.slice(insertion)}`;
}

function javaClassForType(code: string, rawType: string): JavaClassInfo | undefined {
  const type = rawType.replace(/.*\./, '').replace(/<.*$/, '').replace(/\[\]$/, '').trim();
  return javaClasses(code).find((item) => item.name === type);
}

function javaClassBody(code: string, rawType: string): string {
  const item = javaClassForType(code, rawType);
  return item ? code.slice(item.bodyStart + 1, item.end) : '';
}

/** Words that open a statement: `} else if (x) {` must never read as a method `if`. */
const JAVA_STATEMENT_WORDS = new Set([
  'assert',
  'case',
  'catch',
  'do',
  'else',
  'for',
  'if',
  'new',
  'return',
  'switch',
  'synchronized',
  'throw',
  'try',
  'while',
]);

const JAVA_TYPE_KEYWORDS = new Set(['record', 'class', 'interface', 'enum']);

function javaCallables(code: string): JavaCallable[] {
  const classes = javaClasses(code);
  const outerOwner =
    classes.find((item) => item.path === 'Solution')?.path ?? classes[0]?.path ?? 'Solution';
  const callables: JavaCallable[] = [];
  const pattern =
    /(?:(public|protected|private)\s+)?(?:(static)\s+)?(?:final\s+)?([A-Za-z_$][\w$<>\[\], ?.]*?)\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*(?:throws\s+[^\{]+)?\{/g;
  for (const match of code.matchAll(pattern)) {
    const name = match[4] ?? '';
    const position = match.index ?? 0;
    const owner =
      classes
        .filter((item) => item.bodyStart < position && item.end > position)
        .sort((a, b) => b.start - a.start)[0]?.path ?? outerOwner;
    if (!name || name === owner.split('.').pop()) continue;
    const returnWords = (match[3] ?? '').trim().split(/\s+/);
    if (JAVA_STATEMENT_WORDS.has(name) || JAVA_STATEMENT_WORDS.has(returnWords.at(-1) ?? '')) {
      continue;
    }
    // `record Pair(int a, int b) {` is a type header, not a method returning
    // "record": picking it made the harness call new Solution().Pair(...).
    if (JAVA_TYPE_KEYWORDS.has(returnWords.at(-1) ?? '')) continue;
    const params: string[] = [];
    const paramTypes: string[] = [];
    for (const [index, rawParam] of splitTopLevel(match[5] ?? '').entries()) {
      const cleaned = rawParam
        .replace(/@[A-Za-z_$][\w$]*(?:\([^)]*\))?\s*/g, '')
        .replace(/^final\s+/, '')
        .trim();
      const tokens = cleaned.split(/\s+/).filter(Boolean);
      const rawName = tokens.pop() ?? `arg${index}`;
      const arraySuffix = rawName.endsWith('[]') ? '[]' : '';
      params.push(rawName.replace(/\[\]$/, ''));
      paramTypes.push(`${tokens.join(' ')}${arraySuffix}`.trim());
    }
    callables.push({
      name,
      params,
      paramTypes,
      returnType: (match[3] ?? '').trim(),
      owner,
      static: match[2] === 'static',
      visibility: match[1] ?? '',
    });
  }
  return callables;
}

function javaHelperSuffix(rawType: string): string {
  return rawType.replace(/.*\./, '').replace(/[^A-Za-z0-9_$]/g, '');
}

function javaParameterParts(raw: string): { name: string; type: string } {
  const cleaned = raw
    .replace(/@[A-Za-z_$][\w$]*(?:\([^)]*\))?\s*/g, '')
    .replace(/^final\s+/, '')
    .trim();
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const rawName = tokens.pop() ?? 'arg';
  const arraySuffix = rawName.endsWith('[]') ? '[]' : '';
  return { name: rawName.replace(/\[\]$/, ''), type: `${tokens.join(' ')}${arraySuffix}`.trim() };
}

function javaRecordComponents(
  code: string,
  item: JavaClassInfo,
): Array<{ name: string; type: string }> | null {
  const header = code.slice(item.start, item.bodyStart);
  if (!/\brecord\b/.test(header)) return null;
  const match = header.match(/\(([^)]*)\)\s*$/);
  if (!match) return null;
  return splitTopLevel(match[1] ?? '')
    .filter(Boolean)
    .map(javaParameterParts);
}

function javaConstructors(
  code: string,
  rawType: string,
): Array<Array<{ name: string; type: string }>> {
  const item = javaClassForType(code, rawType);
  if (!item) return [];
  const body = javaClassBody(code, rawType);
  const pattern = new RegExp(
    `(?:public|protected|private)?\\s*${item.name}\\s*\\(([^)]*)\\)\\s*(?:throws\\s+[^{]+)?\\{`,
    'g',
  );
  const constructors = [...body.matchAll(pattern)].map((match) =>
    splitTopLevel(match[1] ?? '')
      .filter(Boolean)
      .map(javaParameterParts),
  );
  if (constructors.length) return constructors;
  const recordComponents = javaRecordComponents(code, item);
  return recordComponents ? [recordComponents] : [];
}

function javaNodeValueField(code: string, rawType: string): string | null {
  const body = javaClassBody(code, rawType);
  return (
    body.match(
      /\b(?:public\s+|private\s+|protected\s+)?(?:int|long|Integer|Long)\s+(val|value)\b/,
    )?.[1] ?? null
  );
}

function javaNodeCreation(code: string, rawType: string, value: string): string {
  const nodeClass = javaClassForType(code, rawType);
  const qualified = nodeClass?.path ?? rawType;
  if (!nodeClass && rawType.trim() === 'ListNode') return `new ListNode(${value})`;
  const constructor = javaConstructors(code, rawType)
    .filter((params) => params.length > 0)
    .sort((a, b) => a.length - b.length)[0];
  if (!constructor) return `new ${qualified}()`;
  const args = constructor.map((param, index) =>
    index === 0 ? value : javaLiteral(undefined, param.type, code),
  );
  return `new ${qualified}(${args.join(', ')})`;
}

function javaNodeInitialize(
  code: string,
  rawType: string,
  target: string,
  valueExpr: string,
): string[] {
  if (rawType === 'TreeNode' && !/class\s+TreeNode\b/.test(code)) {
    return [`${target} = new TreeNode(${valueExpr});`];
  }
  const create = javaNodeCreation(code, rawType, valueExpr);
  const hasValueCtor = javaConstructors(code, rawType).some((params) => params.length > 0);
  const field = javaNodeValueField(code, rawType);
  if (hasValueCtor || !field) return [`${target} = ${create};`];
  return [`${target} = ${create};`, `${target}.${field} = ${valueExpr};`];
}

function javaLiteral(value: unknown, rawType: string, code = ''): string {
  const type = rawType.trim().replace(/^final\s+/, '');
  if (value == null) {
    if (type === 'boolean') return 'false';
    if (type === 'char') return `'\\0'`;
    if (/^(?:byte|short|int|long|float|double)$/.test(type)) return '0';
    return 'null';
  }
  if (type === 'String' || type === 'java.lang.String') return JSON.stringify(String(value));
  if (type === 'Path' || type === 'java.nio.file.Path') {
    return `java.nio.file.Paths.get(${JSON.stringify(String(value))})`;
  }
  if (type === 'char' || type === 'Character') {
    const char = String(value)[0] ?? '\0';
    return `'${char.replaceAll("'", "\\'")}'`;
  }
  if ((type === 'char[]' || type === 'Character[]') && typeof value === 'string') {
    return `new char[]{${[...value].map((char) => `'${char.replaceAll("'", "\\'")}'`).join(', ')}}`;
  }
  if (
    (type === 'char[][]' || type === 'Character[][]') &&
    Array.isArray(value) &&
    value.every((entry) => typeof entry === 'string')
  ) {
    return `new char[][]{${value.map((row) => javaLiteral(row, 'char[]', code)).join(', ')}}`;
  }
  if (type === 'boolean' || type === 'Boolean') return value ? 'true' : 'false';
  if (type === 'byte' || type === 'Byte') {
    if (typeof value === 'string' && value.length === 1) {
      return `((byte)'${value.replaceAll("'", "\\'")}')`;
    }
    const numeric = Number(value);
    return `(byte)${Number.isFinite(numeric) ? String(numeric) : '0'}`;
  }
  if (/^(?:short|int|Integer|long|Long|float|Float|double|Double)$/.test(type)) {
    const suffix = /^(?:long|Long)$/.test(type) ? 'L' : /^(?:float|Float)$/.test(type) ? 'f' : '';
    return `${Number.isFinite(Number(value)) ? String(value) : '0'}${suffix}`;
  }
  const baseType = type.replace(/.*\./, '');
  const classBody = javaClassBody(code, baseType);
  if (
    Array.isArray(value) &&
    (baseType === 'TreeNode' ||
      /\b(?:TreeNode|Node)\s+(?:left|right)\b|\b(?:left|right)\s*[,;]/.test(classBody))
  ) {
    return `__runnerTree${javaHelperSuffix(baseType)}(${javaLiteral(value, 'Integer[]', code)})`;
  }
  if (
    Array.isArray(value) &&
    (baseType === 'ListNode' ||
      baseType === 'RandomNode' ||
      baseType === 'DLLNode' ||
      /\b\w+\s+next\b/.test(classBody))
  ) {
    return `__runnerList${javaHelperSuffix(baseType)}(${javaLiteral(value, 'int[]', code)})`;
  }
  if (type.endsWith('[]')) {
    const inner = type.slice(0, -2).trim() || 'Object';
    if ((inner === 'byte' || inner === 'Byte') && typeof value === 'string') {
      return `new byte[]{${[...value]
        .map((char) => `((byte)'${char.replaceAll("'", "\\'")}')`)
        .join(', ')}}`;
    }
    const values = Array.isArray(value)
      ? value
      : value != null && typeof value === 'object'
        ? Object.values(value as Record<string, unknown>)
        : [value];
    if (
      (inner === 'byte[]' || inner === 'Byte[]') &&
      Array.isArray(value) &&
      value.every((entry) => typeof entry === 'string')
    ) {
      return `new byte[][]{${value.map((row) => javaLiteral(row, 'byte[]', code)).join(', ')}}`;
    }
    const qualified = javaClassForType(code, inner)?.path ?? inner;
    return `new ${qualified}[]{${values.map((entry) => javaLiteral(entry, inner, code)).join(', ')}}`;
  }
  const listMatch = type.match(/(?:java\.util\.)?(?:List|Collection)<(.+)>/);
  if (listMatch) {
    const inner = listMatch[1]?.trim() || 'Object';
    const values = Array.isArray(value) ? value : [value];
    // Thousands of nested generic calls can exhaust javac's compile budget.
    if (
      /^(?:java\.util\.)?List<(?:java\.lang\.)?Integer>$/.test(inner) &&
      values.length >= 128 &&
      values.every(
        (row) => Array.isArray(row) && row.every((n) => Number.isInteger(n) && (n | 0) === n),
      )
    ) {
      const packed = values.map((row) => row.join(',')).join(';');
      if (packed.length < 65_535) {
        return `java.util.Arrays.stream(${JSON.stringify(packed)}.split(";", -1)).map(__runnerRow -> __runnerRow.isEmpty() ? java.util.Arrays.<Integer>asList() : java.util.Arrays.asList(java.util.Arrays.stream(__runnerRow.split(",")).map(Integer::valueOf).toArray(Integer[]::new))).collect(java.util.stream.Collectors.toList())`;
      }
    }
    return `java.util.Arrays.asList(${values.map((entry) => javaLiteral(entry, inner, code)).join(', ')})`;
  }
  const mapMatch = type.match(/(?:java\.util\.)?Map<([^,]+),\s*(.+)>/);
  if (mapMatch && (Array.isArray(value) || typeof value === 'object')) {
    const keyType = mapMatch[1]?.trim() ?? 'Object';
    const valueType = mapMatch[2]?.trim() ?? 'Object';
    const qualifiedKey = javaClassForType(code, keyType)?.path ?? keyType;
    const qualifiedValue = javaClassForType(code, valueType)?.path ?? valueType;
    const entries = Array.isArray(value)
      ? value.every(
          (entry) =>
            entry != null &&
            typeof entry === 'object' &&
            !Array.isArray(entry) &&
            ('id' in (entry as object) || 'key' in (entry as object)),
        )
        ? value.map((entry) => {
            const item = entry as Record<string, unknown>;
            return [item.id ?? item.key, item.name ?? item.value ?? item.label ?? item] as const;
          })
        : value.filter(Array.isArray).map((entry) => [entry[0], entry[1]] as const)
      : Object.entries(value as Record<string, unknown>);
    return `new java.util.LinkedHashMap<${qualifiedKey}, ${qualifiedValue}>() {{ ${entries.map(([key, entry]) => `put(${javaLiteral(key, keyType, code)}, ${javaLiteral(entry, valueType, code)});`).join(' ')} }}`;
  }
  const classInfo = javaClassForType(code, type);
  if (classInfo) {
    if (classInfo.name === 'NestedInteger') {
      if (Array.isArray(value)) {
        return `new ${classInfo.path}(false, 0, java.util.Arrays.asList(${value.map((entry) => javaLiteral(entry, classInfo.name, code)).join(', ')}))`;
      }
      return `new ${classInfo.path}(true, ${Number(value) || 0}, new java.util.ArrayList<>())`;
    }
    const constructors = javaConstructors(code, type);
    const record =
      value != null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
    const candidates = constructors
      .map((params) => ({
        params,
        score: params.reduce(
          (score, param) =>
            score +
            (record &&
            Object.keys(record).some((key) => key.toLowerCase() === param.name.toLowerCase())
              ? 2
              : 0),
          0,
        ),
      }))
      .sort((a, b) => b.score - a.score || a.params.length - b.params.length);
    let selected = candidates[0]?.params ?? [];
    if (Array.isArray(value)) {
      const singleComposite = candidates.find(
        (candidate) =>
          candidate.params.length === 1 &&
          /\[\]|(?:List|Collection)</.test(candidate.params[0]?.type ?? ''),
      );
      if (singleComposite) selected = singleComposite.params;
      else {
        selected =
          candidates
            .filter((candidate) => candidate.params.length <= value.length)
            .sort((a, b) => b.params.length - a.params.length)[0]?.params ?? selected;
      }
    }
    const constructorArgs = selected.map((param, index) => {
      const exact = record
        ? Object.entries(record).find(
            ([key]) => key.toLowerCase() === param.name.toLowerCase(),
          )?.[1]
        : undefined;
      const paramValue =
        exact ??
        (Array.isArray(value) && selected.length === 1
          ? value
          : Array.isArray(value)
            ? value[index]
            : undefined);
      return javaLiteral(paramValue, param.type, code);
    });
    return `new ${classInfo.path}(${constructorArgs.join(', ')})`;
  }
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return 'null';
}

/**
 * Java source for the harness printer, shared by both program shapes so the two
 * copies cannot drift. Strings and chars go through a real JSON escaper: emitting
 * `"` + value + `"` produced invalid JSON for any result containing a quote,
 * backslash, newline, tab, or control character, and the judge then failed correct
 * solutions. Maps print as JSON objects instead of Java's `{a=1}` toString form.
 */
const JAVA_FORMAT_HELPERS = [
  'static String __runnerEscape(String text) {',
  '    StringBuilder out = new StringBuilder("\\"");',
  '    for (int index = 0; index < text.length(); index++) {',
  '      char item = text.charAt(index);',
  "      if (item == '\"' || item == '\\\\') out.append('\\\\').append(item);",
  '      else if (item == \'\\n\') out.append("\\\\n");',
  '      else if (item == \'\\r\') out.append("\\\\r");',
  '      else if (item == \'\\t\') out.append("\\\\t");',
  '      else if (item == \'\\b\') out.append("\\\\b");',
  '      else if (item == \'\\f\') out.append("\\\\f");',
  // javac expands \\uXXXX before lexing even inside literals, so the backslash and
  // the `u` have to be appended separately or the harness fails to compile.
  '      else if (item < 0x20) out.append("\\\\").append(String.format("u%04x", (int) item));',
  '      else out.append(item);',
  '    }',
  "    return out.append('\"').toString();",
  '  }',
  '  static final String[] __runnerNodeAttrs = {"val", "label", "next", "prev", "left", "right", "parent", "child", "children", "random", "neighbors"};',
  '  static final String[] __runnerNodeKeys = {"Val", "Label", "Next", "Prev", "Left", "Right", "Parent", "Child", "Children", "Random", "Neighbors"};',
  '  static java.lang.reflect.Field __runnerNodeField(Object value, String name, String key) {',
  '    for (Class<?> type = value.getClass(); type != null && type != Object.class; type = type.getSuperclass()) {',
  '      for (String candidate : new String[]{name, key}) {',
  '        try { java.lang.reflect.Field field = type.getDeclaredField(candidate); field.setAccessible(true); return field; } catch (ReflectiveOperationException ignored) {}',
  '      }',
  '    }',
  '    return null;',
  '  }',
  '  static boolean __runnerIsNode(Object value) {',
  '    if (value == null || !value.getClass().getSimpleName().endsWith("Node")) return false;',
  '    return __runnerNodeField(value, "val", "Val") != null || __runnerNodeField(value, "label", "Label") != null;',
  '  }',
  '  static java.util.List<java.lang.reflect.Field> __runnerPojoFields(Object value) {',
  '    java.util.ArrayList<java.lang.reflect.Field> fields = new java.util.ArrayList<java.lang.reflect.Field>();',
  '    Package owner = value.getClass().getPackage(); String packageName = owner == null ? "" : owner.getName();',
  '    if (packageName.startsWith("java.")) return fields;',
  '    for (Class<?> type = value.getClass(); type != null && type != Object.class; type = type.getSuperclass()) {',
  '      for (java.lang.reflect.Field field : type.getDeclaredFields()) {',
  '        if (java.lang.reflect.Modifier.isStatic(field.getModifiers()) || field.isSynthetic()) continue;',
  '        field.setAccessible(true); fields.add(field);',
  '      }',
  '    }',
  '    return fields;',
  '  }',
  '  static String __runnerPojoKey(String name) {',
  '    if ("id".equals(name)) return "ID";',
  '    return name.isEmpty() ? name : Character.toUpperCase(name.charAt(0)) + name.substring(1);',
  '  }',
  '  static String __runnerFormat(Object value) {',
  '    try { return __runnerFormatPlain(value, new java.util.IdentityHashMap<Object, Boolean>()); }',
  '    catch (IllegalStateException cycle) { return __runnerFormatPlain(__runnerCyclicEncode(value), new java.util.IdentityHashMap<Object, Boolean>()); }',
  '  }',
  '  static void __runnerEnter(Object value, java.util.IdentityHashMap<Object, Boolean> path) {',
  '    if (path.put(value, Boolean.TRUE) != null) throw new IllegalStateException("cycle in result structure");',
  '  }',
  '  static String __runnerFormatPlain(Object value, java.util.IdentityHashMap<Object, Boolean> path) {',
  '    if (value == null) return "null";',
  '    if (value instanceof String || value instanceof Character) return __runnerEscape(String.valueOf(value));',
  '    if (value instanceof java.nio.file.Path) return __runnerEscape(value.toString().replace("\\\\", "/"));',
  '    if (value instanceof byte[]) return __runnerEscape(new String((byte[]) value, java.nio.charset.StandardCharsets.UTF_8));',
  '    if (value.getClass().isArray()) {',
  '      __runnerEnter(value, path);',
  '      try {',
  '        int length = java.lang.reflect.Array.getLength(value); StringBuilder out = new StringBuilder("[");',
  '        for (int i = 0; i < length; i++) { if (i > 0) out.append(","); out.append(__runnerFormatPlain(java.lang.reflect.Array.get(value, i), path)); }',
  '        return out.append("]").toString();',
  '      } finally { path.remove(value); }',
  '    }',
  '    if (value instanceof java.util.Map<?, ?>) {',
  '      __runnerEnter(value, path);',
  '      try {',
  '        for (Object key : ((java.util.Map<?, ?>) value).keySet()) {',
  '          if (key != null && !(key instanceof String) && !(key instanceof Number) && !(key instanceof Boolean) && !(key instanceof Character) && !__runnerPojoFields(key).isEmpty()) return "{}";',
  '        }',
  '        StringBuilder out = new StringBuilder("{"); boolean first = true;',
  '        for (java.util.Map.Entry<?, ?> entry : ((java.util.Map<?, ?>) value).entrySet()) { if (!first) out.append(","); out.append(__runnerEscape(String.valueOf(entry.getKey()))).append(":").append(__runnerFormatPlain(entry.getValue(), path)); first = false; }',
  '        return out.append("}").toString();',
  '      } finally { path.remove(value); }',
  '    }',
  '    if (value instanceof Iterable<?>) {',
  '      __runnerEnter(value, path);',
  '      try {',
  '        StringBuilder out = new StringBuilder("["); boolean first = true;',
  '        for (Object item : (Iterable<?>) value) { if (!first) out.append(","); out.append(__runnerFormatPlain(item, path)); first = false; }',
  '        return out.append("]").toString();',
  '      } finally { path.remove(value); }',
  '    }',
  '    if (__runnerIsNode(value)) {',
  '      __runnerEnter(value, path);',
  '      try {',
  '        StringBuilder out = new StringBuilder("{"); boolean first = true;',
  '        for (int index = 0; index < __runnerNodeAttrs.length; index++) {',
  '          java.lang.reflect.Field field = __runnerNodeField(value, __runnerNodeAttrs[index], __runnerNodeKeys[index]); if (field == null) continue;',
  '          Object encoded; try { encoded = field.get(value); } catch (IllegalAccessException error) { encoded = null; }',
  '          if (("Children".equals(__runnerNodeKeys[index]) || "Neighbors".equals(__runnerNodeKeys[index])) && encoded instanceof java.util.Collection<?> && ((java.util.Collection<?>) encoded).isEmpty()) encoded = null;',
  '          if (!first) out.append(","); out.append(__runnerEscape(__runnerNodeKeys[index])).append(":");',
  '          out.append(__runnerFormatPlain(encoded, path)); first = false;',
  '        }',
  '        return out.append("}").toString();',
  '      } finally { path.remove(value); }',
  '    }',
  '    java.util.List<java.lang.reflect.Field> pojoFields = __runnerPojoFields(value);',
  '    if (!pojoFields.isEmpty()) {',
  '      __runnerEnter(value, path);',
  '      try {',
  '        StringBuilder out = new StringBuilder("{"); boolean first = true;',
  '        for (java.lang.reflect.Field field : pojoFields) {',
  '          if (!first) out.append(","); out.append(__runnerEscape(__runnerPojoKey(field.getName()))).append(":");',
  '          try { out.append(__runnerFormatPlain(field.get(value), path)); } catch (IllegalAccessException error) { out.append("null"); } first = false;',
  '        }',
  '        return out.append("}").toString();',
  '      } finally { path.remove(value); }',
  '    }',
  '    return String.valueOf(value);',
  '  }',
  '  static Object __runnerCyclicEncode(Object value) {',
  '    java.util.ArrayList<Object> nodes = new java.util.ArrayList<Object>();',
  '    Object encoded = __runnerCyclicWalk(value, new java.util.IdentityHashMap<Object, Integer>(), nodes);',
  '    if (nodes.isEmpty()) return encoded;',
  '    java.util.LinkedHashMap<String, Object> out = new java.util.LinkedHashMap<String, Object>(); out.put("__cyclic", nodes); out.put("value", encoded); return out;',
  '  }',
  '  static Object __runnerCyclicWalk(Object value, java.util.IdentityHashMap<Object, Integer> ids, java.util.ArrayList<Object> nodes) {',
  '    if (value == null || value instanceof String || value instanceof Character || value instanceof Number || value instanceof Boolean) return value;',
  '    if (value instanceof byte[]) return new String((byte[]) value, java.nio.charset.StandardCharsets.UTF_8);',
  '    if (__runnerIsNode(value)) {',
  '      Integer prior = ids.get(value); if (prior != null) return prior;',
  '      int id = nodes.size(); ids.put(value, id); nodes.add(null); java.util.LinkedHashMap<String, Object> record = new java.util.LinkedHashMap<String, Object>();',
  '      for (int index = 0; index < __runnerNodeAttrs.length; index++) {',
  '        java.lang.reflect.Field field = __runnerNodeField(value, __runnerNodeAttrs[index], __runnerNodeKeys[index]); if (field == null) continue;',
  '        Object encoded = null; try { encoded = __runnerCyclicWalk(field.get(value), ids, nodes); } catch (IllegalAccessException ignored) {}',
  '        if (("Children".equals(__runnerNodeKeys[index]) || "Neighbors".equals(__runnerNodeKeys[index])) && encoded instanceof java.util.List<?> && ((java.util.List<?>) encoded).isEmpty()) encoded = null;',
  '        record.put(__runnerNodeKeys[index], encoded);',
  '      }',
  '      nodes.set(id, record); return id;',
  '    }',
  '    if (value.getClass().isArray()) {',
  '      int length = java.lang.reflect.Array.getLength(value); java.util.ArrayList<Object> out = new java.util.ArrayList<Object>(length);',
  '      for (int index = 0; index < length; index++) out.add(__runnerCyclicWalk(java.lang.reflect.Array.get(value, index), ids, nodes)); return out;',
  '    }',
  '    if (value instanceof Iterable<?>) {',
  '      java.util.ArrayList<Object> out = new java.util.ArrayList<Object>(); for (Object item : (Iterable<?>) value) out.add(__runnerCyclicWalk(item, ids, nodes)); return out;',
  '    }',
  '    if (value instanceof java.util.Map<?, ?>) {',
  '      java.util.LinkedHashMap<String, Object> out = new java.util.LinkedHashMap<String, Object>();',
  '      for (java.util.Map.Entry<?, ?> entry : ((java.util.Map<?, ?>) value).entrySet()) out.put(String.valueOf(entry.getKey()), __runnerCyclicWalk(entry.getValue(), ids, nodes)); return out;',
  '    }',
  '    return value;',
  '  }',
];

function javaCommonTypes(code: string): string {
  const types: string[] = [];
  if (/\bListNode\b/.test(code) && !/class\s+ListNode\b/.test(code)) {
    types.push(
      'class ListNode { int val; ListNode next; ListNode() {} ListNode(int val) { this.val = val; } }',
    );
  }
  if (/\bTreeNode\b/.test(code) && !/class\s+TreeNode\b/.test(code)) {
    types.push(
      'class TreeNode { int val; TreeNode left; TreeNode right; TreeNode(int val) { this.val = val; } }',
    );
  }
  return types.join('\n');
}

/** Keep imports legal while satisfying Java runners that execute the first declared class. */
function javaExecutableSource(body: string, harness: string): string {
  const importPattern = /^[ \t]*import[ \t]+(?:static[ \t]+)?[^;\n]+;[ \t]*(?:\/\/[^\n]*)?$/gm;
  const imports = [...body.matchAll(importPattern)].map((match) => match[0].trim());
  const declarations = body.replace(importPattern, '').trim();
  return `${[imports.join('\n'), harness, declarations, javaCommonTypes(declarations)]
    .filter(Boolean)
    .join('\n\n')}\n`;
}

/** Emit list/tree/nary/robot helpers referenced by rendered Java expressions. */
function javaStructureHelpers(
  body: string,
  expressions: readonly string[],
  options: { circularList?: boolean; outerOwner?: string } = {},
): string[] {
  const helpers: string[] = [];
  if (expressions.some((arg) => arg.startsWith('new __RunnerRobot('))) {
    const robotType =
      javaClassForType(body, 'Robot')?.path ?? `${options.outerOwner ?? 'Solution'}.Robot`;
    helpers.push(
      `static class __RunnerRobot implements ${robotType} {`,
      '    int[][] room; int row, col, direction;',
      '    __RunnerRobot(int[][] room, int row, int col) { this.room = room; this.row = row; this.col = col; }',
      '    public boolean move() { int[][] dirs = {{-1,0},{0,1},{1,0},{0,-1}}; int nr = row + dirs[direction][0], nc = col + dirs[direction][1]; if (nr < 0 || nr >= room.length || nc < 0 || nc >= room[nr].length || room[nr][nc] == 0) return false; row = nr; col = nc; return true; }',
      '    public void turnLeft() { direction = (direction + 3) % 4; }',
      '    public void turnRight() { direction = (direction + 1) % 4; }',
      '    public void clean() { room[row][col] = 2; }',
      '  }',
    );
  }
  const listTypes = [
    ...new Set(
      expressions.flatMap((arg) =>
        [
          ...arg.matchAll(/__runnerList([A-Za-z0-9_$]+)\(/g),
          ...arg.matchAll(/__runnerBuildChain([A-Za-z0-9_$]+)\(/g),
        ].map((match) => match[1] ?? 'ListNode'),
      ),
    ),
  ];
  listTypes.forEach((type) => {
    const qualified = javaClassForType(body, type)?.path ?? type;
    const classBody = javaClassBody(body, type);
    const withPrev = /\b\w+\s+prev\b/.test(classBody);
    const withRandom = /\b\w+\s+random\b/.test(classBody);
    const initRoot = javaNodeInitialize(body, type, 'node', 'values[i]');
    const suffix = javaHelperSuffix(type);
    helpers.push(
      `static ${qualified} __runnerList${suffix}(int[] values) { return __runnerList${suffix}(values, null, -1); }`,
      ...(withRandom
        ? [
            `static ${qualified} __runnerList${suffix}(int[] values, Integer[] random) { return __runnerList${suffix}(values, random, -1); }`,
          ]
        : [
            `static ${qualified} __runnerList${suffix}(int[] values, int loopAt) { return __runnerList${suffix}(values, null, loopAt); }`,
          ]),
      `static ${qualified} __runnerList${suffix}(int[] values, Integer[] random, int loopAt) {`,
      '    if (values.length == 0) return null;',
      `    ${qualified}[] nodes = new ${qualified}[values.length];`,
      `    for (int i = 0; i < values.length; i++) { int value = values[i]; ${qualified} node; ${initRoot.join(' ')} nodes[i] = node; if (i > 0) { nodes[i - 1].next = node;${withPrev ? ' node.prev = nodes[i - 1];' : ''} } }`,
      ...(withRandom
        ? [
            '    if (random != null) for (int i = 0; i < random.length && i < nodes.length; i++) if (random[i] != null && random[i] >= 0 && random[i] < nodes.length) nodes[i].random = nodes[random[i]];',
          ]
        : []),
      ...(options.circularList
        ? ['    if (loopAt < 0) nodes[nodes.length - 1].next = nodes[0];']
        : []),
      '    if (loopAt >= 0 && loopAt < nodes.length) nodes[nodes.length - 1].next = nodes[loopAt];',
      '    return nodes[0];',
      '  }',
      `static ${qualified} __runnerBuildChain${suffix}(int[] values, ${qualified} tail) {`,
      `    ${qualified} head = tail;`,
      `    for (int i = values.length - 1; i >= 0; i--) { int value = values[i]; ${qualified} node; ${initRoot.join(' ')} node.next = head;${withPrev ? ' if (head != null) head.prev = node;' : ''} head = node; }`,
      '    return head;',
      '  }',
    );
  });
  const graphTypes = [
    ...new Set(
      expressions.flatMap((arg) =>
        [...arg.matchAll(/__runnerBuildGraph([A-Za-z0-9_$]+)\(/g)].map(
          (match) => match[1] ?? 'GraphNode',
        ),
      ),
    ),
  ];
  graphTypes.forEach((type) => {
    const qualified = javaClassForType(body, type)?.path ?? type;
    const classBody = javaClassBody(body, type);
    const initNode = javaNodeInitialize(body, type, 'node', 'i');
    const needsLabelAssign =
      !javaConstructors(body, type).some((params) => params.length > 0) &&
      /\blabel\b/.test(classBody);
    helpers.push(
      `static ${qualified} __runnerBuildGraph${javaHelperSuffix(type)}(int[][] adj) {`,
      '    if (adj.length == 0) return null;',
      `    ${qualified}[] nodes = new ${qualified}[adj.length];`,
      `    for (int i = 0; i < adj.length; i++) { ${qualified} node; ${initNode.join(' ')}${needsLabelAssign ? ' node.label = i;' : ''} nodes[i] = node; if (nodes[i].neighbors == null) nodes[i].neighbors = new java.util.ArrayList<>(); }`,
      '    for (int i = 0; i < adj.length; i++) for (int neighbor : adj[i]) if (neighbor >= 0 && neighbor < nodes.length) nodes[i].neighbors.add(nodes[neighbor]);',
      '    return nodes[0];',
      '  }',
    );
  });
  const treeTypes = [
    ...new Set(
      expressions.flatMap((arg) =>
        [...arg.matchAll(/__runnerTree([A-Za-z0-9_$]+)\(/g)].map((match) => match[1] ?? 'TreeNode'),
      ),
    ),
  ];
  treeTypes.forEach((type) => {
    const qualified = javaClassForType(body, type)?.path ?? type;
    const withParent = /\b(?:TreeNode|Node)\s+parent\b/.test(javaClassBody(body, type));
    const initRoot = javaNodeInitialize(body, type, 'root', 'values[0]');
    const initChild = javaNodeInitialize(body, type, 'child', 'values[i]');
    helpers.push(
      `static ${qualified} __runnerTree${javaHelperSuffix(type)}(Integer[] values) {`,
      '    if (values.length == 0 || values[0] == null) return null;',
      `    ${qualified} root; ${initRoot.join(' ')} java.util.ArrayDeque<${qualified}> queue = new java.util.ArrayDeque<>(); queue.add(root);`,
      `    for (int i = 1; i < values.length && !queue.isEmpty();) { ${qualified} node = queue.remove();`,
      `      if (i < values.length && values[i] != null) { ${qualified} child; ${initChild.join(' ')} node.left = child;${withParent ? ' child.parent = node;' : ''} queue.add(child); } i++;`,
      `      if (i < values.length && values[i] != null) { ${qualified} child; ${initChild.join(' ')} node.right = child;${withParent ? ' child.parent = node;' : ''} queue.add(child); } i++;`,
      '    } return root;',
      '  }',
    );
  });
  if (
    expressions.some(
      (arg) =>
        arg.includes('__runnerNaryNaryNode(') ||
        arg.includes('__runnerNaryValuesNaryNode(') ||
        arg.includes('__runnerFindNaryNaryNode('),
    )
  ) {
    const qualified =
      javaClassForType(body, 'NaryNode')?.path ?? `${options.outerOwner ?? 'Solution'}.NaryNode`;
    const naryCtors = javaConstructors(body, 'NaryNode');
    const twoArg = naryCtors.some((params) => params.length >= 2);
    const oneArg = naryCtors.some((params) => params.length === 1);
    const field = javaNodeValueField(body, 'NaryNode') ?? 'val';
    const createNode = twoArg
      ? `new ${qualified}(labels[i], new java.util.ArrayList<>())`
      : oneArg
        ? `new ${qualified}(labels[i])`
        : `new ${qualified}()`;
    const createFromValue = twoArg
      ? `new ${qualified}(values[i], new java.util.ArrayList<>())`
      : oneArg
        ? `new ${qualified}(values[i])`
        : `new ${qualified}()`;
    helpers.push(
      `static ${qualified} __runnerNaryNaryNode(int[] labels, int[][] children) {`,
      `    if (labels.length == 0) return null; ${qualified}[] nodes = new ${qualified}[labels.length];`,
      `    for (int i = 0; i < labels.length; i++) { nodes[i] = ${createNode};${!twoArg && !oneArg ? ` nodes[i].${field} = labels[i];` : ''} if (nodes[i].children == null) nodes[i].children = new java.util.ArrayList<>(); }`,
      '    for (int i = 0; i < children.length && i < nodes.length; i++) for (int child : children[i]) if (child >= 0 && child < nodes.length) nodes[i].children.add(nodes[child]);',
      '    return nodes[0];',
      '  }',
      // Flat level-order samples (with null holes) use the same binary-heap child
      // wiring as Go's __runnerBuildNaryValues — not a compacted nodes/children map.
      `static ${qualified} __runnerNaryValuesNaryNode(Integer[] values) {`,
      '    if (values.length == 0 || values[0] == null) return null;',
      `    ${qualified}[] nodes = new ${qualified}[values.length];`,
      `    for (int i = 0; i < values.length; i++) if (values[i] != null) { nodes[i] = ${createFromValue};${!twoArg && !oneArg ? ` nodes[i].${field} = values[i];` : ''} if (nodes[i].children == null) nodes[i].children = new java.util.ArrayList<>(); }`,
      `    for (int i = 0; i < values.length; i++) { if (nodes[i] == null) continue; int left = 2 * i + 1, right = 2 * i + 2; if (left < values.length && nodes[left] != null) nodes[i].children.add(nodes[left]); if (right < values.length && nodes[right] != null) nodes[i].children.add(nodes[right]); }`,
      '    return nodes[0];',
      '  }',
      `static ${qualified} __runnerFindNaryNaryNode(${qualified} root, long target) {`,
      `    if (root == null) return null; java.util.ArrayDeque<${qualified}> queue = new java.util.ArrayDeque<>(); queue.add(root);`,
      `    while (!queue.isEmpty()) { ${qualified} node = queue.remove(); if ((long) node.${field} == target) return node; if (node.children != null) for (${qualified} child : node.children) if (child != null) queue.add(child); }`,
      '    return null;',
      '  }',
    );
  }
  const findTreeTypes = [
    ...new Set(
      expressions.flatMap((arg) =>
        [...arg.matchAll(/__runnerFindTree([A-Za-z0-9_$]+)\(/g)].map(
          (match) => match[1] ?? 'TreeNode',
        ),
      ),
    ),
  ];
  findTreeTypes.forEach((type) => {
    const qualified = javaClassForType(body, type)?.path ?? type;
    const field = javaNodeValueField(body, type) ?? 'val';
    helpers.push(
      `static ${qualified} __runnerFindTree${javaHelperSuffix(type)}(${qualified} root, long target) {`,
      `    java.util.ArrayList<${qualified}> pool = new java.util.ArrayList<>();`,
      `    java.util.ArrayDeque<${qualified}> queue = new java.util.ArrayDeque<>();`,
      '    if (root != null) queue.add(root);',
      `    while (!queue.isEmpty()) { ${qualified} node = queue.remove(); pool.add(node); if (node.left != null) queue.add(node.left); if (node.right != null) queue.add(node.right); }`,
      `    for (${qualified} node : pool) if ((long) node.${field} == target) return node;`,
      '    if (target >= 0 && target < pool.size()) return pool.get((int) target);',
      '    return pool.isEmpty() ? null : pool.get(0);',
      '  }',
    );
  });
  const buildTreeNodeTypes = [
    ...new Set(
      expressions.flatMap((arg) =>
        [...arg.matchAll(/__runnerBuildTreeNodes([A-Za-z0-9_$]+)\(/g)].map(
          (match) => match[1] ?? 'TreeNode',
        ),
      ),
    ),
  ];
  buildTreeNodeTypes.forEach((type) => {
    const qualified = javaClassForType(body, type)?.path ?? type;
    const initNode = javaNodeInitialize(body, type, 'node', 'values[i]');
    const withParent = /\b(?:TreeNode|Node)\s+parent\b/.test(javaClassBody(body, type));
    helpers.push(
      `static ${qualified}[] __runnerBuildTreeNodes${javaHelperSuffix(type)}(Integer[] values) {`,
      `    ${qualified}[] nodes = new ${qualified}[values.length];`,
      `    for (int i = 0; i < values.length; i++) { if (values[i] == null) continue; ${qualified} node; ${initNode.join(' ')} nodes[i] = node; }`,
      `    for (int i = 0, child = 1; i < child && child < values.length; i++) { if (nodes[i] == null) continue; int left = child++, right = child++; if (left < values.length && nodes[left] != null) { nodes[i].left = nodes[left];${withParent ? ' nodes[left].parent = nodes[i];' : ''} } if (right < values.length && nodes[right] != null) { nodes[i].right = nodes[right];${withParent ? ' nodes[right].parent = nodes[i];' : ''} } }`,
      '    return nodes;',
      '  }',
    );
  });
  return helpers;
}

function buildJavaOperationsProgram(
  body: string,
  input: unknown,
  candidates: JavaCallable[],
  outerOwner: string,
  slug?: string,
): RunnableProgramResult | null {
  const record = goInputRecord(input);
  const operations =
    synthesizedOps(slug, record) ??
    (Array.isArray(record.ops)
      ? record.ops
      : Array.isArray(record.operations)
        ? record.operations
        : null);
  if (!operations?.length) return null;
  const aliases: Record<string, readonly string[]> = {
    add: ['addContact'],
    m: ['union', 'merge'],
    q: ['sizeOf', 'size', 'find'],
    startswith: ['startsWith'],
  };
  const operationName = (operation: unknown) => {
    if (Array.isArray(operation)) return String(operation[0] ?? '');
    if (operation != null && typeof operation === 'object') {
      const item = operation as Record<string, unknown>;
      return String(item.kind ?? item.op ?? item.name ?? item.method ?? '');
    }
    return String(operation ?? '');
  };
  // Exact → alias → unambiguous prefix (enq → enqueue), matching Go/Python.
  const resolveMethod = (methods: JavaCallable[], wanted: string) => {
    if (!wanted) return undefined;
    const exact = methods.find((method) => normalizedOperationName(method.name) === wanted);
    if (exact) return exact;
    const alias = methods.find((method) =>
      aliases[wanted]?.some(
        (candidate) => normalizedOperationName(candidate) === normalizedOperationName(method.name),
      ),
    );
    if (alias) return alias;
    const prefixed = methods.filter(
      (method) =>
        !/^(?:sift|helper)/i.test(method.name) &&
        normalizedOperationName(method.name).startsWith(wanted),
    );
    return prefixed.length === 1 ? prefixed[0] : undefined;
  };
  const groups = new Map<string, JavaCallable[]>();
  candidates.forEach((candidate) => {
    if (candidate.visibility === 'private') return;
    groups.set(candidate.owner, [...(groups.get(candidate.owner) ?? []), candidate]);
  });
  const selected = [...groups.entries()]
    .map(([owner, methods]) => ({
      owner,
      methods,
      score: operations.filter(
        (operation) =>
          resolveMethod(methods, normalizedOperationName(operationName(operation))) !== undefined,
      ).length,
    }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(a.owner === outerOwner && outerOwner === 'Solution') -
          Number(b.owner === outerOwner && outerOwner === 'Solution'),
    )[0];
  if (!selected || selected.score === 0) return null;
  const constructor =
    javaConstructors(body, selected.owner).sort((a, b) => b.length - a.length)[0] ?? [];
  const constructorValues = inputArgs(
    input,
    constructor.map((param) => param.name),
  );
  const constructorArgs = constructor.map((param, index) =>
    javaLiteral(constructorValues[index], param.type, body),
  );
  const lines = [
    `    ${selected.owner} __runnerTarget = new ${selected.owner}(${constructorArgs.join(', ')});`,
    '    java.util.List<Object> __runnerOutputs = new java.util.ArrayList<>();',
  ];
  const callArgs: string[] = [];
  operations.forEach((operation) => {
    const wanted = normalizedOperationName(operationName(operation));
    const method = resolveMethod(selected.methods, wanted);
    if (!method) return;
    const values = Array.isArray(operation)
      ? operation.slice(1)
      : operation != null && typeof operation === 'object'
        ? inputArgs(operation, method.params)
        : [];
    const args = method.paramTypes.map((type, index) => javaLiteral(values[index], type, body));
    callArgs.push(...args);
    const call = `__runnerTarget.${method.name}(${args.join(', ')})`;
    // Match the Go ops convention (judge expectations): void methods run
    // without recording a null placeholder in the outputs list.
    lines.push(method.returnType === 'void' ? `    ${call};` : `    __runnerOutputs.add(${call});`);
  });
  lines.push('    System.out.println(__runnerFormat(__runnerOutputs));');
  const mainBody = lines.join('\n');
  if (/\bclass\s+Main\b/.test(body)) {
    return {
      ok: false,
      error: 'Java operations harness needs a free Main class name; rename class Main first.',
    };
  }
  const classHelpers = [
    ...JAVA_FORMAT_HELPERS,
    ...javaStructureHelpers(body, [...constructorArgs, ...callArgs], { outerOwner }),
  ];
  const harness = [
    'public class Main {',
    `  ${classHelpers.join('\n  ')}`,
    '  public static void main(String[] args) {',
    mainBody,
    '  }',
    '}',
  ].join('\n');
  return {
    ok: true,
    program: {
      source: javaExecutableSource(body, harness),
      harness,
      stdin: '',
      entrypoint: `${selected.owner} operations`,
    },
  };
}

interface JavaFileShape {
  kind: 'single' | 'entries' | 'tree';
  rootArg: string;
  setup: string[];
}

function javaFileShape(record: Record<string, unknown>): JavaFileShape | null {
  const single =
    typeof record.text === 'string'
      ? record.text
      : typeof record.content === 'string'
        ? record.content
        : null;
  if (single !== null) {
    return {
      kind: 'single',
      rootArg: '"__runner_input.txt"',
      setup: [
        `java.nio.file.Files.writeString(java.nio.file.Paths.get("__runner_input.txt"), ${JSON.stringify(single)});`,
      ],
    };
  }
  if (Array.isArray(record.entries) && record.entries.length > 0) {
    const setup: string[] = [];
    for (const entry of record.entries) {
      if (entry == null || typeof entry !== 'object') return null;
      const item = entry as Record<string, unknown>;
      const path = String(item.path ?? '');
      if (!path || path.startsWith('/') || path.includes('..')) return null;
      if (item.isDir) {
        setup.push(
          `java.nio.file.Files.createDirectories(java.nio.file.Paths.get(${JSON.stringify(path)}));`,
        );
      } else {
        const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
        if (parent) {
          setup.push(
            `java.nio.file.Files.createDirectories(java.nio.file.Paths.get(${JSON.stringify(parent)}));`,
          );
        }
        setup.push(
          `java.nio.file.Files.write(java.nio.file.Paths.get(${JSON.stringify(path)}), new byte[0]);`,
        );
        const size = Number(item.size) || 0;
        if (size > 0) {
          setup.push(
            `try (java.io.RandomAccessFile __runnerFile = new java.io.RandomAccessFile(${JSON.stringify(path)}, "rw")) { __runnerFile.setLength(${size}); }`,
          );
        }
      }
    }
    const first = record.entries[0] as Record<string, unknown>;
    const root = String(first.path ?? '').split('/')[0] ?? '';
    if (!root) return null;
    return { kind: 'entries', rootArg: JSON.stringify(root), setup };
  }
  const tree = record.root;
  if (tree != null && typeof tree === 'object' && !Array.isArray(tree)) {
    const node = tree as Record<string, unknown>;
    if (typeof node.name === 'string' && Array.isArray(node.children)) {
      const setup: string[] = [];
      const emit = (item: Record<string, unknown>, base: string): boolean => {
        const name = String(item.name ?? '');
        if (!name || name.includes('/') || name.includes('..')) return false;
        const path = base ? `${base}/${name}` : name;
        setup.push(
          `java.nio.file.Files.createDirectories(java.nio.file.Paths.get(${JSON.stringify(path)}));`,
        );
        for (const file of Array.isArray(item.files) ? item.files : []) {
          const fileName = String(file);
          if (!fileName || fileName.includes('/')) return false;
          setup.push(
            `java.nio.file.Files.writeString(java.nio.file.Paths.get(${JSON.stringify(`${path}/${fileName}`)}), "x");`,
          );
        }
        for (const child of Array.isArray(item.children) ? item.children : []) {
          if (child == null || typeof child !== 'object') return false;
          if (!emit(child as Record<string, unknown>, path)) return false;
        }
        return true;
      };
      if (!emit(node, '')) return null;
      return { kind: 'tree', rootArg: JSON.stringify(String(node.name)), setup };
    }
  }
  return null;
}

function javaPathExpression(rootArg: string, paramType: string): string {
  const type = paramType.trim();
  if (type === 'String' || type === 'java.lang.String') return rootArg;
  return `java.nio.file.Paths.get(${rootArg})`;
}

function buildJavaPairProgram(
  body: string,
  record: Record<string, unknown>,
): RunnableProgramResult | null {
  if (!Array.isArray(record.nums1) || !Array.isArray(record.nums2)) return null;
  const candidates = javaCallables(body);
  const method = candidates.find(
    (candidate) =>
      candidate.params.length === 1 &&
      candidate.returnType !== 'void' &&
      candidate.visibility !== 'private' &&
      (candidate.paramTypes[0]?.replace(/.*\./, '') ?? '') === candidate.owner.replace(/.*\./, ''),
  );
  if (!method) return null;
  const constructors = javaConstructors(body, method.owner);
  const constructor = constructors.find((params) => params.length === 1) ?? constructors[0];
  if (!constructor?.length) return null;
  const first = javaLiteral(record.nums1, constructor[0]!.type, body);
  const second = javaLiteral(record.nums2, constructor[0]!.type, body);
  const classHelpers = [
    ...JAVA_FORMAT_HELPERS,
    ...javaStructureHelpers(body, [first, second], { outerOwner: method.owner }),
  ];
  const harness = [
    'public class Main {',
    `  ${classHelpers.join('\n  ')}`,
    '  public static void main(String[] args) {',
    `    ${method.owner} __runnerFirst = new ${method.owner}(${first});`,
    `    ${method.owner} __runnerSecond = new ${method.owner}(${second});`,
    `    System.out.println(__runnerFormat(__runnerFirst.${method.name}(__runnerSecond)));`,
    '  }',
    '}',
  ].join('\n');
  return {
    ok: true,
    program: {
      source: javaExecutableSource(body, harness),
      harness,
      stdin: '',
      entrypoint: `${method.owner}.${method.name}`,
    },
  };
}

function buildJavaFileProgram(
  body: string,
  record: Record<string, unknown>,
  candidates: JavaCallable[],
  slug?: string,
): RunnableProgramResult | null {
  // Only solutions that really touch the filesystem: `text`/`content` also
  // appear on ordinary string problems and must not be hijacked into paths.
  if (!/\b(?:Files|Paths|Path|FileReader|FileInputStream|RandomAccessFile)\b/.test(body)) {
    return null;
  }
  const shape = javaFileShape(record);
  if (!shape) return null;
  if (/\bclass\s+Main\b/.test(body)) {
    return {
      ok: false,
      error: 'Java file harness needs a free Main class name; rename class Main first.',
    };
  }

  const iteratorOwner = candidates.find(
    (method) =>
      normalizedOperationName(method.name) === 'hasnext' &&
      candidates.some(
        (other) => other.owner === method.owner && normalizedOperationName(other.name) === 'next',
      ),
  )?.owner;
  const iteratorConstructor = iteratorOwner
    ? javaConstructors(body, iteratorOwner).sort((a, b) => b.length - a.length)[0]
    : undefined;
  const lines = [...shape.setup.map((line) => `    ${line}`)];
  let entrypoint = 'file sample';

  if (shape.kind === 'single' && iteratorOwner && iteratorConstructor) {
    const hasNext = candidates.find(
      (method) =>
        method.owner === iteratorOwner && normalizedOperationName(method.name) === 'hasnext',
    )!;
    const next = candidates.find(
      (method) => method.owner === iteratorOwner && normalizedOperationName(method.name) === 'next',
    )!;
    const ctorType = iteratorConstructor[0]?.type ?? 'Path';
    lines.push(
      `    ${iteratorOwner} __runnerIt = new ${iteratorOwner}(${javaPathExpression(shape.rootArg, ctorType)});`,
      '    java.util.List<Object> __runnerOuts = new java.util.ArrayList<>();',
      `    while (__runnerIt.${hasNext.name}()) __runnerOuts.add(__runnerIt.${next.name}());`,
      '    System.out.println(__runnerFormat(__runnerOuts));',
    );
    entrypoint = `${iteratorOwner} file iterator`;
  } else {
    const pathParam = (type: string) =>
      /^(?:Path|java\.nio\.file\.Path|String|java\.lang\.String)$/.test(type.trim());
    const entry =
      [...candidates]
        .filter(
          (callable) =>
            callable.params.length === 1 &&
            pathParam(callable.paramTypes[0] ?? '') &&
            callable.visibility !== 'private' &&
            callable.name !== 'main',
        )
        .sort(
          (a, b) =>
            explicitSlugCallableScore(b.name, slug) - explicitSlugCallableScore(a.name, slug) ||
            slugAffinity(b.name, slug) - slugAffinity(a.name, slug),
        )[0] ?? null;
    if (!entry) return null;
    const arg = javaPathExpression(shape.rootArg, entry.paramTypes[0] ?? 'Path');
    const call = entry.static
      ? `${entry.owner}.${entry.name}(${arg})`
      : `new ${entry.owner}().${entry.name}(${arg})`;
    if (entry.returnType === 'void') {
      lines.push(`    ${call};`);
      if (shape.kind === 'single') {
        lines.push(
          `    System.out.println(__runnerFormat(java.nio.file.Files.readString(java.nio.file.Paths.get(${shape.rootArg}))));`,
        );
      } else {
        lines.push(
          '    System.out.println(__runnerFormat(__runnerListTree(java.nio.file.Paths.get(' +
            shape.rootArg +
            '))));',
        );
      }
    } else {
      lines.push(`    System.out.println(__runnerFormat(${call}));`);
    }
    entrypoint = entry.name;
  }

  const classHelpers = [...JAVA_FORMAT_HELPERS];
  if (shape.kind !== 'single' && lines.some((line) => line.includes('__runnerListTree('))) {
    classHelpers.push(
      'static java.util.List<String> __runnerListTree(java.nio.file.Path root) throws java.io.IOException {',
      '    java.util.ArrayList<String> out = new java.util.ArrayList<>();',
      '    if (!java.nio.file.Files.isDirectory(root)) return out;',
      '    try (var walk = java.nio.file.Files.walk(root)) {',
      '      walk.sorted().forEach(path -> {',
      '        if (path.equals(root)) return;',
      '        String relative = root.relativize(path).toString().replace("\\\\", "/");',
      '        String prefixed = root.getFileName() + "/" + relative;',
      '        out.add(java.nio.file.Files.isDirectory(path) ? prefixed + "/" : prefixed);',
      '      });',
      '    }',
      '    return out;',
      '  }',
    );
  }
  const harness = [
    'public class Main {',
    `  ${classHelpers.join('\n  ')}`,
    '  public static void main(String[] args) throws Exception {',
    lines.join('\n'),
    '  }',
    '}',
  ].join('\n');
  return {
    ok: true,
    program: {
      source: javaExecutableSource(body, harness),
      harness,
      stdin: '',
      entrypoint,
    },
  };
}

/**
 * Reader/writer solver entry points (`solve...(Reader r, Writer w)` with
 * array-form ops): feed the shared stdin-style payload and print the writer's
 * contents as one JSON string, matching Go/Python byte for byte.
 */
function buildJavaIoSolverProgram(
  body: string,
  record: Record<string, unknown>,
  candidates: JavaCallable[],
): RunnableProgramResult | null {
  if (!Array.isArray(record.ops)) return null;
  const solver = candidates.find(
    (callable) =>
      callable.params.length === 2 &&
      /\bReader\b/.test(callable.paramTypes[0] ?? '') &&
      /\bWriter\b/.test(callable.paramTypes[1] ?? ''),
  );
  if (!solver) return null;
  const ownerCall = solver.static
    ? `${solver.owner}.${solver.name}`
    : `new ${solver.owner}().${solver.name}`;
  const harness = [
    'public class Main {',
    `  ${JAVA_FORMAT_HELPERS.join('\n  ')}`,
    '  public static void main(String[] args) throws Exception {',
    `    java.io.StringReader __runnerIn = new java.io.StringReader(${JSON.stringify(ioSolverPayload(record))});`,
    '    java.io.StringWriter __runnerOut = new java.io.StringWriter();',
    `    ${ownerCall}(__runnerIn, __runnerOut);`,
    '    System.out.println(__runnerFormat(__runnerOut.toString()));',
    '  }',
    '}',
  ].join('\n');
  return {
    ok: true,
    program: {
      source: javaExecutableSource(body, harness),
      harness,
      stdin: '',
      entrypoint: solver.name,
    },
  };
}

/**
 * read4-style adapters (`new Reader(read4) → read(buf, n)`): materialize the
 * sample's chunks as the underlying file and drive one read per requested length.
 */
function buildJavaRead4Program(
  body: string,
  record: Record<string, unknown>,
  slug?: string,
): RunnableProgramResult | null {
  if (!slug?.includes('read4')) return null;
  if (!Array.isArray(record.chunks) || !Array.isArray(record.reads)) return null;
  const classes = javaClasses(body);
  const readerOwner =
    classes.find((item) => item.name === 'Reader')?.path ??
    classes.find((item) => /Reader$/.test(item.name))?.path;
  if (!readerOwner) return null;
  const readMethod = javaCallables(body).find(
    (candidate) =>
      candidate.owner === readerOwner &&
      normalizedOperationName(candidate.name) === 'read' &&
      candidate.params.length === 2,
  );
  if (!readMethod) return null;
  const data = record.chunks.map(String).join('');
  const reads = record.reads.map(Number).filter(Number.isFinite);
  const harness = [
    'public class Main {',
    `  ${JAVA_FORMAT_HELPERS.join('\n  ')}`,
    '  public static void main(String[] args) {',
    `    final char[] __runnerData = ${JSON.stringify(data)}.toCharArray();`,
    '    final int[] __runnerPos = new int[]{0};',
    `    ${readerOwner}.Read4 __runnerRead4 = (char[] buffer) -> {`,
    '      int limit = Math.min(4, Math.min(buffer.length, __runnerData.length - __runnerPos[0]));',
    '      for (int i = 0; i < limit; i++) buffer[i] = __runnerData[__runnerPos[0] + i];',
    '      __runnerPos[0] += limit;',
    '      return limit;',
    '    };',
    `    ${readerOwner} __runnerReader = new ${readerOwner}(__runnerRead4);`,
    '    java.util.ArrayList<Object> __runnerOuts = new java.util.ArrayList<>();',
    `    for (int __runnerN : new int[]{${reads.join(', ')}}) {`,
    '      char[] __runnerBuf = new char[__runnerN];',
    `      int __runnerGot = __runnerReader.${readMethod.name}(__runnerBuf, __runnerN);`,
    '      __runnerOuts.add(java.util.Arrays.asList(__runnerGot, new String(__runnerBuf, 0, __runnerGot)));',
    '    }',
    '    System.out.println(__runnerFormat(__runnerOuts));',
    '  }',
    '}',
  ].join('\n');
  return {
    ok: true,
    program: {
      source: javaExecutableSource(body, harness),
      harness,
      stdin: '',
      entrypoint: `${readerOwner}.${readMethod.name}`,
    },
  };
}

export function buildJavaProgram(
  code: string,
  input: unknown,
  slug?: string,
): RunnableProgramResult {
  const body = code
    .replace(/^\s*package\s+[\w.]+\s*;\s*/m, '')
    // Main is the file's only public type, so every learner type loses the
    // modifier — enums, interfaces and records too, not just classes.
    .replace(
      /\bpublic\s+(?=(?:(?:final|abstract|static|sealed|non-sealed|strictfp)\s+)*(?:class|interface|enum|record)\b)/g,
      '',
    )
    .trim();
  const candidates = javaCallables(body);
  const outerOwner =
    javaClasses(body).find((item) => item.path === 'Solution')?.path ??
    javaClasses(body)[0]?.path ??
    'Solution';
  const hasMainClass = javaClasses(body).some((item) => item.path === 'Main');
  const fileProgram = buildJavaFileProgram(body, goInputRecord(input), candidates, slug);
  if (fileProgram) return fileProgram;
  const read4Program = buildJavaRead4Program(body, goInputRecord(input), slug);
  if (read4Program) return read4Program;
  const ioProgram = buildJavaIoSolverProgram(body, goInputRecord(input), candidates);
  if (ioProgram) return ioProgram;
  const pairProgram = buildJavaPairProgram(body, goInputRecord(input));
  if (pairProgram) return pairProgram;
  const operationsProgram = buildJavaOperationsProgram(body, input, candidates, outerOwner, slug);
  if (operationsProgram) return operationsProgram;
  const declaredMain = candidates.find(
    (callable) =>
      callable.owner === 'Main' &&
      callable.name === 'main' &&
      callable.static &&
      callable.returnType === 'void',
  );
  // User already defined class Main — don't wrap another public class Main.
  if (hasMainClass && declaredMain) {
    return {
      ok: true,
      program: {
        source: `${[javaMainFirstSource(body), javaCommonTypes(body)].filter(Boolean).join('\n\n')}\n`,
        harness: 'Your class Main is the entrypoint, so no hidden harness was added.',
        stdin: JSON.stringify(input),
        entrypoint: 'main',
      },
    };
  }
  if (hasMainClass) {
    return {
      ok: false,
      error: 'This Java solution already defines class Main; add a main method or rename it.',
    };
  }
  const existingMain = candidates.find(
    (callable) =>
      callable.owner === outerOwner &&
      callable.name === 'main' &&
      callable.static &&
      callable.returnType === 'void',
  );
  const skipNiladicEvaluate = (candidate: JavaCallable) => {
    // Expression-tree ports expose both buildTree(...) and evaluate(): the
    // entry point must be the builder; evaluate is applied to its return value.
    if (!/^evaluate$/i.test(candidate.name) || candidate.params.length !== 0) return false;
    return candidates.some(
      (other) =>
        other !== candidate &&
        other.visibility !== 'private' &&
        other.name !== 'main' &&
        other.returnType.replace(/.*\./, '').replace(/<.*>/, '').trim() ===
          candidate.owner.replace(/.*\./, ''),
    );
  };
  const callable = existingMain
    ? null
    : ([...candidates]
        .filter(
          (candidate) =>
            candidate.owner === outerOwner &&
            candidate.name !== 'main' &&
            candidate.visibility !== 'private' &&
            !skipNiladicEvaluate(candidate),
        )
        .sort(
          (a, b) =>
            callableScore(b, input) - callableScore(a, input) ||
            explicitSlugCallableScore(b.name, slug) - explicitSlugCallableScore(a.name, slug) ||
            slugAffinity(b.name, slug) - slugAffinity(a.name, slug),
        )[0] ??
      [...candidates]
        .filter(
          (candidate) =>
            candidate.name !== 'main' &&
            candidate.visibility !== 'private' &&
            !skipNiladicEvaluate(candidate),
        )
        .sort(
          (a, b) =>
            callableScore(b, input) - callableScore(a, input) ||
            explicitSlugCallableScore(b.name, slug) - explicitSlugCallableScore(a.name, slug) ||
            slugAffinity(b.name, slug) - slugAffinity(a.name, slug),
        )[0] ??
      null);
  if (!existingMain && !callable) {
    return { ok: false, error: 'No runnable Java method was found.' };
  }

  const activeCallable = callable ?? existingMain!;
  if (!existingMain) {
    const missingArgs = missingHarnessArgsError(activeCallable.params, input);
    if (missingArgs) return { ok: false, error: missingArgs };
  }
  const record = goInputRecord(input);
  const deleteNodeByIndex =
    !existingMain &&
    (slug === 'prep-linked-lists-delete-node' || slug === 'delete-node') &&
    activeCallable.returnType === 'void' &&
    activeCallable.params.length === 1 &&
    Array.isArray(record.list);
  const treeSelectorParams = existingMain
    ? []
    : activeCallable.params.flatMap((param, index) => {
        const name = param.toLowerCase();
        const type = (activeCallable.paramTypes[index] ?? '').replace(/.*\./, '');
        if (
          !/^(?:p|q|a|b|first|second)$/.test(name) ||
          !/^(?:TreeNode|Node)$/.test(type) ||
          !Array.isArray(record.tree)
        ) {
          return [];
        }
        return [{ name, type, index }];
      });
  const sharedTreeType = treeSelectorParams[0]?.type;
  const treeSelectorByIndex =
    slug === 'prep-trees-lowest-common-ancestor-of-a-binary-tree' ||
    slug === 'lowest-common-ancestor-of-a-binary-tree';
  const sharedTreeExpr =
    sharedTreeType && Array.isArray(record.tree) && !treeSelectorByIndex
      ? `__runnerTree${javaHelperSuffix(sharedTreeType)}(${javaLiteral(record.tree, 'Integer[]', body)})`
      : null;
  const treeLiteral =
    Array.isArray(record.tree) && sharedTreeType
      ? javaLiteral(record.tree, 'Integer[]', body)
      : null;
  const paramBaseTypes = existingMain
    ? []
    : activeCallable.paramTypes.map((type) => type.replace(/.*\./, '').replace(/\[\]$/, '').trim());
  const linkedType = paramBaseTypes.find((type) => {
    if (!type) return false;
    const classBody = javaClassBody(body, type);
    return (
      type === 'ListNode' ||
      type === 'RandomNode' ||
      type === 'DLLNode' ||
      (/\b\w+\s+next\b/.test(classBody) && !/\b(?:left|right)\b/.test(classBody))
    );
  });
  const graphType = paramBaseTypes.find((type) => /\bneighbors\b/i.test(javaClassBody(body, type)));
  const naryType = paramBaseTypes.includes('NaryNode') ? 'NaryNode' : undefined;
  const sharedSuffix =
    !!linkedType &&
    Array.isArray(record.prefixA) &&
    Array.isArray(record.prefixB) &&
    Array.isArray(record.shared);
  const linkedValues = Array.isArray(record.nodes)
    ? null
    : ((record.vals ?? record.values ?? record.list) as unknown[] | undefined);
  const loopAt =
    Number.isInteger(record.loopAt) &&
    Array.isArray(linkedValues) &&
    (record.loopAt as number) >= 0 &&
    (record.loopAt as number) < linkedValues.length
      ? (record.loopAt as number)
      : -1;
  const listNeedsSetup =
    !!linkedType &&
    !sharedSuffix &&
    (Array.isArray(record.nodes) || Array.isArray(record.random) || loopAt >= 0);
  const naryFromNodes = Array.isArray(record.nodes) ? record.nodes : null;
  const naryFromTree =
    !naryFromNodes && Array.isArray(record.tree) ? (record.tree as unknown[]) : null;
  const naryLabels = naryFromNodes
    ? naryFromNodes.flatMap((node, itemIndex) => {
        if (node == null) return [];
        if (node != null && typeof node === 'object') {
          const item = node as Record<string, unknown>;
          const value = Number(item.val ?? item.label);
          return [Number.isFinite(value) ? value : itemIndex + 1];
        }
        return [Number(node) || itemIndex + 1];
      })
    : null;
  const naryChildren = naryFromNodes
    ? (() => {
        const indexMap = new Map<number, number>();
        naryFromNodes.forEach((node, itemIndex) => {
          if (node != null) indexMap.set(itemIndex, indexMap.size);
        });
        return naryFromNodes.flatMap((node) => {
          if (node == null) return [];
          const raw =
            node != null && typeof node === 'object'
              ? (node as Record<string, unknown>).children
              : [];
          return [
            [
              ...(Array.isArray(raw) ? raw : [])
                .map(Number)
                .flatMap((child) => (indexMap.has(child) ? [indexMap.get(child)!] : [])),
            ],
          ];
        });
      })()
    : null;
  const sharedNaryExpr =
    naryType && naryLabels && naryChildren
      ? `__runnerNaryNaryNode(${javaLiteral(naryLabels, 'int[]', body)}, ${javaLiteral(naryChildren, 'int[][]', body)})`
      : naryType && naryFromTree
        ? `__runnerNaryValuesNaryNode(${javaLiteral(naryFromTree, 'Integer[]', body)})`
        : null;
  const structuralSetup: string[] = [];
  if (sharedSuffix && linkedType) {
    const qualified = javaClassForType(body, linkedType)?.path ?? linkedType;
    const suffix = javaHelperSuffix(linkedType);
    structuralSetup.push(
      `${qualified} __runnerSharedTail = __runnerBuildChain${suffix}(${javaLiteral(record.shared, 'int[]', body)}, null);`,
      `${qualified} __runnerHeadA = __runnerBuildChain${suffix}(${javaLiteral(record.prefixA, 'int[]', body)}, __runnerSharedTail);`,
      `${qualified} __runnerHeadB = __runnerBuildChain${suffix}(${javaLiteral(record.prefixB, 'int[]', body)}, __runnerSharedTail);`,
    );
  } else if (listNeedsSetup && linkedType && Array.isArray(linkedValues)) {
    const qualified = javaClassForType(body, linkedType)?.path ?? linkedType;
    const suffix = javaHelperSuffix(linkedType);
    const withRandom = /\b\w+\s+random\b/.test(javaClassBody(body, linkedType));
    const randomExpr = withRandom
      ? javaLiteral(
          Array.isArray(record.random)
            ? record.random.map((entry) => (entry == null ? null : Number(entry)))
            : [],
          'Integer[]',
          body,
        )
      : 'null';
    structuralSetup.push(
      `${qualified} __runnerListRoot = __runnerList${suffix}(${javaLiteral(linkedValues, 'int[]', body)}, ${randomExpr}, ${loopAt});`,
    );
  } else if (listNeedsSetup && linkedType && Array.isArray(record.nodes)) {
    const qualified = javaClassForType(body, linkedType)?.path ?? linkedType;
    const nodes = record.nodes as unknown[];
    structuralSetup.push(
      `${qualified}[] __runnerListNodes = new ${qualified}[${nodes.length}];`,
      ...nodes.map((node, index) => {
        const item =
          node != null && typeof node === 'object' ? (node as Record<string, unknown>) : {};
        const value = Number(item.val) || 0;
        return `__runnerListNodes[${index}] = ${javaNodeCreation(body, linkedType, String(value))};`;
      }),
      ...nodes.flatMap((node, index) => {
        const item =
          node != null && typeof node === 'object' ? (node as Record<string, unknown>) : {};
        return ['next', 'prev', 'random', 'child'].flatMap((field) => {
          if (!(field in item) || item[field] == null) return [];
          const targetIndex = Number(item[field]);
          if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= nodes.length) {
            return [];
          }
          return [`__runnerListNodes[${index}].${field} = __runnerListNodes[${targetIndex}];`];
        });
      }),
      `${qualified} __runnerListRoot = __runnerListNodes.length == 0 ? null : __runnerListNodes[0];`,
    );
  }
  if (graphType && Array.isArray(record.adj)) {
    const qualified = javaClassForType(body, graphType)?.path ?? graphType;
    structuralSetup.push(
      `${qualified} __runnerGraphRoot = __runnerBuildGraph${javaHelperSuffix(graphType)}(${javaLiteral(record.adj, 'int[][]', body)});`,
    );
  }
  if (sharedNaryExpr && naryType) {
    const qualified = javaClassForType(body, naryType)?.path ?? naryType;
    structuralSetup.push(`${qualified} __runnerNaryRoot = ${sharedNaryExpr};`);
  }
  const linkedParamIndexes = existingMain
    ? []
    : activeCallable.params
        .map((_, index) => index)
        .filter((index) => paramBaseTypes[index] === linkedType);
  const args = existingMain
    ? ['new String[0]']
    : inputArgs(input, activeCallable.params).map((rawValue, index) => {
        const name = activeCallable.params[index]?.toLowerCase() ?? '';
        const type = activeCallable.paramTypes[index] ?? '';
        const baseType = type.replace(/.*\./, '').replace(/\[\]$/, '').trim();
        let value = rawValue;
        if (
          treeSelectorByIndex &&
          sharedTreeType &&
          name === 'root' &&
          /^(?:TreeNode|Node)$/.test(type.replace(/.*\./, ''))
        ) {
          return '__runnerSharedNodes[0]';
        }
        if (
          treeSelectorByIndex &&
          sharedTreeType &&
          /^(?:p|q|a|b|first|second)$/.test(name) &&
          /^(?:TreeNode|Node)$/.test(type.replace(/.*\./, '')) &&
          !Array.isArray(rawValue)
        ) {
          return `__runnerSharedNodes[${Number(rawValue) || 0}]`;
        }
        if (
          sharedTreeExpr &&
          name === 'root' &&
          /^(?:TreeNode|Node)$/.test(type.replace(/.*\./, '')) &&
          Array.isArray(record.tree)
        ) {
          return '__runnerSharedTree';
        }
        if (
          sharedTreeExpr &&
          /^(?:p|q|a|b|first|second)$/.test(name) &&
          /^(?:TreeNode|Node)$/.test(type.replace(/.*\./, '')) &&
          !Array.isArray(rawValue)
        ) {
          return `__runnerFindTree${javaHelperSuffix(type.replace(/.*\./, ''))}(__runnerSharedTree, ${javaLiteral(rawValue, 'long', body)})`;
        }
        if (sharedSuffix && linkedType && baseType === linkedType) {
          const linkedAt = linkedParamIndexes.indexOf(index);
          return linkedAt === 0 ? '__runnerHeadA' : '__runnerHeadB';
        }
        if (listNeedsSetup && linkedType && baseType === linkedType) {
          return '__runnerListRoot';
        }
        if (graphType && baseType === graphType && Array.isArray(record.adj)) {
          return '__runnerGraphRoot';
        }
        if (sharedNaryExpr && naryType && baseType === naryType) {
          return /^(?:root|tree)$/i.test(name)
            ? '__runnerNaryRoot'
            : `__runnerFindNaryNaryNode(__runnerNaryRoot, ${javaLiteral(rawValue, 'long', body)})`;
        }
        if (
          /^(?:n|numcourses)$/.test(name) &&
          goRecordValue(record, activeCallable.params[index] ?? '') === undefined
        ) {
          const source = record.adj ?? record.matrix ?? record.grid;
          if (Array.isArray(source)) value = source.length;
        }
        if (/^(?:edges|roads|connections|prerequisites)$/.test(name) && Array.isArray(record.adj)) {
          const oneIndexed = runnerOneIndexedGraph(slug, activeCallable.name);
          value = runnerAdjacencyEdges(
            record.adj,
            activeCallable.params[index] ?? '',
            slug,
            oneIndexed ? 1 : 0,
          );
        }
        if (name === 'start' && runnerOneIndexedGraph(slug, activeCallable.name)) {
          value = Number(record.start) + 1;
        }
        if (name === 'queries' && record.src !== undefined && record.dst !== undefined) {
          value = [[record.src, record.dst]];
        }
        if (/WEdge/.test(type) && Array.isArray(record.edges)) value = goWeightedAdjacency(record);
        if (/^(?:long|Long)\[\]$/.test(type.replace(/\s+/g, '')) && Array.isArray(record.adj)) {
          value = record.adj.map((neighbors, node) => {
            const indexes = [node, ...(Array.isArray(neighbors) ? neighbors.map(Number) : [])];
            return indexes.reduce((mask, bit) => mask + (bit >= 0 && bit < 52 ? 2 ** bit : 0), 0);
          });
        }
        if (record.points && Array.isArray(record.points) && /^p\d+$/.test(name)) {
          value = record.points[Number(name.slice(1)) - 1];
        }
        if (record.intervals && name === 'a') {
          value = (record.intervals as unknown[]).map((interval) =>
            Array.isArray(interval) ? interval[0] : interval,
          );
        }
        if (record.intervals && name === 'key' && value === undefined) {
          const first = (record.intervals as unknown[])[0];
          value = Array.isArray(first) ? first[1] : 0;
        }
        if (/^(?:dict|dictmap|dictionary|mapping)$/.test(name) && value === undefined) {
          value = Object.fromEntries(
            Array.from({ length: 26 }, (_, item) => [
              String(item + 1),
              String.fromCharCode(97 + item),
            ]),
          );
        }
        if (/^(?:inputmap|mapping)$/.test(name) && Array.isArray(record.pairs))
          value = record.pairs;
        if (name === 'prefix' && Array.isArray(record.matrix)) {
          const matrix = record.matrix as unknown[][];
          const width = Array.isArray(matrix[0]) ? matrix[0].length : 0;
          const prefix = Array.from({ length: matrix.length + 1 }, () =>
            Array.from({ length: width + 1 }, () => 0),
          );
          matrix.forEach((row, rowIndex) =>
            row.forEach((entry, columnIndex) => {
              prefix[rowIndex + 1]![columnIndex + 1] =
                Number(entry) +
                prefix[rowIndex]![columnIndex + 1]! +
                prefix[rowIndex + 1]![columnIndex]! -
                prefix[rowIndex]![columnIndex]!;
            }),
          );
          value = prefix;
        }
        if (type === 'Robot' && Array.isArray(record.room)) {
          const start = Array.isArray(record.start) ? record.start : [0, 0];
          return `new __RunnerRobot(${javaLiteral(record.room, 'int[][]', body)}, ${Number(start[0]) || 0}, ${Number(start[1]) || 0})`;
        }
        return javaLiteral(value, type, body);
      });
  const ownerConstructors = javaConstructors(body, activeCallable.owner);
  const ownerConstructor = ownerConstructors.sort((a, b) => b.length - a.length)[0] ?? [];
  const ownerValues = inputArgs(
    input,
    ownerConstructor.map((param) => param.name),
  );
  const ownerArgs = ownerConstructor.map((param, index) =>
    javaLiteral(ownerValues[index], param.type, body),
  );
  const ownerCall = activeCallable.static
    ? `${activeCallable.owner}.${activeCallable.name}`
    : `new ${activeCallable.owner}(${ownerArgs.join(', ')}).${activeCallable.name}`;
  const argNames = args.map((_, index) => `__runnerArg${index}`);
  const deleteNodeType = javaHarnessType(body, activeCallable.paramTypes[0] ?? 'ListNode');
  const deleteNodeHelper = `__runnerListAt${javaHelperSuffix(activeCallable.paramTypes[0] ?? 'ListNode')}`;
  const argDeclarations = existingMain
    ? []
    : [
        ...(treeSelectorByIndex && treeLiteral && sharedTreeType
          ? [
              `${javaClassForType(body, sharedTreeType)?.path ?? sharedTreeType}[] __runnerSharedNodes = __runnerBuildTreeNodes${javaHelperSuffix(sharedTreeType)}(${treeLiteral});`,
            ]
          : []),
        ...(sharedTreeExpr && sharedTreeType
          ? [
              `${javaClassForType(body, sharedTreeType)?.path ?? sharedTreeType} __runnerSharedTree = ${sharedTreeExpr};`,
            ]
          : []),
        ...structuralSetup,
        ...args.flatMap((argument, index) =>
          deleteNodeByIndex && index === 0
            ? [
                `${deleteNodeType} __runnerDeleteRoot = ${argument};`,
                `${deleteNodeType} ${argNames[index]} = ${deleteNodeHelper}(__runnerDeleteRoot, ${Number(record.target)});`,
              ]
            : [
                `${argument.startsWith('new __RunnerRobot(') ? '__RunnerRobot' : javaHarnessType(body, activeCallable.paramTypes[index] ?? 'Object')} ${argNames[index]} = ${argument};`,
              ],
        ),
      ];
  const call = `${ownerCall}(${(existingMain ? args : argNames).join(', ')})`;
  const returnBase = activeCallable.returnType.replace(/.*\./, '').replace(/<.*>/, '').trim();
  const evaluateMethod =
    !existingMain &&
    activeCallable.returnType !== 'void' &&
    returnBase &&
    javaCallables(body).find(
      (method) =>
        method.owner.replace(/.*\./, '') === returnBase &&
        method.params.length === 0 &&
        /^evaluate$/i.test(method.name) &&
        method.returnType !== 'void',
    );
  let invocation = `${call};`;
  if (!existingMain && activeCallable.returnType !== 'void') {
    invocation = evaluateMethod
      ? `${argDeclarations.join('\n    ')}\n    ${returnBase} __runnerBuilt = ${call};\n    Object __runnerResult = __runnerBuilt == null ? null : __runnerBuilt.${evaluateMethod.name}();\n    System.out.println(__runnerFormat(__runnerResult));`
      : `${argDeclarations.join('\n    ')}\n    Object __runnerResult = ${call};\n    System.out.println(__runnerFormat(__runnerResult));`;
  } else if (!existingMain) {
    const output = deleteNodeByIndex
      ? '__runnerDeleteRoot'
      : activeCallable.paramTypes[0] === 'Robot' && argNames.length === 1
        ? `${argNames[0]}.room`
        : argNames.length === 1
          ? argNames[0]
          : `new Object[]{${argNames.join(', ')}}`;
    invocation = `${argDeclarations.join('\n    ')}\n    ${call};\n    System.out.println(__runnerFormat(${output}));`;
  }

  const allJavaExpressions = [
    ...args,
    ...ownerArgs,
    ...structuralSetup,
    ...(sharedTreeExpr ? [sharedTreeExpr] : []),
    ...(sharedNaryExpr ? [sharedNaryExpr, '__runnerFindNaryNaryNode('] : []),
    ...(treeSelectorByIndex && treeLiteral && sharedTreeType
      ? [`__runnerBuildTreeNodes${javaHelperSuffix(sharedTreeType)}(${treeLiteral})`]
      : []),
    ...(graphType && Array.isArray(record.adj)
      ? [`__runnerBuildGraph${javaHelperSuffix(graphType)}(`]
      : []),
    ...(sharedSuffix && linkedType ? [`__runnerBuildChain${javaHelperSuffix(linkedType)}(`] : []),
    ...(listNeedsSetup && linkedType ? [`__runnerList${javaHelperSuffix(linkedType)}(`] : []),
  ];
  const classHelpers = [
    ...JAVA_FORMAT_HELPERS,
    ...javaStructureHelpers(body, allJavaExpressions, {
      circularList: activeCallable.name === 'insert',
      outerOwner,
    }),
  ];
  if (deleteNodeByIndex) {
    classHelpers.push(
      `static ${deleteNodeType} ${deleteNodeHelper}(${deleteNodeType} head, int index) {`,
      '    if (index < 0) throw new IllegalArgumentException("delete-node target must be non-negative");',
      '    while (index > 0 && head != null) { head = head.next; index--; }',
      '    if (head == null || head.next == null) throw new IllegalArgumentException("delete-node target must reference a non-tail node");',
      '    return head;',
      '  }',
    );
  }
  const harness = [
    'public class Main {',
    `  ${classHelpers.join('\n  ')}`,
    '  public static void main(String[] args) {',
    `    ${invocation}`,
    '  }',
    '}',
  ].join('\n');
  return {
    ok: true,
    program: {
      source: javaExecutableSource(body, harness),
      harness,
      stdin: '',
      entrypoint: existingMain ? 'main' : activeCallable.name,
    },
  };
}

const JAVA_CLASS_OPEN = 'public class Main {';
const JAVA_MAIN_OPEN = '  public static void main(String[] args) {';

interface JavaCaseParts {
  prefix: string;
  suffix: string;
  helpers: string;
  body: string;
}

/** Split a single-case Java build into shared prefix, Main helpers, and main body. */
function javaCaseParts(program: RunnableProgram): JavaCaseParts | null {
  if (program.stdin !== '') return null;
  const { source, harness } = program;
  const harnessAt = source.indexOf(harness);
  if (harnessAt < 0) return null;
  if (!harness.startsWith(JAVA_CLASS_OPEN) || !harness.endsWith('\n}')) return null;
  const mainAt = harness.lastIndexOf(`\n${JAVA_MAIN_OPEN}\n`);
  if (mainAt < 0) return null;
  const rest = harness.slice(mainAt + JAVA_MAIN_OPEN.length + 2);
  const closeAt = rest.lastIndexOf('\n  }');
  if (closeAt < 0) return null;
  return {
    prefix: source.slice(0, harnessAt),
    suffix: source.slice(harnessAt + harness.length),
    helpers: harness.slice(JAVA_CLASS_OPEN.length, mainAt),
    body: rest.slice(0, closeAt),
  };
}

/**
 * One Java program that runs every canonical case: each case's single-run main
 * body becomes __runnerSuiteCaseN and the suite main brackets each call with
 * stdout markers, catching Throwable so one failing case cannot stop the rest.
 */
export function buildJavaSuiteProgram(
  code: string,
  inputs: readonly unknown[],
  slug?: string,
): RunnableProgramResult {
  const parts: JavaCaseParts[] = [];
  for (const input of inputs) {
    const built = buildJavaProgram(code, input, slug);
    if (!built.ok) return built;
    const casePart = javaCaseParts(built.program);
    if (!casePart) {
      return { ok: false, error: 'This Java solution runs its own main, so cases run one by one.' };
    }
    parts.push(casePart);
  }
  const [first] = parts;
  if (!first) return { ok: false, error: 'The suite has no runnable cases.' };
  if (
    parts.some(
      (part) =>
        part.prefix !== first.prefix ||
        part.suffix !== first.suffix ||
        part.helpers !== first.helpers,
    )
  ) {
    return { ok: false, error: 'Suite cases need different harnesses, so cases run one by one.' };
  }
  const caseMethods = parts.map((part, index) =>
    [`  static void __runnerSuiteCase${index}() throws Exception {`, part.body, '  }'].join('\n'),
  );
  const mainLines = parts.flatMap((_, index) => [
    `    System.out.println(${JSON.stringify(suiteCaseMarker(index, 'BEGIN'))});`,
    `    boolean __runnerCrashed${index} = false;`,
    // The trace goes to stdout, inside this case's markers: stderr is one
    // undivided stream, so a trace sent there belongs to no case at all.
    `    try { __runnerSuiteCase${index}(); } catch (Throwable __runnerThrown) { __runnerCrashed${index} = true; __runnerThrown.printStackTrace(System.out); }`,
    `    System.out.println(__runnerCrashed${index} ? ${JSON.stringify(suiteCaseMarker(index, 'ERROR'))} : ${JSON.stringify(suiteCaseMarker(index, 'END'))});`,
  ]);
  const harness = [
    JAVA_CLASS_OPEN,
    first.helpers.replace(/^\n+|\n+$/g, ''),
    ...caseMethods,
    '  public static void main(String[] args) {',
    ...mainLines,
    '  }',
    '}',
  ]
    .filter(Boolean)
    .join('\n');
  return {
    ok: true,
    program: {
      source: `${first.prefix}${harness}${first.suffix}`,
      harness,
      stdin: '',
      entrypoint: `suite of ${countLabel(inputs.length, 'case')}`,
    },
  };
}
