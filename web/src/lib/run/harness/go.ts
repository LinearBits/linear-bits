/** Go harness: entry-point discovery, literal rendering, and program assembly. */

import {
  bestCallable,
  inputArgs,
  missingHarnessArgsError,
  normalizedOperationName,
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
import type {
  Callable,
  GoMethod,
  GoStructField,
  GoStructs,
  RunnableProgram,
  RunnableProgramResult,
} from './types';

/**
 * Import clause shared by every emitted Go program. Aliased so learner code can
 * import the same packages unaliased; every alias is referenced by the
 * always-emitted print helpers below, so none can trigger an unused-import error.
 */
const GO_HARNESS_IMPORT =
  'import (__runner_json "encoding/json"; __runner_fmt "fmt"; __runner_reflect "reflect"; __runner_sort "sort"; __runner_strconv "strconv"; __runner_strings "strings"; __runner_bytes "bytes"; __runner_os "os")';

/**
 * Result printer shared by the single-call and operations harnesses. json.Marshal
 * is the primary encoding (existing judge expectations were generated from it);
 * the reflect-based fallback only runs when Marshal errors — a cycle (linked
 * structures with Random/Prev/Parent back-references, circular lists, graphs) or
 * an unsupported map key — and emits a deterministic id-graph: nodes are numbered
 * in first-visit order walking the canonical node fields in a fixed order, node
 * references become those ids, and the whole value is wrapped in
 * {"__cyclic": [...nodes], "value": ...}. The Python harness mirrors this
 * encoding bit-for-bit (see PYTHON_SERIALIZE_LINES), which is what makes cyclic
 * answers gradeable across languages.
 */
const GO_PRINT_HELPERS: readonly string[] = [
  // Reference the io/file imports so they never trip unused-import errors in
  // the (overwhelmingly common) programs that do not drive a reader/writer or
  // materialize sample files.
  'var _ = __runner_strings.NewReader',
  'var _ = __runner_bytes.NewBuffer',
  'var _ = __runner_os.WriteFile',
  '',
  // encoding/json writes []byte as base64 ("b2xsZWg="), so a correct byte
  // answer never matched. Print it as text, as the Java and Python harnesses do.
  'func __runnerPrint(value interface{}) {',
  '\tswitch b := value.(type) {',
  '\tcase []byte:',
  '\t\tvalue = string(b)',
  '\tcase [][]byte:',
  '\t\trows := make([]string, len(b))',
  '\t\tfor i, row := range b { rows[i] = string(row) }',
  '\t\tvalue = rows',
  '\t}',
  '\tencoded, err := __runner_json.Marshal(value)',
  '\tif err != nil { encoded, err = __runner_json.Marshal(__runnerCyclicEncode(value)) }',
  '\tif err != nil { __runner_fmt.Println(value); return }',
  '\t__runner_fmt.Println(string(encoded))',
  '}',
  '',
  "// Field walk order must stay identical to the Python serializer's attr tuple.",
  'var __runnerNodeFields = []string{"Val", "Label", "Next", "Prev", "Left", "Right", "Parent", "Child", "Children", "Random", "Neighbors"}',
  '',
  'func __runnerIsNodeType(t __runner_reflect.Type) bool {',
  '\tif t.Kind() != __runner_reflect.Ptr || t.Elem().Kind() != __runner_reflect.Struct { return false }',
  '\tfor _, name := range __runnerNodeFields {',
  '\t\tif _, ok := t.Elem().FieldByName(name); ok { return true }',
  '\t}',
  '\treturn false',
  '}',
  '',
  'func __runnerCyclicEncode(value interface{}) interface{} {',
  '\tnodes := make([]interface{}, 0)',
  '\tids := make(map[uintptr]int)',
  '\tvar walk func(v __runner_reflect.Value) interface{}',
  '\twalk = func(v __runner_reflect.Value) interface{} {',
  '\t\tif !v.IsValid() { return nil }',
  '\t\tswitch v.Kind() {',
  '\t\tcase __runner_reflect.Interface:',
  '\t\t\tif v.IsNil() { return nil }',
  '\t\t\treturn walk(v.Elem())',
  '\t\tcase __runner_reflect.Ptr:',
  '\t\t\tif v.IsNil() { return nil }',
  '\t\t\tif !__runnerIsNodeType(v.Type()) { return walk(v.Elem()) }',
  '\t\t\tif id, ok := ids[v.Pointer()]; ok { return id }',
  '\t\t\tid := len(nodes)',
  '\t\t\tids[v.Pointer()] = id',
  '\t\t\tnodes = append(nodes, nil)',
  '\t\t\trecord := make(map[string]interface{})',
  '\t\t\tfor _, name := range __runnerNodeFields {',
  '\t\t\t\tfield := v.Elem().FieldByName(name)',
  '\t\t\t\tif !field.IsValid() || !field.CanInterface() { continue }',
  '\t\t\t\tencoded := walk(field)',
  '\t\t\t\tif name == "Children" || name == "Neighbors" {',
  '\t\t\t\t\tif list, ok := encoded.([]interface{}); ok && len(list) == 0 { encoded = nil }',
  '\t\t\t\t}',
  '\t\t\t\trecord[name] = encoded',
  '\t\t\t}',
  '\t\t\tnodes[id] = record',
  '\t\t\treturn id',
  '\t\tcase __runner_reflect.Slice:',
  '\t\t\tif v.IsNil() { return nil }',
  '\t\t\tout := make([]interface{}, 0, v.Len())',
  '\t\t\tfor i := 0; i < v.Len(); i++ { out = append(out, walk(v.Index(i))) }',
  '\t\t\treturn out',
  '\t\tcase __runner_reflect.Array:',
  '\t\t\tout := make([]interface{}, 0, v.Len())',
  '\t\t\tfor i := 0; i < v.Len(); i++ { out = append(out, walk(v.Index(i))) }',
  '\t\t\treturn out',
  '\t\tcase __runner_reflect.Map:',
  '\t\t\tif v.IsNil() { return nil }',
  '\t\t\ttype __runnerMapEntry struct {',
  '\t\t\t\ttext string',
  '\t\t\t\tplain bool',
  '\t\t\t\tkey __runner_reflect.Value',
  '\t\t\t\tencodedKey interface{}',
  '\t\t\t}',
  '\t\t\tkeys := v.MapKeys()',
  '\t\t\tentries := make([]__runnerMapEntry, 0, len(keys))',
  '\t\t\tfor _, key := range keys {',
  '\t\t\t\tencodedKey := walk(key)',
  '\t\t\t\ttext, plain := "", false',
  '\t\t\t\tif s, ok := encodedKey.(string); ok {',
  '\t\t\t\t\ttext, plain = s, true',
  '\t\t\t\t} else {',
  '\t\t\t\t\traw, rawErr := __runner_json.Marshal(encodedKey)',
  '\t\t\t\t\tif rawErr != nil { raw = []byte("null") }',
  '\t\t\t\t\ttext = string(raw)',
  '\t\t\t\t\tif _, intErr := __runner_strconv.ParseInt(text, 10, 64); intErr == nil { plain = true }',
  '\t\t\t\t}',
  '\t\t\t\tentries = append(entries, __runnerMapEntry{text, plain, key, encodedKey})',
  '\t\t\t}',
  '\t\t\t__runner_sort.Slice(entries, func(a, b int) bool { return entries[a].text < entries[b].text })',
  '\t\t\tobject := true',
  '\t\t\tfor _, entry := range entries { if !entry.plain { object = false } }',
  '\t\t\tif object {',
  '\t\t\t\tout := make(map[string]interface{}, len(entries))',
  '\t\t\t\tfor _, entry := range entries { out[entry.text] = walk(v.MapIndex(entry.key)) }',
  '\t\t\t\treturn out',
  '\t\t\t}',
  '\t\t\tout := make([]interface{}, 0, len(entries))',
  '\t\t\tfor _, entry := range entries { out = append(out, []interface{}{entry.encodedKey, walk(v.MapIndex(entry.key))}) }',
  '\t\t\treturn out',
  '\t\tcase __runner_reflect.Struct:',
  '\t\t\tout := make(map[string]interface{})',
  '\t\t\tfor i := 0; i < v.NumField(); i++ {',
  '\t\t\t\tfield := v.Type().Field(i)',
  '\t\t\t\tif field.PkgPath != "" { continue }',
  '\t\t\t\tout[field.Name] = walk(v.Field(i))',
  '\t\t\t}',
  '\t\t\treturn out',
  '\t\tcase __runner_reflect.Func, __runner_reflect.Chan, __runner_reflect.UnsafePointer:',
  '\t\t\treturn nil',
  '\t\tdefault:',
  '\t\t\tif !v.CanInterface() { return nil }',
  '\t\t\treturn v.Interface()',
  '\t\t}',
  '\t}',
  '\tencoded := walk(__runner_reflect.ValueOf(value))',
  '\tif len(nodes) == 0 { return encoded }',
  '\treturn map[string]interface{}{"__cyclic": nodes, "value": encoded}',
  '}',
];

/** Index of the bracket closing the one at `open`, or -1 when the source is unbalanced. */
function goClosingIndex(code: string, open: number): number {
  const openChar = code[open];
  const closeChar = openChar === '[' ? ']' : ')';
  let depth = 0;
  for (let index = open; index < code.length; index += 1) {
    const char = code[index];
    if (char === openChar) depth += 1;
    else if (char === closeChar) {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return -1;
}

/** Split a Go signature's parameter list into `{ params, paramTypes }`, honouring `a, b int`. */
function goSignatureParams(raw: string): { params: string[]; paramTypes: string[] } {
  const chunks = splitTopLevel(raw);
  const params: string[] = [];
  const paramTypes: string[] = [];
  let inheritedType = '';
  for (let index = chunks.length - 1; index >= 0; index -= 1) {
    const chunk = chunks[index] ?? '';
    const typed = chunk.match(/^([A-Za-z_]\w*)\s+(.+)$/s);
    if (typed) {
      inheritedType = typed[2]?.trim() ?? '';
      params.unshift(typed[1] ?? `arg${index}`);
      paramTypes.unshift(inheritedType);
    } else {
      params.unshift(chunk || `arg${index}`);
      paramTypes.unshift(inheritedType);
    }
  }
  return { params, paramTypes };
}

const GO_CONCRETE_TYPES = new Set([
  'bool',
  'byte',
  'complex64',
  'complex128',
  'float32',
  'float64',
  'int',
  'int8',
  'int16',
  'int32',
  'int64',
  'rune',
  'string',
  'uint',
  'uint8',
  'uint16',
  'uint32',
  'uint64',
  'uintptr',
]);

/**
 * Concrete stand-ins for a generic function's type parameters. The harness calls the
 * function from main, where `T` is not in scope, so a literal like `[]T{1, 2}` would
 * not compile; take the constraint's first concrete term and fall back to int, which
 * is what `any` / `comparable` / `constraints.Ordered` come to for these testcases.
 */
function goTypeParamBindings(declaration: string): Map<string, string> {
  const bindings = new Map<string, string>();
  for (const chunk of splitTopLevel(declaration)) {
    const parts = /^([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s+(.+)$/s.exec(chunk.trim());
    if (!parts) continue;
    const first = (parts[2] ?? '').split('|')[0]?.trim().replace(/^~/, '') ?? '';
    const concrete = GO_CONCRETE_TYPES.has(first) ? first : 'int';
    for (const name of (parts[1] ?? '').split(',').map((item) => item.trim())) {
      if (name) bindings.set(name, concrete);
    }
  }
  return bindings;
}

function goCallables(code: string): Callable[] {
  const callables: Callable[] = [];
  // Scanned rather than matched with `\(([^)]*)\)`: that stopped at the first inner
  // paren, so a function-typed parameter (`f func(int) int`) mis-bound the arguments,
  // and a type-parameter list (`func Map[T any](…)`) hid the entry point entirely.
  const pattern = /func\s+(?!\()([A-Za-z_]\w*)/g;
  for (const match of code.matchAll(pattern)) {
    let cursor = (match.index ?? 0) + match[0].length;
    while (/\s/.test(code[cursor] ?? '')) cursor += 1;
    let bindings: Map<string, string> | null = null;
    if (code[cursor] === '[') {
      const typeParamsEnd = goClosingIndex(code, cursor);
      if (typeParamsEnd < 0) continue;
      bindings = goTypeParamBindings(code.slice(cursor + 1, typeParamsEnd));
      cursor = typeParamsEnd + 1;
      while (/\s/.test(code[cursor] ?? '')) cursor += 1;
    }
    if (code[cursor] !== '(') continue;
    const paramsEnd = goClosingIndex(code, cursor);
    if (paramsEnd < 0) continue;
    const signature = /^([^\n{]*)\{/.exec(code.slice(paramsEnd + 1));
    if (!signature) continue;
    const { params, paramTypes } = goSignatureParams(code.slice(cursor + 1, paramsEnd));
    const resolved = bindings;
    callables.push({
      name: match[1] ?? '',
      params,
      paramTypes: resolved
        ? paramTypes.map((type) =>
            type.replace(/\b[A-Za-z_]\w*\b/g, (name) => resolved.get(name) ?? name),
          )
        : paramTypes,
      returnType: (signature[1] ?? '').trim(),
    });
  }
  return callables;
}

function goMethods(code: string): GoMethod[] {
  const methods: GoMethod[] = [];
  const pattern =
    /func\s+\(\s*[A-Za-z_]\w*\s+\*?([A-Za-z_]\w*)\s*\)\s*([A-Za-z_]\w*)\s*\(([^)]*)\)\s*([^\n{]*)\{/g;
  for (const match of code.matchAll(pattern)) {
    const raw = splitTopLevel(match[3] ?? '');
    const params: string[] = [];
    const paramTypes: string[] = [];
    let inheritedType = '';
    for (let index = raw.length - 1; index >= 0; index -= 1) {
      const chunk = raw[index] ?? '';
      const typed = chunk.match(/^([A-Za-z_]\w*)\s+(.+)$/);
      if (typed) {
        inheritedType = typed[2]?.trim() ?? '';
        params.unshift(typed[1] ?? `arg${index}`);
        paramTypes.unshift(inheritedType);
      } else {
        params.unshift(chunk || `arg${index}`);
        paramTypes.unshift(inheritedType);
      }
    }
    methods.push({
      owner: match[1] ?? '',
      name: match[2] ?? '',
      params,
      paramTypes,
      returnType: (match[4] ?? '').trim(),
    });
  }
  return methods;
}

function buildGoOperationsProgram(
  code: string,
  input: unknown,
  slug?: string,
): RunnableProgramResult | null {
  if (input == null || typeof input !== 'object' || Array.isArray(input)) return null;
  const record = input as Record<string, unknown>;
  const operations =
    synthesizedOps(slug, record) ??
    (Array.isArray(record.ops)
      ? record.ops
      : Array.isArray(record.operations)
        ? record.operations
        : null);
  if (!operations?.length) return null;
  const methods = goMethods(code);
  const owner = methods[0]?.owner;
  if (!owner) return null;

  const structs = goStructTypes(code);
  const constructors = goCallables(code).filter((callable) => {
    const returned = callable.returnType.replace(/[()*\s]/g, '');
    return returned === owner || /^(?:constructor|new)/i.test(callable.name);
  });
  const constructor = bestCallable(constructors, input, slug);
  // The invocation plan renders constructor arguments, so node-typed
  // constructors (BST iterators built from a `tree` sample) get the same
  // structure builders and helpers as single-call entry points.
  const constructorPlan = constructor
    ? buildGoInvocationPlan(code, input, constructor, structs)
    : null;
  const lines = [
    ...(constructorPlan?.setup ?? []),
    constructor
      ? `__runnerTarget := ${constructor.name}(${(constructorPlan?.args ?? []).join(', ')})`
      : `var __runnerTarget ${owner}`,
    '__runnerOutputs := make([]interface{}, 0)',
  ];
  let matched = 0;
  operations.forEach((operation, operationIndex) => {
    const operationRecord: Record<string, unknown> =
      operation != null && typeof operation === 'object' && !Array.isArray(operation)
        ? (operation as Record<string, unknown>)
        : { kind: operation };
    const rawName = String(
      operationRecord.kind ??
        operationRecord.op ??
        operationRecord.name ??
        operationRecord.method ??
        '',
    );
    const normalized = normalizedOperationName(rawName);
    if (!normalized) return;
    // Exact name wins; prefix match only when unambiguous (e.g. extract → ExtractMin).
    const candidates = methods.filter((candidate) => {
      if (/^(?:sift|helper)/i.test(candidate.name)) return false;
      const name = normalizedOperationName(candidate.name);
      return name === normalized || name.startsWith(normalized);
    });
    const method =
      candidates.find((candidate) => normalizedOperationName(candidate.name) === normalized) ??
      (candidates.length === 1 ? candidates[0] : undefined);
    if (!method) return;
    const args = inputArgs(operationRecord, method.params).map((value, index) =>
      goLiteral(value, method.paramTypes[index] ?? '', structs),
    );
    const call = `__runnerTarget.${method.name}(${args.join(', ')})`;
    const returns = method.returnType.trim();
    const returnParts =
      returns.startsWith('(') && returns.endsWith(')')
        ? splitTopLevel(returns.slice(1, -1))
        : returns
          ? [returns]
          : [];
    if (returnParts.length === 0) {
      lines.push(call);
    } else if (returnParts.length === 1) {
      const resultName = `__runnerOp${operationIndex}`;
      lines.push(`${resultName} := ${call}`);
      lines.push(`__runnerOutputs = append(__runnerOutputs, ${resultName})`);
    } else {
      const resultNames = returnParts.map((_, index) => `__runnerOp${operationIndex}_${index}`);
      lines.push(`${resultNames.join(', ')} := ${call}`);
      lines.push(
        `__runnerOutputs = append(__runnerOutputs, []interface{}{${resultNames.join(', ')}})`,
      );
    }
    matched += 1;
  });
  if (matched === 0) return null;
  lines.push('__runnerPrint(__runnerOutputs)');

  const helpers = [...GO_PRINT_HELPERS, ...(constructorPlan?.helpers ?? [])];
  helpers.push(...goLiteralHelpers(lines.join(' '), helpers));
  const harness = [...helpers, '', 'func main() {', ...lines.map((line) => `\t${line}`), '}'].join(
    '\n',
  );
  const source = ['package main', GO_HARNESS_IMPORT, code, goCommonTypes(code), harness]
    .filter(Boolean)
    .join('\n\n');
  return {
    ok: true,
    program: { source: `${source}\n`, harness, stdin: '', entrypoint: `${owner} operations` },
  };
}

/**
 * Helper functions demanded by rendered goLiteral output: `__runnerList(...)` /
 * `__runnerTree(...)` calls compile only when their builders are emitted too.
 * `existing` guards against double-defining __runnerNodeInt when tree helpers
 * from an invocation plan are already present.
 */
function goLiteralHelpers(rendered: string, existing: readonly string[]): string[] {
  const helpers: string[] = [];
  const has = (marker: string) =>
    existing.some((line) => line.includes(marker)) || helpers.some((line) => line.includes(marker));
  if (/__runnerList\(/.test(rendered) && !has('func __runnerList(')) {
    helpers.push(
      'func __runnerList(values []int) *ListNode {',
      '\tdummy := &ListNode{}',
      '\ttail := dummy',
      '\tfor _, value := range values { tail.Next = &ListNode{Val: value}; tail = tail.Next }',
      '\treturn dummy.Next',
      '}',
    );
  }
  if (/__runnerTree\(/.test(rendered) && !has('func __runnerTree(')) {
    if (!has('func __runnerNodeInt(')) {
      helpers.push(
        'func __runnerNodeInt(value interface{}) int {',
        '\tswitch typed := value.(type) { case int: return typed; case float64: return int(typed) }',
        '\treturn 0',
        '}',
      );
    }
    helpers.push(
      'func __runnerTree(values []interface{}) *TreeNode {',
      '\tif len(values) == 0 || values[0] == nil { return nil }',
      '\troot := &TreeNode{Val: __runnerNodeInt(values[0])}',
      '\tqueue := []*TreeNode{root}',
      '\tfor i := 1; i < len(values) && len(queue) > 0; {',
      '\t\tnode := queue[0]; queue = queue[1:]',
      '\t\tif i < len(values) && values[i] != nil { node.Left = &TreeNode{Val: __runnerNodeInt(values[i])}; queue = append(queue, node.Left) }; i++',
      '\t\tif i < len(values) && values[i] != nil { node.Right = &TreeNode{Val: __runnerNodeInt(values[i])}; queue = append(queue, node.Right) }; i++',
      '\t}',
      '\treturn root',
      '}',
    );
  }
  return helpers;
}

function goString(value: unknown): string {
  return JSON.stringify(String(value));
}

function goStructTypes(code: string): GoStructs {
  const structs = new Map<string, GoStructField[]>();
  const pattern = /type\s+([A-Za-z_]\w*)\s+struct\s*\{([\s\S]*?)\}/g;
  for (const match of code.matchAll(pattern)) {
    const fields: GoStructField[] = [];
    for (const raw of (match[2] ?? '').split(/[;\n]/)) {
      const line = raw.replace(/\/\/.*$/, '').trim();
      const field = line.match(/^([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s+(.+?)\s*(?:`[^`]*`)?$/);
      if (!field) continue;
      for (const name of (field[1] ?? '').split(',').map((item) => item.trim())) {
        fields.push({ name, type: (field[2] ?? '').trim() });
      }
    }
    structs.set(match[1] ?? '', fields);
  }
  return structs;
}

/**
 * Zero value for a Go type. `inputArgs` pads missing arguments with `undefined` and
 * every emitter is expected to render that as the parameter's zero value; emitting
 * `nil` for a value type (string, bool, numeric, array, struct) does not compile.
 */
function goZeroValue(type: string, structs: GoStructs): string {
  if (type === 'string') return '""';
  if (type === 'bool') return 'false';
  if (/^(?:u?int(?:8|16|32|64)?|uintptr|byte|rune|float(?:32|64)|complex(?:64|128))$/.test(type)) {
    return '0';
  }
  if (/^\[\d+\]/.test(type)) return `${type}{}`;
  if (structs.has(type)) return `${type}{}`;
  // Pointers, slices, maps, channels, funcs, interfaces and anything unrecognised.
  return 'nil';
}

function goLiteral(value: unknown, rawType: string, structs: GoStructs = new Map()): string {
  const type = rawType.trim().replace(/^\.\.\./, '[]');
  if (value == null) return goZeroValue(type, structs);
  // No testcase value can become a Go func, so nil is the only thing that compiles.
  if (/^func\s*[([]/.test(type)) return 'nil';
  if (type === 'string') return goString(value);
  if (type === 'bool') return value ? 'true' : 'false';
  if (type === 'byte' && typeof value === 'string') return `${goString(value)}[0]`;
  // Indexing a string yields a byte, so "l"[0] never compiled as a rune; the
  // code point does, and handles non-ASCII characters too.
  if (type === 'rune' && typeof value === 'string') {
    return `rune(${value.codePointAt(0) ?? 0})`;
  }
  if (/^(?:u?int(?:8|16|32|64)?|byte|rune|float(?:32|64)|complex(?:64|128))$/.test(type)) {
    return Number.isFinite(Number(value)) ? String(value) : '0';
  }
  if (type === '[]byte' && typeof value === 'string') return `[]byte(${goString(value)})`;
  if (type === '[]rune' && typeof value === 'string') return `[]rune(${goString(value)})`;
  if (/^\*(?:ListNode|Node)$/.test(type) && Array.isArray(value)) {
    return `__runnerList(${goLiteral(value, '[]int')})`;
  }
  if (/^\*TreeNode$/.test(type) && Array.isArray(value)) {
    return `__runnerTree(${goLiteral(value, '[]interface{}')})`;
  }
  if (type.startsWith('[]')) {
    const inner = type.slice(2).trim() || 'any';
    const values = Array.isArray(value) ? value : [value];
    return `${type}{${values.map((entry) => goLiteral(entry, inner, structs)).join(', ')}}`;
  }
  const arrayMatch = type.match(/^\[(\d*)\](.+)$/);
  if (arrayMatch) {
    const inner = arrayMatch[2]?.trim() || 'any';
    const values = Array.isArray(value) ? value : [value];
    return `${type}{${values.map((entry) => goLiteral(entry, inner, structs)).join(', ')}}`;
  }
  const mapMatch = type.match(/^map\[([^\]]+)\](.+)$/);
  if (mapMatch && typeof value === 'object' && !Array.isArray(value)) {
    const keyType = mapMatch[1]?.trim() || 'string';
    const valType = mapMatch[2]?.trim() || 'any';
    const entries = Object.entries(value as Record<string, unknown>).map(
      ([key, entry]) =>
        `${goLiteral(key, keyType, structs)}: ${goLiteral(entry, valType, structs)}`,
    );
    return `${type}{${entries.join(', ')}}`;
  }
  if (/^(?:any|interface\{\})$/.test(type)) {
    if (Array.isArray(value)) {
      return `[]interface{}{${value.map((entry) => goLiteral(entry, 'interface{}', structs)).join(', ')}}`;
    }
    if (typeof value === 'object') {
      const entries = Object.entries(value as Record<string, unknown>).map(
        ([key, entry]) => `${goString(key)}: ${goLiteral(entry, 'interface{}', structs)}`,
      );
      return `map[string]interface{}{${entries.join(', ')}}`;
    }
  }
  const base = type.replace(/^\*/, '');
  const fields = structs.get(base);
  if (fields && (Array.isArray(value) || typeof value === 'object')) {
    const record = !Array.isArray(value) ? (value as Record<string, unknown>) : null;
    const entries = fields.flatMap((field, index) => {
      const exact = record
        ? Object.entries(record).find(([key]) => key.toLowerCase() === field.name.toLowerCase())
        : null;
      const fieldValue = exact?.[1] ?? (Array.isArray(value) ? value[index] : undefined);
      return fieldValue === undefined
        ? []
        : [`${field.name}: ${goLiteral(fieldValue, field.type, structs)}`];
    });
    const literal = `${base}{${entries.join(', ')}}`;
    return type.startsWith('*') ? `&${literal}` : literal;
  }
  if (typeof value === 'object' && !Array.isArray(value) && /^[*]?[A-Za-z_]\w*$/.test(type)) {
    const fields = Object.values(value as Record<string, unknown>).map((entry) =>
      typeof entry === 'string' ? goString(entry) : String(entry),
    );
    const literal = `${base}{${fields.join(', ')}}`;
    return type.startsWith('*') ? `&${literal}` : literal;
  }
  if (typeof value === 'string') return goString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return 'nil';
}

function stripGoPackage(code: string): string {
  return code.replace(/^\s*package\s+\w+\s*/m, '').trim();
}

function goCommonTypes(code: string): string {
  const types: string[] = [];
  if (/\bany\b/.test(code) && !/\b(?:type|var|const|func)\s+any\b/.test(code)) {
    types.push('type any = interface{}');
  }
  if (/\*ListNode\b/.test(code) && !/type\s+ListNode\b/.test(code)) {
    types.push('type ListNode struct { Val int; Next *ListNode }');
  }
  if (/\*TreeNode\b/.test(code) && !/type\s+TreeNode\b/.test(code)) {
    types.push('type TreeNode struct { Val int; Left *TreeNode; Right *TreeNode }');
  }
  const needsIntBuiltinBackport = (name: 'min' | 'max') =>
    new RegExp(`(?<![.\\w])${name}\\s*\\(`).test(code) &&
    !new RegExp(`\\bfunc\\s+${name}\\s*\\(`).test(code) &&
    !new RegExp(`\\b(?:var|const|type)\\s+${name}\\b`).test(code);
  if (needsIntBuiltinBackport('min')) {
    types.push(
      'func min(values ...int) int { if len(values) == 0 { panic("min requires a value") }; best := values[0]; for _, value := range values[1:] { if value < best { best = value } }; return best }',
    );
  }
  if (needsIntBuiltinBackport('max')) {
    types.push(
      'func max(values ...int) int { if len(values) == 0 { panic("max requires a value") }; best := values[0]; for _, value := range values[1:] { if value > best { best = value } }; return best }',
    );
  }
  return types.join('\n');
}

interface GoInvocationPlan {
  args: string[];
  setup: string[];
  helpers: string[];
  voidEcho?: string[];
}

function goTreeHelpers(
  type: string,
  withParent: boolean,
  fields: readonly GoStructField[] = [],
): string[] {
  const fieldName = (name: string, fallback: string) =>
    fields.find((field) => field.name.toLowerCase() === name)?.name ?? fallback;
  const val = fieldName('val', 'Val');
  const left = fieldName('left', 'Left');
  const right = fieldName('right', 'Right');
  const parent = fieldName('parent', 'Parent');
  const parentLeft = withParent ? `; child.${parent} = node` : '';
  const parentRight = withParent ? `; child.${parent} = node` : '';
  return [
    'func __runnerNodeInt(value interface{}) int {',
    '\tswitch typed := value.(type) { case int: return typed; case float64: return int(typed) }',
    '\treturn 0',
    '}',
    `func __runnerBuildTree(values []interface{}) *${type} {`,
    '\tif len(values) == 0 || values[0] == nil { return nil }',
    `\troot := &${type}{${val}: __runnerNodeInt(values[0])}`,
    `\tqueue := []*${type}{root}`,
    '\tfor i := 1; i < len(values) && len(queue) > 0; {',
    '\t\tnode := queue[0]; queue = queue[1:]',
    `\t\tif i < len(values) && values[i] != nil { child := &${type}{${val}: __runnerNodeInt(values[i])}; node.${left} = child${parentLeft}; queue = append(queue, child) }; i++`,
    `\t\tif i < len(values) && values[i] != nil { child := &${type}{${val}: __runnerNodeInt(values[i])}; node.${right} = child${parentRight}; queue = append(queue, child) }; i++`,
    '\t}',
    '\treturn root',
    '}',
    `func __runnerFindTreeNode(root *${type}, selector int) *${type} {`,
    `\tif root == nil { return nil }; queue := []*${type}{root}; all := make([]*${type}, 0)`,
    `\tfor len(queue) > 0 { node := queue[0]; queue = queue[1:]; all = append(all, node); if node.${val} == selector { return node }; if node.${left} != nil { queue = append(queue, node.${left}) }; if node.${right} != nil { queue = append(queue, node.${right}) } }`,
    '\tif selector >= 0 && selector < len(all) { return all[selector] }; return root',
    '}',
    `func __runnerFindTreeNodeAt(root *${type}, values []interface{}, selector int) *${type} {`,
    '\tif selector < 0 || selector >= len(values) || values[selector] == nil { panic("tree selector must reference a non-null serialized index") }',
    '\tif selector == 0 { return root }',
    `\tqueue := []*${type}{root}; cursor := 1`,
    '\tfor len(queue) > 0 && cursor < len(values) {',
    '\t\tnode := queue[0]; queue = queue[1:]',
    `\t\tif cursor < len(values) { if values[cursor] != nil { if cursor == selector { return node.${left} }; queue = append(queue, node.${left}) }; cursor++ }`,
    `\t\tif cursor < len(values) { if values[cursor] != nil { if cursor == selector { return node.${right} }; queue = append(queue, node.${right}) }; cursor++ }`,
    '\t}',
    '\tpanic("tree selector was not materialized")',
    '}',
  ];
}

function goNaryHelpers(): string[] {
  return [
    'func __runnerBuildNary(labels []int, children [][]int) *NaryNode {',
    '\tif len(labels) == 0 { return nil }; nodes := make([]*NaryNode, len(labels))',
    '\tfor i, label := range labels { nodes[i] = &NaryNode{Val: label} }',
    '\tfor i, indexes := range children { if i >= len(nodes) { break }; for _, index := range indexes { if index >= 0 && index < len(nodes) { nodes[i].Children = append(nodes[i].Children, nodes[index]) } } }',
    '\treturn nodes[0]',
    '}',
    'func __runnerBuildNaryValues(values []interface{}) *NaryNode {',
    '\tif len(values) == 0 || values[0] == nil { return nil }; nodes := make([]*NaryNode, len(values))',
    '\tfor i, value := range values { if value != nil { nodes[i] = &NaryNode{Val: __runnerNodeInt(value)} } }',
    '\tfor i, node := range nodes { if node == nil { continue }; left, right := i*2+1, i*2+2; if left < len(nodes) && nodes[left] != nil { node.Children = append(node.Children, nodes[left]) }; if right < len(nodes) && nodes[right] != nil { node.Children = append(node.Children, nodes[right]) } }',
    '\treturn nodes[0]',
    '}',
    'func __runnerFindNaryNode(root *NaryNode, selector int) *NaryNode {',
    '\tif root == nil { return nil }; queue := []*NaryNode{root}; all := make([]*NaryNode, 0)',
    '\tfor len(queue) > 0 { node := queue[0]; queue = queue[1:]; all = append(all, node); if node.Val == selector { return node }; queue = append(queue, node.Children...) }',
    '\tif selector >= 0 && selector < len(all) { return all[selector] }; return root',
    '}',
  ];
}

function buildGoInvocationPlan(
  body: string,
  input: unknown,
  callable: Callable,
  structs: GoStructs,
  slug?: string,
): GoInvocationPlan {
  const record = goInputRecord(input);
  const mapped = inputArgs(input, callable.params);
  const setup: string[] = [];
  const helpers: string[] = [];
  const pointerTypes = callable.paramTypes.map((type) => type.trim().replace(/^\*/, ''));
  const treeType = pointerTypes.find((type) => {
    const fields = structs.get(type)?.map((field) => field.name.toLowerCase()) ?? [];
    return type === 'TreeNode' || (fields.includes('left') && fields.includes('right'));
  });
  const naryType = pointerTypes.includes('NaryNode') ? 'NaryNode' : undefined;
  const linkedType = pointerTypes.find((type) => {
    const fields = structs.get(type)?.map((field) => field.name.toLowerCase()) ?? [];
    return type === 'ListNode' || (fields.includes('next') && !fields.includes('left'));
  });
  const graphType = pointerTypes.find((type) =>
    structs.get(type)?.some((field) => field.name.toLowerCase() === 'neighbors'),
  );
  let treeRoot = '';
  let naryRoot = '';
  let listRoot = '';
  let graphRoot = '';
  const deleteNodeByIndex = slug === 'prep-linked-lists-delete-node' || slug === 'delete-node';
  const treeSelectorByIndex =
    slug === 'prep-trees-lowest-common-ancestor-of-a-binary-tree' ||
    slug === 'lowest-common-ancestor-of-a-binary-tree';

  if (treeType && Array.isArray(record.tree)) {
    treeRoot = '__runnerTreeRoot';
    setup.push(
      `${treeRoot} := __runnerBuildTree(${goLiteral(record.tree, '[]interface{}', structs)})`,
    );
    const withParent =
      structs.get(treeType)?.some((field) => field.name.toLowerCase() === 'parent') ?? false;
    helpers.push(...goTreeHelpers(treeType, withParent, structs.get(treeType)));
  }
  if (naryType && (Array.isArray(record.nodes) || Array.isArray(record.tree))) {
    naryRoot = '__runnerNaryRoot';
    if (Array.isArray(record.nodes)) {
      const labels = record.nodes.map((node, index) => {
        if (node == null || typeof node !== 'object') return index + 1;
        const item = node as Record<string, unknown>;
        // Match the Python harness: val takes precedence over label.
        const value = Number(item.val ?? item.label);
        return Number.isFinite(value) ? value : index + 1;
      });
      const children = record.nodes.map((node) => {
        if (node == null || typeof node !== 'object') return [];
        const value = (node as Record<string, unknown>).children;
        return Array.isArray(value) ? value.map(Number) : [];
      });
      setup.push(
        `${naryRoot} := __runnerBuildNary(${goLiteral(labels, '[]int', structs)}, ${goLiteral(children, '[][]int', structs)})`,
      );
    } else {
      setup.push(
        `${naryRoot} := __runnerBuildNaryValues(${goLiteral(record.tree, '[]interface{}', structs)})`,
      );
    }
    if (!helpers.some((line) => line.includes('__runnerBuildNary')))
      helpers.push(...goNaryHelpers());
    if (!helpers.some((line) => line.includes('func __runnerNodeInt'))) {
      helpers.unshift(...goTreeHelpers('TreeNode', false).slice(0, 4));
    }
  }
  // Two lists that share a physical suffix ({prefixA, prefixB, shared}): the
  // intersection problems are unanswerable from two independent value lists.
  if (
    linkedType &&
    Array.isArray(record.prefixA) &&
    Array.isArray(record.prefixB) &&
    Array.isArray(record.shared)
  ) {
    setup.push(
      `__runnerSharedTail := __runnerBuildChain(${goLiteral(record.shared, '[]int', structs)}, nil)`,
      `__runnerHeadA := __runnerBuildChain(${goLiteral(record.prefixA, '[]int', structs)}, __runnerSharedTail)`,
      `__runnerHeadB := __runnerBuildChain(${goLiteral(record.prefixB, '[]int', structs)}, __runnerSharedTail)`,
    );
    helpers.push(
      `func __runnerBuildChain(values []int, tail *${linkedType}) *${linkedType} {`,
      '\thead := tail',
      `\tfor i := len(values) - 1; i >= 0; i-- { head = &${linkedType}{Val: values[i], Next: head} }`,
      '\treturn head',
      '}',
    );
    const linkedParams = callable.params
      .map((param, index) => ({ param, index }))
      .filter(({ index }) => callable.paramTypes[index]?.trim().replace(/^\*/, '') === linkedType);
    if (linkedParams.length === 2) {
      const heads = ['__runnerHeadA', '__runnerHeadB'];
      return {
        args: callable.params.map((_param, index) => {
          const linkedAt = linkedParams.findIndex(({ index: at }) => at === index);
          return linkedAt >= 0
            ? heads[linkedAt]!
            : goLiteral(mapped[index], callable.paramTypes[index] ?? '', structs);
        }),
        setup,
        helpers,
      };
    }
  }
  if (linkedType) {
    const linkedNodes = Array.isArray(record.nodes) ? record.nodes : null;
    const values = record.vals ?? record.values ?? record.list ?? linkedNodes;
    if (Array.isArray(values)) {
      listRoot = '__runnerListRoot';
      const fields = structs.get(linkedType)?.map((field) => field.name.toLowerCase()) ?? [];
      const withRandom = fields.includes('random');
      const withPrev = fields.includes('prev');
      // A `loopAt` field points the tail back into the list (cycle samples). It is
      // passed to the builder at run time so every case of a suite shares one
      // helper — a baked-in index made cycle and plain cases need two harnesses.
      const hasLoopAt = Object.prototype.hasOwnProperty.call(record, 'loopAt');
      const loopAt =
        Number.isInteger(record.loopAt) &&
        (record.loopAt as number) >= 0 &&
        (record.loopAt as number) < values.length
          ? (record.loopAt as number)
          : -1;
      const circular = callable.name === 'insert' && record.list === values;
      if (linkedNodes) {
        linkedNodes.forEach((node, index) => {
          const item =
            node != null && typeof node === 'object' ? (node as Record<string, unknown>) : {};
          setup.push(
            `${index === 0 ? `${listRoot} :=` : `__runnerListNode${index} :=`} &${linkedType}{Val: ${Number(item.val) || 0}}`,
          );
        });
        linkedNodes.forEach((node, index) => {
          const item =
            node != null && typeof node === 'object' ? (node as Record<string, unknown>) : {};
          const current = index === 0 ? listRoot : `__runnerListNode${index}`;
          structs.get(linkedType)?.forEach((field) => {
            if (!field.type.includes(`*${linkedType}`)) return;
            const target = Object.entries(item).find(
              ([key]) => key.toLowerCase() === field.name.toLowerCase(),
            )?.[1];
            // Number(null) is 0, which silently wired `random: null` to node 0.
            if (target == null) return;
            const targetIndex = Number(target);
            if (
              !Number.isInteger(targetIndex) ||
              targetIndex < 0 ||
              targetIndex >= linkedNodes.length
            ) {
              return;
            }
            setup.push(
              `${current}.${field.name} = ${targetIndex === 0 ? listRoot : `__runnerListNode${targetIndex}`}`,
            );
          });
        });
      } else {
        setup.push(
          `${listRoot} := __runnerBuildList(${goLiteral(values, '[]int', structs)}${withRandom ? `, ${goLiteral(record.random ?? [], '[]interface{}', structs)}` : ''}${hasLoopAt ? `, ${loopAt}` : ''})`,
        );
        helpers.push(
          `func __runnerBuildList(values []int${withRandom ? ', random []interface{}' : ''}${hasLoopAt ? ', loopAt int' : ''}) *${linkedType} {`,
          `\tif len(values) == 0 { return nil }; nodes := make([]*${linkedType}, len(values))`,
          `\tfor i, value := range values { nodes[i] = &${linkedType}{Val: value}; if i > 0 { nodes[i-1].Next = nodes[i]${withPrev ? '; nodes[i].Prev = nodes[i-1]' : ''} } }`,
          ...(withRandom
            ? [
                '\tfor i, raw := range random { if i >= len(nodes) || raw == nil { continue }; index := __runnerNodeInt(raw); if index >= 0 && index < len(nodes) { nodes[i].Random = nodes[index] } }',
              ]
            : []),
          ...(circular ? ['\tnodes[len(nodes)-1].Next = nodes[0]'] : []),
          ...(hasLoopAt
            ? [
                '\tif loopAt >= 0 && loopAt < len(nodes) { nodes[len(nodes)-1].Next = nodes[loopAt] }',
              ]
            : []),
          '\treturn nodes[0]',
          '}',
        );
        if (deleteNodeByIndex) {
          const next =
            structs.get(linkedType)?.find((field) => field.name.toLowerCase() === 'next')?.name ??
            'Next';
          helpers.push(
            `func __runnerListAt(head *${linkedType}, index int) *${linkedType} {`,
            '\tif index < 0 { panic("delete-node target must be non-negative") }',
            `\tfor index > 0 && head != nil { head = head.${next}; index-- }`,
            `\tif head == nil || head.${next} == nil { panic("delete-node target must reference a non-tail node") }`,
            '\treturn head',
            '}',
          );
        }
      }
      if (withRandom && !helpers.some((line) => line.includes('func __runnerNodeInt'))) {
        helpers.unshift(...goTreeHelpers('TreeNode', false).slice(0, 4));
      }
    }
  }
  if (graphType && Array.isArray(record.adj)) {
    graphRoot = '__runnerGraphRoot';
    setup.push(`${graphRoot} := __runnerBuildGraph(${goLiteral(record.adj, '[][]int', structs)})`);
    helpers.push(
      `func __runnerBuildGraph(adj [][]int) *${graphType} {`,
      `\tif len(adj) == 0 { return nil }; nodes := make([]*${graphType}, len(adj))`,
      `\tfor i := range nodes { nodes[i] = &${graphType}{Label: i} }`,
      '\tfor i, neighbors := range adj { for _, neighbor := range neighbors { if neighbor >= 0 && neighbor < len(nodes) { nodes[i].Neighbors = append(nodes[i].Neighbors, nodes[neighbor]) } } }',
      '\treturn nodes[0]',
      '}',
    );
  }

  const args = callable.params.map((param, index) => {
    const type = callable.paramTypes[index]?.trim() ?? '';
    const lowered = param.toLowerCase();
    let value = mapped[index];
    if (/^(?:n|numcourses)$/.test(lowered) && goRecordValue(record, param) === undefined) {
      const source = record.adj ?? record.matrix ?? record.grid;
      if (Array.isArray(source)) value = source.length;
    }
    if (/^(?:edges|roads|connections|prerequisites)$/.test(lowered) && Array.isArray(record.adj)) {
      const oneIndexed = runnerOneIndexedGraph(slug, callable.name);
      value = runnerAdjacencyEdges(record.adj, param, slug, oneIndexed ? 1 : 0);
    }
    if (lowered === 'start' && runnerOneIndexedGraph(slug, callable.name)) {
      value = Number(record.start) + 1;
    }
    if (lowered === 'queries' && record.src !== undefined && record.dst !== undefined) {
      value = [[record.src, record.dst]];
    }
    if (type === '[][]WEdge' && Array.isArray(record.edges)) value = goWeightedAdjacency(record);
    if (type === '[]uint64' && Array.isArray(record.adj)) {
      value = record.adj.map((neighbors, node) => {
        const indexes = [node, ...(Array.isArray(neighbors) ? neighbors.map(Number) : [])];
        return indexes.reduce((mask, bit) => mask + (bit >= 0 && bit < 52 ? 2 ** bit : 0), 0);
      });
    }
    if (treeRoot && type.replace(/^\*/, '') === treeType) {
      return /^(?:root|tree|head)$/i.test(param)
        ? treeRoot
        : treeSelectorByIndex
          ? `__runnerFindTreeNodeAt(${treeRoot}, ${goLiteral(record.tree, '[]interface{}', structs)}, ${Number(value)})`
          : `__runnerFindTreeNode(${treeRoot}, ${Number(value) || 0})`;
    }
    if (naryRoot && type.replace(/^\*/, '') === naryType) {
      return /^(?:root|tree)$/i.test(param)
        ? naryRoot
        : `__runnerFindNaryNode(${naryRoot}, ${Number(value) || 0})`;
    }
    if (listRoot && type.replace(/^\*/, '') === linkedType) {
      return deleteNodeByIndex ? `__runnerListAt(${listRoot}, ${Number(record.target)})` : listRoot;
    }
    if (graphRoot && type.replace(/^\*/, '') === graphType) return graphRoot;
    if (type === 'Robot' && Array.isArray(record.room)) {
      const start = Array.isArray(record.start) ? record.start : [0, 0];
      helpers.push(
        'type __runnerRobotState struct { room [][]int; row, col, direction int }',
        'func (robot *__runnerRobotState) Move() bool { dirs := [4][2]int{{-1,0},{0,1},{1,0},{0,-1}}; nextRow, nextCol := robot.row+dirs[robot.direction][0], robot.col+dirs[robot.direction][1]; if nextRow < 0 || nextRow >= len(robot.room) || nextCol < 0 || nextCol >= len(robot.room[nextRow]) || robot.room[nextRow][nextCol] == 0 { return false }; robot.row, robot.col = nextRow, nextCol; return true }',
        'func (robot *__runnerRobotState) TurnLeft() { robot.direction = (robot.direction + 3) % 4 }',
        'func (robot *__runnerRobotState) TurnRight() { robot.direction = (robot.direction + 1) % 4 }',
        'func (robot *__runnerRobotState) Clean() { robot.room[robot.row][robot.col] = 2 }',
      );
      return `&__runnerRobotState{room: ${goLiteral(record.room, '[][]int', structs)}, row: ${Number(start[0]) || 0}, col: ${Number(start[1]) || 0}}`;
    }
    if (type === 'Master' && record.secret !== undefined && /type\s+FakeMaster\b/.test(body)) {
      return `&FakeMaster{secret: ${goString(record.secret)}}`;
    }
    if (type === 'BinaryMatrix' && Array.isArray(record.grid)) {
      return `BinaryMatrix{grid: ${goLiteral(record.grid, '[][]int', structs)}}`;
    }
    if (type === '[]*NestedInteger') {
      helpers.push(
        'func __runnerNested(values []interface{}) []*NestedInteger {',
        '\tout := make([]*NestedInteger, 0, len(values)); for _, value := range values { if nested, ok := value.([]interface{}); ok { out = append(out, &NestedInteger{List: __runnerNested(nested)}) } else { out = append(out, &NestedInteger{Integer: true, Val: __runnerNodeInt(value)}) } }; return out',
        '}',
      );
      if (!helpers.some((line) => line.includes('func __runnerNodeInt'))) {
        helpers.unshift(...goTreeHelpers('TreeNode', false).slice(0, 4));
      }
      return `__runnerNested(${goLiteral(value, '[]interface{}', structs)})`;
    }
    if (
      lowered === 'prefix' &&
      Array.isArray(record.matrix) &&
      /func\s+newRangeSumMatrix\b/.test(body)
    ) {
      return `newRangeSumMatrix(${goLiteral(record.matrix, '[][]int', structs)})`;
    }
    if (record.points && Array.isArray(record.points) && /^p\d+$/.test(lowered)) {
      value = record.points[Number(lowered.slice(1)) - 1];
    }
    if (record.intervals && lowered === 'a') {
      value = (record.intervals as unknown[]).map((interval) =>
        Array.isArray(interval) ? interval[0] : interval,
      );
    }
    if (record.intervals && lowered === 'key' && value === undefined) {
      const first = (record.intervals as unknown[])[0];
      value = Array.isArray(first) ? first[1] : 0;
    }
    if (/^(?:input_?map|mapping)$/.test(lowered) && Array.isArray(record.pairs)) {
      value = Object.fromEntries(
        record.pairs.filter(Array.isArray).map((pair) => [String(pair[0]), pair[1]]),
      );
    }
    return goLiteral(value, type, structs);
  });
  return {
    args,
    setup,
    helpers,
    ...(deleteNodeByIndex && listRoot ? { voidEcho: [listRoot] } : {}),
  };
}

/**
 * Reader/writer solver entry points (`Solve...(r io.Reader, w io.Writer)` with
 * array-form ops): feed the shared stdin-style payload through an in-memory
 * reader and print the writer's contents as one JSON string, mirroring the
 * Python harness's StringIO path byte for byte.
 */
function buildGoIoSolverProgram(
  body: string,
  record: Record<string, unknown>,
): RunnableProgramResult | null {
  if (!Array.isArray(record.ops)) return null;
  const solver = goCallables(body).find(
    (callable) =>
      callable.params.length === 2 &&
      /\bReader\b/.test(callable.paramTypes[0] ?? '') &&
      /\bWriter\b/.test(callable.paramTypes[1] ?? ''),
  );
  if (!solver) return null;
  const harness = [
    ...GO_PRINT_HELPERS,
    '',
    'func main() {',
    '\t__runnerBuffer := &__runner_bytes.Buffer{}',
    `\t${solver.name}(__runner_strings.NewReader(${JSON.stringify(ioSolverPayload(record))}), __runnerBuffer)`,
    '\t__runnerPrint(__runnerBuffer.String())',
    '}',
  ].join('\n');
  const source = ['package main', GO_HARNESS_IMPORT, body, goCommonTypes(body), harness]
    .filter(Boolean)
    .join('\n\n');
  return {
    ok: true,
    program: { source: `${source}\n`, harness, stdin: '', entrypoint: solver.name },
  };
}

/**
 * Two-instance methods (`a.DotProduct(b)`): a {nums1, nums2} sample constructs
 * both operands through the reference constructor and prints the pairing
 * method's result. The Python harness mirrors this drive.
 */
function buildGoPairProgram(
  body: string,
  record: Record<string, unknown>,
): RunnableProgramResult | null {
  if (!Array.isArray(record.nums1) || !Array.isArray(record.nums2)) return null;
  const structs = goStructTypes(body);
  const method = goMethods(body).find(
    (candidate) =>
      candidate.params.length === 1 &&
      (candidate.paramTypes[0] ?? '').replace(/^\*/, '') === candidate.owner &&
      candidate.returnType.trim() !== '',
  );
  if (!method) return null;
  const constructor = goCallables(body).find(
    (callable) =>
      callable.params.length === 1 && callable.returnType.replace(/[()*\s]/g, '') === method.owner,
  );
  if (!constructor) return null;
  const secondArg = (method.paramTypes[0] ?? '').startsWith('*')
    ? '&__runnerSecond'
    : '__runnerSecond';
  const harness = [
    ...GO_PRINT_HELPERS,
    '',
    'func main() {',
    `\t__runnerFirst := ${constructor.name}(${goLiteral(record.nums1, constructor.paramTypes[0] ?? '[]int', structs)})`,
    `\t__runnerSecond := ${constructor.name}(${goLiteral(record.nums2, constructor.paramTypes[0] ?? '[]int', structs)})`,
    `\t__runnerPrint(__runnerFirst.${method.name}(${secondArg}))`,
    '}',
  ].join('\n');
  const source = ['package main', GO_HARNESS_IMPORT, body, goCommonTypes(body), harness]
    .filter(Boolean)
    .join('\n\n');
  return {
    ok: true,
    program: {
      source: `${source}\n`,
      harness,
      stdin: '',
      entrypoint: `${method.owner}.${method.name}`,
    },
  };
}

interface GoFileShape {
  kind: 'single' | 'entries' | 'tree';
  /** Argument for the entry point's path/root parameter. */
  rootArg: string;
  /** Setup lines materializing the sample on disk (relative to the run cwd). */
  setup: string[];
}

/** Deterministic listing of what remains under root: dirs get a trailing `/`. */
const GO_LIST_TREE_HELPER: readonly string[] = [
  'func __runnerListTree(root string) []string {',
  '\tout := []string{}',
  '\tvar walk func(dir string)',
  '\twalk = func(dir string) {',
  '\t\titems, err := __runner_os.ReadDir(dir)',
  '\t\tif err != nil { return }',
  '\t\tfor _, item := range items {',
  '\t\t\tpath := dir + "/" + item.Name()',
  '\t\t\tif item.IsDir() { out = append(out, path + "/"); walk(path) } else { out = append(out, path) }',
  '\t\t}',
  '\t}',
  '\tif info, err := __runner_os.Stat(root); err == nil && info.IsDir() { walk(root) }',
  '\treturn out',
  '}',
];

/**
 * Sample shapes that describe a real filesystem: a single file's contents
 * (`text`/`content`), a flat entry list with sizes (`entries`), or a nested
 * directory tree (`root`). The solutions genuinely open paths, so the harness
 * materializes the sample inside the run's working directory. Sizes are
 * applied with Truncate so multi-megabyte fixtures stay sparse.
 */
function goFileShape(record: Record<string, unknown>): GoFileShape | null {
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
      setup: [`__runner_os.WriteFile("__runner_input.txt", []byte(${goString(single)}), 0644)`],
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
        setup.push(`__runner_os.MkdirAll(${goString(path)}, 0755)`);
      } else {
        const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
        if (parent) setup.push(`__runner_os.MkdirAll(${goString(parent)}, 0755)`);
        setup.push(`__runner_os.WriteFile(${goString(path)}, []byte{}, 0644)`);
        const size = Number(item.size) || 0;
        if (size > 0) setup.push(`__runner_os.Truncate(${goString(path)}, ${size})`);
      }
    }
    const first = record.entries[0] as Record<string, unknown>;
    const root = String(first.path ?? '').split('/')[0] ?? '';
    if (!root) return null;
    return { kind: 'entries', rootArg: goString(root), setup };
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
        setup.push(`__runner_os.MkdirAll(${goString(path)}, 0755)`);
        for (const file of Array.isArray(item.files) ? item.files : []) {
          const fileName = String(file);
          if (!fileName || fileName.includes('/')) return false;
          setup.push(
            `__runner_os.WriteFile(${goString(`${path}/${fileName}`)}, []byte("x"), 0644)`,
          );
        }
        for (const child of Array.isArray(item.children) ? item.children : []) {
          if (child == null || typeof child !== 'object') return false;
          if (!emit(child as Record<string, unknown>, path)) return false;
        }
        return true;
      };
      if (!emit(node, '')) return null;
      return { kind: 'tree', rootArg: goString(String(node.name)), setup };
    }
  }
  return null;
}

/**
 * Programs over materialized sample filesystems. Three drive shapes:
 *   - iterator constructors (hasNext/next owners) drain to a list;
 *   - (T, error) entry points print T on success (matching the Python ports'
 *     single return value) and {"error": ...} on failure;
 *   - error-only entry points print the mutated artifact afterwards — the
 *     rewritten file's contents, or the remaining tree listing.
 */
function buildGoFileProgram(
  body: string,
  record: Record<string, unknown>,
  slug?: string,
): RunnableProgramResult | null {
  // Only solutions that really touch the filesystem: `text`/`content` string
  // keys also appear on ordinary string problems, which must not be hijacked.
  if (!/(?<![\w.])os\s*\.\s*[A-Z]/.test(body)) return null;
  const shape = goFileShape(record);
  if (!shape) return null;
  const callables = goCallables(body);
  const methods = goMethods(body);
  const helpers: string[] = [...GO_PRINT_HELPERS];
  const lines: string[] = [...shape.setup];

  const iteratorOwner = methods.find(
    (method) =>
      /^hasnext$/i.test(method.name) &&
      methods.some((other) => other.owner === method.owner && /^next$/i.test(other.name)),
  )?.owner;
  const iteratorConstructor = iteratorOwner
    ? callables.find((callable) => callable.returnType.includes(`*${iteratorOwner}`))
    : undefined;
  if (shape.kind === 'single' && iteratorConstructor && iteratorOwner) {
    const hasNext = methods.find(
      (method) => method.owner === iteratorOwner && /^hasnext$/i.test(method.name),
    )!;
    const next = methods.find(
      (method) => method.owner === iteratorOwner && /^next$/i.test(method.name),
    )!;
    const multi = iteratorConstructor.returnType.trim().startsWith('(');
    lines.push(
      multi
        ? `__runnerIt, __runnerErr := ${iteratorConstructor.name}(${shape.rootArg})`
        : `__runnerIt := ${iteratorConstructor.name}(${shape.rootArg})`,
      ...(multi
        ? [
            'if __runnerErr != nil { __runnerPrint(map[string]interface{}{"error": __runnerErr.Error()}); return }',
          ]
        : []),
      '__runnerOuts := make([]interface{}, 0)',
      `for __runnerIt.${hasNext.name}() { __runnerOuts = append(__runnerOuts, __runnerIt.${next.name}()) }`,
      '__runnerPrint(__runnerOuts)',
    );
  } else {
    const candidates = callables.filter(
      (callable) => callable.params.length === 1 && callable.paramTypes[0]?.trim() === 'string',
    );
    const entry = bestCallable(candidates, record, slug);
    if (!entry) return null;
    const returns = entry.returnType.trim();
    const returnParts =
      returns.startsWith('(') && returns.endsWith(')')
        ? splitTopLevel(returns.slice(1, -1))
        : returns
          ? [returns]
          : [];
    const call = `${entry.name}(${shape.rootArg})`;
    if (returnParts.length === 2 && returnParts[1] === 'error') {
      lines.push(
        `__runnerVal, __runnerErr := ${call}`,
        'if __runnerErr != nil { __runnerPrint(map[string]interface{}{"error": __runnerErr.Error()}); return }',
        '__runnerPrint(__runnerVal)',
      );
    } else if (returnParts.length === 1 && returnParts[0] === 'error') {
      lines.push(
        `__runnerErr := ${call}`,
        'if __runnerErr != nil { __runnerPrint(map[string]interface{}{"error": __runnerErr.Error()}); return }',
      );
      if (shape.kind === 'single') {
        lines.push(
          `__runnerData, _ := __runner_os.ReadFile(${shape.rootArg})`,
          '__runnerPrint(string(__runnerData))',
        );
      } else {
        helpers.push(...GO_LIST_TREE_HELPER);
        lines.push(`__runnerPrint(__runnerListTree(${shape.rootArg}))`);
      }
    } else if (returnParts.length === 1) {
      lines.push(`__runnerPrint(${call})`);
    } else {
      return null;
    }
  }

  const harness = [...helpers, '', 'func main() {', ...lines.map((line) => `\t${line}`), '}'].join(
    '\n',
  );
  const source = ['package main', GO_HARNESS_IMPORT, body, goCommonTypes(body), harness]
    .filter(Boolean)
    .join('\n\n');
  return {
    ok: true,
    program: { source: `${source}\n`, harness, stdin: '', entrypoint: 'file sample' },
  };
}

/**
 * read4-style adapters (`solution(read4) → read(buf, n)`): materialize the
 * sample's chunks as the underlying file, hand the entry point a real read4,
 * and drive the returned reader once per requested length. Each read reports
 * [count, text] so both the byte count and the delivered characters grade.
 */
function buildGoRead4Program(
  body: string,
  record: Record<string, unknown>,
  slug?: string,
): RunnableProgramResult | null {
  if (!slug?.includes('read4')) return null;
  if (!Array.isArray(record.chunks) || !Array.isArray(record.reads)) return null;
  const callable = goCallables(body).find(
    (candidate) =>
      candidate.params.length === 1 &&
      /^func\s*\(/.test(candidate.paramTypes[0]?.trim() ?? '') &&
      /^func\s*\(/.test(candidate.returnType.trim()),
  );
  if (!callable) return null;
  const data = record.chunks.map(String).join('');
  const reads = record.reads.map(Number).filter(Number.isFinite);
  const harness = [
    ...GO_PRINT_HELPERS,
    '',
    'func main() {',
    `\t__runnerData := []byte(${JSON.stringify(data)})`,
    '\t__runnerPos := 0',
    '\t__runnerRead4 := func(buf []byte) int {',
    '\t\tlimit := len(__runnerData) - __runnerPos',
    '\t\tif limit > 4 { limit = 4 }',
    '\t\tif limit > len(buf) { limit = len(buf) }',
    '\t\tcopy(buf, __runnerData[__runnerPos:__runnerPos+limit])',
    '\t\t__runnerPos += limit',
    '\t\treturn limit',
    '\t}',
    `\t__runnerReader := ${callable.name}(__runnerRead4)`,
    '\t__runnerOuts := make([]interface{}, 0)',
    `\tfor _, __runnerN := range []int{${reads.join(', ')}} {`,
    '\t\t__runnerBuf := make([]byte, __runnerN)',
    '\t\t__runnerGot := __runnerReader(__runnerBuf, __runnerN)',
    '\t\t__runnerOuts = append(__runnerOuts, []interface{}{__runnerGot, string(__runnerBuf[:__runnerGot])})',
    '\t}',
    '\t__runnerPrint(__runnerOuts)',
    '}',
  ].join('\n');
  const source = ['package main', GO_HARNESS_IMPORT, body, goCommonTypes(body), harness]
    .filter(Boolean)
    .join('\n\n');
  return {
    ok: true,
    program: { source: `${source}\n`, harness, stdin: '', entrypoint: callable.name },
  };
}

export function buildGoProgram(code: string, input: unknown, slug?: string): RunnableProgramResult {
  const body = stripGoPackage(code);
  if (/func\s+main\s*\(/.test(body)) {
    return {
      ok: true,
      program: {
        source: `package main\n\n${body}\n`,
        harness: 'Your func main() is the entrypoint, so no hidden harness was added.',
        stdin: JSON.stringify(input),
        entrypoint: 'main',
      },
    };
  }

  const fileProgram = buildGoFileProgram(body, goInputRecord(input), slug);
  if (fileProgram) return fileProgram;

  const read4Program = buildGoRead4Program(body, goInputRecord(input), slug);
  if (read4Program) return read4Program;

  const ioProgram = buildGoIoSolverProgram(body, goInputRecord(input));
  if (ioProgram) return ioProgram;

  const pairProgram = buildGoPairProgram(body, goInputRecord(input));
  if (pairProgram) return pairProgram;

  const operationsProgram = buildGoOperationsProgram(body, input, slug);
  if (operationsProgram) return operationsProgram;

  const callable = bestCallable(goCallables(body), input, slug);
  if (!callable) {
    return { ok: false, error: 'No runnable Go function was found in this solution.' };
  }
  const missingArgs = missingHarnessArgsError(callable.params, input);
  if (missingArgs) return { ok: false, error: missingArgs };
  if (callable.paramTypes.some((type) => !type)) {
    return { ok: false, error: `Could not read the parameter types for ${callable.name}.` };
  }

  const structs = goStructTypes(body);
  const plan = buildGoInvocationPlan(body, input, callable, structs, slug);
  const args = plan.args;
  const returns = callable.returnType.trim();
  const returnParts =
    returns.startsWith('(') && returns.endsWith(')')
      ? splitTopLevel(returns.slice(1, -1))
      : returns
        ? [returns]
        : [];
  const invocationSetup = [...plan.setup];
  const callArgs =
    returnParts.length === 0
      ? args.map((arg, index) => {
          const name = `__runnerArg${index}`;
          invocationSetup.push(`${name} := ${arg}`);
          return name;
        })
      : args;
  const call = `${callable.name}(${callArgs.join(', ')})`;
  // Void entry points echo their (mutated) arguments. A robot argument echoes
  // its room grid: the grid is the deterministic outcome of a correct cleaner,
  // while the state struct itself marshals to nothing useful.
  const echoExprs =
    plan.voidEcho ??
    callArgs.map((name, index) =>
      (args[index] ?? '').includes('__runnerRobotState{') ? `${name}.room` : name,
    );
  const record = goInputRecord(input);
  const streamSource = record.stream ?? record.nums;
  const pointerReturn = /^\*([A-Za-z_]\w*)$/.exec(returnParts[0] ?? '')?.[1];
  const evaluateMethod = pointerReturn
    ? goMethods(body).find(
        (method) =>
          method.owner === pointerReturn &&
          method.params.length === 0 &&
          /^evaluate$/i.test(method.name) &&
          method.returnType.trim() !== '',
      )
    : undefined;
  let invocation = `${call}`;
  if (
    returnParts.length === 1 &&
    /^func\s*\(/.test(returnParts[0] ?? '') &&
    Array.isArray(streamSource)
  ) {
    // A returned closure is a stream consumer: drive it with the sample's
    // stream values and print the outputs, like the Python harness does.
    invocation = [
      `__runnerFn := ${call}`,
      '__runnerOuts := make([]interface{}, 0)',
      `for _, __runnerItem := range ${goLiteral(streamSource, '[]int', structs)} { __runnerOuts = append(__runnerOuts, __runnerFn(__runnerItem)) }`,
      '__runnerPrint(__runnerOuts)',
    ].join('\n\t');
  } else if (evaluateMethod) {
    // A returned node exposing a niladic Evaluate() is an expression tree: the
    // gradeable answer is its evaluation, not the tree shape.
    invocation = `__runnerPrint(${call}.${evaluateMethod.name}())`;
  } else if (returnParts.length === 1) invocation = `__runnerPrint(${call})`;
  else if (returnParts.length > 1) {
    const names = returnParts.map((_, index) => `__runnerResult${index}`);
    invocation = `${names.join(', ')} := ${call}\n\t__runnerPrint([]interface{}{${names.join(', ')}})`;
  } else if (callArgs.length === 1) {
    invocation = `${call}\n\t__runnerPrint(${echoExprs[0]})`;
  } else {
    invocation = `${call}\n\t__runnerPrint([]interface{}{${echoExprs.join(', ')}})`;
  }

  const helpers = [...GO_PRINT_HELPERS, ...plan.helpers];
  helpers.push(...goLiteralHelpers(args.join(' '), helpers));

  const mainBody = [...invocationSetup, invocation].join('\n\t');
  const harness = `${helpers.join('\n')}\n\nfunc main() {\n\t${mainBody}\n}`;
  const commonTypes = goCommonTypes(body);
  const source = ['package main', GO_HARNESS_IMPORT, body, commonTypes, harness]
    .filter(Boolean)
    .join('\n\n');
  return {
    ok: true,
    program: { source: `${source}\n`, harness, stdin: '', entrypoint: callable.name },
  };
}

const GO_MAIN_OPEN = 'func main() {';

interface GoCaseParts {
  prefix: string;
  helpers: string;
  body: string;
}

/** Split a single-case Go build into shared prefix, harness helpers, and main body. */
function goCaseParts(program: RunnableProgram): GoCaseParts | null {
  if (program.stdin !== '') return null;
  const { source, harness } = program;
  if (!source.endsWith(`${harness}\n`)) return null;
  const mainAt = harness.lastIndexOf(GO_MAIN_OPEN);
  if (mainAt < 0) return null;
  const rest = harness.slice(mainAt + GO_MAIN_OPEN.length);
  const closeAt = rest.lastIndexOf('}');
  if (closeAt < 0) return null;
  return {
    prefix: source.slice(0, source.length - harness.length - 1),
    helpers: harness.slice(0, mainAt),
    body: rest.slice(0, closeAt),
  };
}

/**
 * One Go program that runs every canonical case: each case's single-run main
 * body becomes __runnerSuiteCaseN and the suite main brackets each call with
 * stdout markers. A panic aborts the run, which the caller detects as a
 * marker mismatch and retries case by case.
 */
export function buildGoSuiteProgram(
  code: string,
  inputs: readonly unknown[],
  slug?: string,
): RunnableProgramResult {
  const parts: GoCaseParts[] = [];
  for (const input of inputs) {
    const built = buildGoProgram(code, input, slug);
    if (!built.ok) return built;
    const casePart = goCaseParts(built.program);
    if (!casePart) {
      return { ok: false, error: 'This Go solution runs its own main, so cases run one by one.' };
    }
    parts.push(casePart);
  }
  const [first] = parts;
  if (!first) return { ok: false, error: 'The suite has no runnable cases.' };
  if (parts.some((part) => part.prefix !== first.prefix || part.helpers !== first.helpers)) {
    return { ok: false, error: 'Suite cases need different harnesses, so cases run one by one.' };
  }
  const caseFunctions = parts.map(
    (part, index) => `func __runnerSuiteCase${index}() {${part.body}}`,
  );
  const mainLines = parts.flatMap((_, index) => [
    `\t__runner_fmt.Println(${JSON.stringify(suiteCaseMarker(index, 'BEGIN'))})`,
    `\t__runnerSuiteRun(__runnerSuiteCase${index})`,
    `\t__runner_fmt.Println(${JSON.stringify(suiteCaseMarker(index, 'END'))})`,
  ]);
  const harness = [
    first.helpers.trimEnd(),
    caseFunctions.join('\n\n'),
    [
      'func __runnerSuiteRun(run func()) {',
      '\toriginal, err := __runner_os.Getwd()',
      '\tif err != nil { panic("runner suite isolation getwd failed: " + err.Error()) }',
      '\tdirectory, err := __runner_os.MkdirTemp("", "linear-learn-suite-")',
      '\tif err != nil { panic("runner suite isolation mkdir failed: " + err.Error()) }',
      '\tif err = __runner_os.Chdir(directory); err != nil {',
      '\t\t__runner_os.RemoveAll(directory)',
      '\t\tpanic("runner suite isolation chdir failed: " + err.Error())',
      '\t}',
      '\tdefer func() {',
      '\t\tif err := __runner_os.Chdir(original); err != nil { panic("runner suite isolation restore failed: " + err.Error()) }',
      '\t\tif err := __runner_os.RemoveAll(directory); err != nil { panic("runner suite isolation cleanup failed: " + err.Error()) }',
      '\t}()',
      '\trun()',
      '}',
    ].join('\n'),
    `func main() {\n${mainLines.join('\n')}\n}`,
  ]
    .filter(Boolean)
    .join('\n\n');
  return {
    ok: true,
    program: {
      source: `${first.prefix}${harness}\n`,
      harness,
      stdin: '',
      entrypoint: `suite of ${countLabel(inputs.length, 'case')}`,
    },
  };
}
