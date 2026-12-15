/** Python harness: operation-sequence driver and single-call program assembly. */

import { bestCallable, inputArgs, normalizedOperationName, splitTopLevel } from './callables';
import {
  goInputRecord,
  goRecordValue,
  goWeightedAdjacency,
  ioSolverPayload,
  runnerAdjacencyEdges,
  runnerOneIndexedGraph,
  synthesizedOps,
} from './inputShapes';
import { countLabel } from '../../utils/plural';
import { scriptCallables } from './script';
import {
  SUITE_MARKER_BEGIN_CLOSE,
  SUITE_MARKER_END_CLOSE,
  SUITE_MARKER_ERROR_CLOSE,
  SUITE_MARKER_OPEN,
} from './suiteMarkers';
import type { PythonCallable, RunnableProgramResult } from './types';

/**
 * Injected result serializer: mirrors Go's json.Marshal for the shared node
 * structs (same exported key names: Val/Next/Left/Right/Children/…) and
 * decodes bytes to UTF-8 strings, so Python Run output and the Go-derived
 * judge expectations agree. A back-edge on the current recursion path raises
 * ValueError so the run exits nonzero — matching Go's "encountered a cycle"
 * marshal error instead of silently misrepresenting the structure — and the
 * recursion limit is raised so deep-but-acyclic structures serialize like Go
 * rather than tripping Python's default 1000-frame cap. Empty
 * Children/Neighbors lists print as null because Go references build those
 * slices with append and leave leaves nil.
 *
 * `__runner_output` is the shared print encoding: the plain serializer first
 * (existing judge expectations were generated from it), and on the two failure
 * modes json can't represent — a cycle (Random/Prev/Parent back-references,
 * circular lists, graphs) or a non-string dict key — the same deterministic
 * id-graph fallback the Go harness emits from __runnerCyclicEncode: nodes
 * numbered in first-visit order walking attrs in the fixed tuple order, node
 * references becoming ids, wrapped in {"__cyclic": [...nodes], "value": ...}.
 * Dicts encode with sorted keys — plain (string/int) keys as a JSON object,
 * anything else as sorted [key, value] pairs, matching the Go map fallback.
 */
const PYTHON_SERIALIZE_LINES: readonly string[] = [
  'import sys as __runner_sys',
  '__runner_sys.setrecursionlimit(max(__runner_sys.getrecursionlimit(), 100000))',
  '__runner_node_attrs = (("val", "Val"), ("label", "Label"), ("next", "Next"), ("prev", "Prev"), ("left", "Left"), ("right", "Right"), ("parent", "Parent"), ("child", "Child"), ("children", "Children"), ("random", "Random"), ("neighbors", "Neighbors"))',
  'def __runner_fields(value):',
  '    fields = getattr(value, "__dict__", None)',
  '    if isinstance(fields, dict): return fields',
  '    slots = getattr(type(value), "__slots__", None)',
  '    if slots is None: return None',
  '    if isinstance(slots, str): slots = (slots,)',
  '    try:',
  '        return {name: getattr(value, name) for name in slots if hasattr(value, name)}',
  '    except TypeError: return None',
  'def __runner_serialize(value, path=None):',
  '    if isinstance(value, (bytes, bytearray)): return value.decode("utf-8", "replace")',
  '    if isinstance(value, (list, tuple, dict)):',
  '        if path is None: path = set()',
  '        if id(value) in path: raise ValueError("cycle in result structure")',
  '        path.add(id(value))',
  '        try:',
  '            if isinstance(value, dict):',
  '                return {(key.decode("utf-8", "replace") if isinstance(key, (bytes, bytearray)) else key): __runner_serialize(item, path) for key, item in value.items()}',
  '            return [__runner_serialize(item, path) for item in value]',
  '        finally: path.discard(id(value))',
  '    fields = __runner_fields(value)',
  '    if not isinstance(fields, dict) or not type(value).__name__.endswith("Node"): return value',
  '    if "val" not in fields and "label" not in fields: return value',
  '    if path is None: path = set()',
  '    if id(value) in path: raise ValueError("cycle in result structure")',
  '    path.add(id(value))',
  '    node = {}',
  '    for attr, key in __runner_node_attrs:',
  '        if attr not in fields: continue',
  '        item = __runner_serialize(fields[attr], path)',
  '        if item == [] and key in ("Children", "Neighbors"): item = None',
  '        node[key] = item',
  '    path.discard(id(value))',
  '    return node',
  'def __runner_cyclic_encode(value):',
  '    nodes = []',
  '    ids = {}',
  '    def is_node(item):',
  '        fields = __runner_fields(item)',
  '        return isinstance(fields, dict) and any(attr in fields for attr, _ in __runner_node_attrs)',
  '    def walk(item):',
  '        if isinstance(item, (bytes, bytearray)): return item.decode("utf-8", "replace")',
  '        if isinstance(item, (list, tuple)): return [walk(entry) for entry in item]',
  '        if isinstance(item, dict):',
  '            entries = []',
  '            for key in item:',
  '                encoded_key = walk(key)',
  '                if isinstance(encoded_key, str): text, plain = encoded_key, True',
  '                else:',
  '                    text = __runner_json.dumps(encoded_key, default=str, separators=(",", ":"))',
  '                    plain = isinstance(encoded_key, int) and not isinstance(encoded_key, bool)',
  '                entries.append((text, plain, key))',
  '            entries.sort(key=lambda entry: entry[0])',
  '            if all(entry[1] for entry in entries):',
  '                return {entry[0]: walk(item[entry[2]]) for entry in entries}',
  '            return [[walk(entry[2]), walk(item[entry[2]])] for entry in entries]',
  '        if is_node(item):',
  '            if id(item) in ids: return ids[id(item)]',
  '            node_id = len(nodes)',
  '            ids[id(item)] = node_id',
  '            nodes.append(None)',
  '            fields = __runner_fields(item)',
  '            record = {}',
  '            for attr, key in __runner_node_attrs:',
  '                if attr not in fields: continue',
  '                encoded = walk(fields[attr])',
  '                if encoded == [] and key in ("Children", "Neighbors"): encoded = None',
  '                record[key] = encoded',
  '            nodes[node_id] = record',
  '            return node_id',
  '        return item',
  '    encoded = walk(value)',
  '    if not nodes: return encoded',
  '    return {"__cyclic": nodes, "value": encoded}',
  'def __runner_deep_json(value):',
  '    out = []',
  '    stack = [("value", value)]',
  '    while stack:',
  '        kind, item = stack.pop()',
  '        if kind == "raw":',
  '            out.append(item)',
  '            continue',
  '        if isinstance(item, dict):',
  '            out.append("{")',
  '            entries = list(item.items())',
  '            stack.append(("raw", "}"))',
  '            for index in range(len(entries) - 1, -1, -1):',
  '                key, entry = entries[index]',
  '                stack.append(("value", entry))',
  '                stack.append(("raw", ":"))',
  '                key_json = __runner_json.dumps({key: None}, default=str, separators=(",", ":"))',
  '                stack.append(("raw", key_json[1:-6]))',
  '                if index > 0: stack.append(("raw", ","))',
  '            continue',
  '        if isinstance(item, (list, tuple)):',
  '            out.append("[")',
  '            stack.append(("raw", "]"))',
  '            for index in range(len(item) - 1, -1, -1):',
  '                stack.append(("value", item[index]))',
  '                if index > 0: stack.append(("raw", ","))',
  '            continue',
  '        out.append(__runner_json.dumps(item, default=str, separators=(",", ":")))',
  '    return "".join(out)',
  'def __runner_output(value):',
  '    try:',
  '        encoded = __runner_serialize(value)',
  '        try: return __runner_json.dumps(encoded, default=str, separators=(",", ":"))',
  '        except RecursionError: return __runner_deep_json(encoded)',
  '    except (ValueError, TypeError):',
  '        return __runner_json.dumps(__runner_cyclic_encode(value), default=str, separators=(",", ":"))',
];

/**
 * Runtime void-detection for the ops driver. Go's ops harness only records
 * outputs for methods that declare a return type, so a Python method whose
 * body never returns a value must run without an appended output. The ast
 * module answers exactly where a text scan misreads docstrings, column-0
 * comments, and nested defs: a method is value-returning iff its own body
 * (not descending into nested defs/lambdas) contains a return with a
 * non-None value. Returns None when parsing fails so the driver falls back
 * to recording everything — detection never breaks a run.
 */
const PYTHON_VOID_SCAN_LINES: readonly string[] = [
  'def __runner_value_methods(source, owner):',
  '    try:',
  '        import ast',
  '        def returns_value(node):',
  '            for child in ast.iter_child_nodes(node):',
  '                if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)): continue',
  '                if isinstance(child, ast.Return) and child.value is not None and not (isinstance(child.value, ast.Constant) and child.value.value is None): return True',
  '                if returns_value(child): return True',
  '            return False',
  '        for node in ast.parse(source).body:',
  '            if isinstance(node, ast.ClassDef) and node.name == owner:',
  '                return {item.name for item in node.body if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)) and returns_value(item)}',
  '    except Exception:',
  '        return None',
  '    return None',
  'def __runner_record(name, result):',
  '    if __runner_returning is None or name in __runner_returning: __runner_outputs.append(result)',
];

/**
 * `__RunnerRobot` and `__runner_convert` — the shared input materializer that
 * turns JSON sample values into the node/graph/robot objects a solution's
 * signature expects. One constant so the single-call harness and the operations
 * driver build inputs identically; it expects `__runner_context`,
 * `__runner_entrypoint`, and `__runner_node_cache` to be defined first.
 */
const PYTHON_CONVERT_LINES: readonly string[] = [
  'class __RunnerRobot:',
  '    def __init__(self, room, start): self.room = room; self.row = start[0]; self.col = start[1]; self.direction = 0',
  '    def move(self):',
  '        dirs = ((-1, 0), (0, 1), (1, 0), (0, -1)); nr = self.row + dirs[self.direction][0]; nc = self.col + dirs[self.direction][1]',
  '        if nr < 0 or nr >= len(self.room) or nc < 0 or nc >= len(self.room[nr]) or self.room[nr][nc] == 0: return False',
  '        self.row, self.col = nr, nc; return True',
  '    def turn_left(self): self.direction = (self.direction + 3) % 4',
  '    def turn_right(self): self.direction = (self.direction + 1) % 4',
  '    def clean(self): self.room[self.row][self.col] = 2',
  '    def turnLeft(self): self.turn_left()',
  '    def turnRight(self): self.turn_right()',
  'def __runner_convert(value, hint, name=""):',
  '    hint = (hint or "").replace("typing.", "").replace(" ", "").replace("\\\"", "").replace("\'", "")',
  '    if value is None: return None',
  '    if hint.startswith("Optional[") and hint.endswith("]"): return __runner_convert(value, hint[9:-1], name)',
  // PEP 604 unions: `TreeNode | None` must resolve like Optional[TreeNode].
  '    if "|" in hint:',
  '        parts = [part for part in hint.split("|") if part != "None"]',
  '        if len(parts) == 1: return __runner_convert(value, parts[0], name)',
  '    if (hint.startswith("List[") or hint.startswith("list[")) and hint.endswith("]"):',
  '        inner = hint[hint.index("[")+1:-1]; return [__runner_convert(item, inner, name) for item in value]',
  '    if hint.startswith("Dict[") or hint.startswith("dict[") or hint.startswith("Mapping["): return value',
  '    base = hint.split("[")[0] if hint else ""',
  '    if not base and name in ("root", "tree", "p", "q"): base = next((item for item in ("TreeNode", "treeNode", "Node", "NaryNode") if item in globals()), "")',
  '    if not base and name in ("head", "l1", "l2"): base = next((item for item in ("ListNode", "RandomNode", "DLLNode", "MultilevelNode", "Node") if item in globals()), "")',
  '    if not base and name in ("src", "source") and "GraphNode" in globals(): base = "GraphNode"',
  '    if not base and name == "bm" and "BinaryMatrix" in globals(): base = "BinaryMatrix"',
  '    if base == "Robot" and isinstance(value, list): return __RunnerRobot(value, __runner_context.get("start", [0, 0]))',
  // Mirrors Go's FakeMaster special: a `master` param scores guesses against
  // the sample's secret word.
  '    if name == "master" and isinstance(__runner_context, dict) and isinstance(__runner_context.get("secret"), str):',
  '        class __RunnerMaster:',
  '            def __init__(self, secret): self.secret = secret',
  '            def guess(self, word): return sum(a == b for a, b in zip(word, self.secret))',
  '            def Guess(self, word): return self.guess(word)',
  '        return __RunnerMaster(__runner_context["secret"])',
  '    cls = globals().get(base)',
  '    if cls is None: return value',
  // Mirrors Go __runnerNested: raw JSON nesting becomes NestedInteger objects
  // built through the port's (integer, val, list) constructor shape.
  '    if base == "NestedInteger":',
  '        if isinstance(value, list):',
  '            try: return cls(False, 0, [__runner_convert(item, "NestedInteger", name) for item in value])',
  '            except TypeError: return value',
  '        try: return cls(True, value)',
  '        except TypeError: return value',
  '    global __runner_node_cache',
  '    if name in ("p", "q", "a", "b") and not isinstance(value, (list, dict)) and isinstance(__runner_context, dict) and ("tree" in __runner_context or "nodes" in __runner_context):',
  '        if __runner_node_cache is None: __runner_convert(__runner_context.get("tree", __runner_context.get("nodes", [])), base, "root")',
  '        if __runner_tree_selector_by_index and isinstance(value, int) and not isinstance(value, bool):',
  '            if 0 <= value < len(__runner_node_cache or []) and __runner_node_cache[value] is not None: return __runner_node_cache[value]',
  '            raise ValueError("tree selector must reference a non-null serialized index")',
  // The index fallback mirrors Go __runnerFindTreeNode: value match first, then
  // an index into the NON-NULL node list (null slots must not shift indexes).
  '        pool = [node for node in __runner_node_cache or [] if node is not None]',
  '        if pool:',
  '            found = next((node for node in pool if getattr(node, "val", getattr(node, "label", None)) == value), None)',
  '            return found or (pool[value] if isinstance(value, int) and 0 <= value < len(pool) else pool[0])',
  '    if base == "GraphNode" and isinstance(value, list):',
  '        nodes = [cls(index) for index in range(len(value))]',
  '        for index, neighbors in enumerate(value): nodes[index].neighbors = [nodes[item] for item in neighbors if isinstance(item, int) and 0 <= item < len(nodes)]',
  '        return nodes[0] if nodes else None',
  '    if isinstance(value, list) and (base.endswith("Node") or base in ("TreeNode", "ListNode")):',
  // Numeric-string labels coerce like Go Number(): node values must compare
  // equal to integer selectors and marshal as numbers on both sides.
  '        def __runner_scalar(raw):',
  '            if isinstance(raw, str):',
  '                try: return int(raw)',
  '                except ValueError:',
  '                    try: return float(raw)',
  '                    except ValueError: return raw',
  '            return raw',
  '        nodes = [None if item is None else cls(__runner_scalar(item.get("val", item.get("label", 0))) if isinstance(item, dict) else item) for item in value]',
  '        is_tree = name in ("root", "tree") or "tree" in base.lower()',
  '        first = next((node for node in nodes if node is not None), None)',
  // Binary trees wire BFS-style like Go __runnerBuildTree: interior nulls
  // consume child slots without shifting later values to heap positions.
  '        binary_tree = is_tree and first is not None and hasattr(first, "left") and not any(isinstance(item, dict) for item in value)',
  '        for index, item in enumerate(value):',
  '            if nodes[index] is None: continue',
  '            if isinstance(item, dict):',
  '                for field in ("next", "random", "child", "left", "right", "parent"):',
  '                    target = item.get(field)',
  '                    if isinstance(target, int) and 0 <= target < len(nodes) and hasattr(nodes[index], field): setattr(nodes[index], field, nodes[target])',
  '                children = item.get("children")',
  '                if isinstance(children, list) and hasattr(nodes[index], "children"): nodes[index].children = [nodes[target] for target in children if isinstance(target, int) and 0 <= target < len(nodes)]',
  '            elif is_tree and not binary_tree:',
  '                left, right = index * 2 + 1, index * 2 + 2',
  // NaryNode-style classes (children list, no left/right) take the same
  // heap->children mapping as Go's __runnerBuildNaryValues.
  '                if hasattr(nodes[index], "children") and not hasattr(nodes[index], "left"): nodes[index].children = [nodes[heir] for heir in (left, right) if heir < len(nodes) and nodes[heir] is not None]',
  '            elif not is_tree and index > 0 and nodes[index - 1] is not None and hasattr(nodes[index - 1], "next"):',
  '                nodes[index - 1].next = nodes[index]',
  '                if hasattr(nodes[index], "prev"): nodes[index].prev = nodes[index - 1]',
  '        if binary_tree:',
  '            queue = [nodes[0]] if nodes[0] is not None else []',
  '            cursor = 1',
  '            while cursor < len(nodes) and queue:',
  '                node = queue.pop(0)',
  '                for side in ("left", "right"):',
  '                    if cursor >= len(nodes): break',
  '                    child = nodes[cursor]',
  '                    cursor += 1',
  '                    if child is None: continue',
  '                    setattr(node, side, child)',
  '                    if hasattr(child, "parent"): child.parent = node',
  '                    queue.append(child)',
  // Flat val lists with a sibling random-index array take the same wiring as
  // Go __runnerBuildList's withRandom pass.
  '        if not is_tree and isinstance(__runner_context, dict) and isinstance(__runner_context.get("random"), list):',
  '            for index, raw in enumerate(__runner_context["random"]):',
  '                if not isinstance(raw, int) or isinstance(raw, bool) or index >= len(nodes): continue',
  '                if 0 <= raw < len(nodes) and nodes[index] is not None and hasattr(nodes[index], "random"): nodes[index].random = nodes[raw]',
  '        if __runner_entrypoint == "insert" and nodes and nodes[-1] is not None and hasattr(nodes[-1], "next"): nodes[-1].next = nodes[0]',
  // A `loopAt` index points the tail back into the list, matching Go
  // __runnerBuildList's cycle-sample wiring.
  '        __runner_loop_at = __runner_context.get("loopAt") if isinstance(__runner_context, dict) else None',
  '        if not is_tree and isinstance(__runner_loop_at, int) and not isinstance(__runner_loop_at, bool):',
  '            if nodes and 0 <= __runner_loop_at < len(nodes) and nodes[-1] is not None and hasattr(nodes[-1], "next"): nodes[-1].next = nodes[__runner_loop_at]',
  '        __runner_node_cache = nodes',
  '        return nodes[0] if nodes else None',
  '    if isinstance(value, dict):',
  '        try: return cls(**value)',
  '        except TypeError:',
  '            try: return cls(*value.values())',
  '            except TypeError: return value',
  '    if isinstance(value, list):',
  '        try: return cls(value)',
  '        except TypeError:',
  '            try: return cls(*value)',
  '            except TypeError: return value',
  '    try: return cls(value)',
  '    except TypeError: return value',
];

function buildPythonOperationsProgram(
  code: string,
  input: unknown,
  callables: PythonCallable[],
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
  const byOwner = new Map<string, PythonCallable[]>();
  callables.forEach((callable) => {
    if (!callable.owner) return;
    byOwner.set(callable.owner, [...(byOwner.get(callable.owner) ?? []), callable]);
  });
  const operationName = (operation: unknown) => {
    if (Array.isArray(operation)) return String(operation[0] ?? '');
    if (operation != null && typeof operation === 'object') {
      const item = operation as Record<string, unknown>;
      return String(item.kind ?? item.op ?? item.name ?? item.method ?? '');
    }
    return String(operation ?? '');
  };
  const aliases: Record<string, readonly string[]> = {
    m: ['union', 'merge'],
    q: ['size_of', 'size', 'find'],
    startswith: ['starts_with'],
  };
  // Mirrors the Go ops driver's matching: an exact normalized name wins, then
  // an alias, then a prefix match only when it is unambiguous (enq → enqueue).
  const resolveMethod = (methods: PythonCallable[], wanted: string) => {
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
  const candidates = [...byOwner.entries()]
    .map(([owner, methods]) => ({
      owner,
      methods,
      score: operations.filter(
        (operation) =>
          resolveMethod(methods, normalizedOperationName(operationName(operation))) !== undefined,
      ).length,
    }))
    .sort((a, b) => b.score - a.score)[0];
  if (!candidates || candidates.score === 0) return null;
  const classStart = code.search(new RegExp(`^class\\s+${candidates.owner}\\b`, 'm'));
  const classTail = classStart >= 0 ? code.slice(classStart) : '';
  const nextTopLevel = classTail.slice(1).search(/^class\s+|^def\s+/m);
  const classBlock = nextTopLevel >= 0 ? classTail.slice(0, nextTopLevel + 1) : classTail;
  // Any indentation (2 spaces and tabs are valid Python), and a lazy capture up
  // to the signature's own `):` so a default like `=(1, 2)` does not cut it short.
  // A nested class defines __init__ first and deeper; the outer constructor is
  // the shallowest match, otherwise MinStack() would be called with the node's
  // arguments.
  const initSignatures = [
    ...classBlock.matchAll(/^([ \t]+)def\s+__init__\s*\(([\s\S]*?)\)\s*(?:->[^:\n]+)?\s*:/gm),
  ];
  let outerInit: RegExpMatchArray | undefined;
  for (const match of initSignatures) {
    if (!outerInit || match[1]!.length < outerInit[1]!.length) outerInit = match;
  }
  const initParams = splitTopLevel(outerInit?.[2] ?? '')
    .map((param) => param.split(/[:=]/, 1)[0]?.trim() ?? '')
    .filter((param) => param && param !== 'self' && param !== 'cls');
  const initArgs = inputArgs(input, initParams);
  // Void-ness is decided at runtime by the injected ast scan (the learner
  // source is embedded as a constant because __file__ is absent under
  // `python -c` and points at the wrapper in suite exec runs).
  const lines = [
    'import json as __runner_json',
    ...PYTHON_SERIALIZE_LINES,
    ...PYTHON_VOID_SCAN_LINES,
    // The convert pass gives node-typed constructors (BST iterators built from
    // a `tree` sample) the same materialized inputs as single-call programs.
    `__runner_context = __runner_json.loads(${JSON.stringify(JSON.stringify(input))})`,
    '__runner_entrypoint = ""',
    '__runner_node_cache = None',
    '__runner_tree_selector_by_index = False',
    ...PYTHON_CONVERT_LINES,
    `__runner_returning = __runner_value_methods(__runner_json.loads(${JSON.stringify(JSON.stringify(code))}), ${JSON.stringify(candidates.owner)})`,
    `__runner_init_args = [__runner_convert(value, "", name) for value, name in zip(__runner_json.loads(${JSON.stringify(JSON.stringify(initArgs))}), ${JSON.stringify(initParams)})]`,
    `__runner_target = ${candidates.owner}(*__runner_init_args)`,
    '__runner_outputs = []',
  ];
  operations.forEach((operation) => {
    const method = resolveMethod(
      candidates.methods,
      normalizedOperationName(operationName(operation)),
    );
    if (!method) return;
    let args: unknown[];
    if (Array.isArray(operation)) args = operation.slice(1);
    else if (operation != null && typeof operation === 'object') {
      args = inputArgs(operation, method.params);
    } else args = [];
    const call = `__runner_target.${method.name}(*__runner_json.loads(${JSON.stringify(JSON.stringify(args))}))`;
    lines.push(`__runner_record(${JSON.stringify(method.name)}, ${call})`);
  });
  lines.push('print(__runner_output(__runner_outputs))');
  const harness = lines.join('\n');
  return {
    ok: true,
    program: {
      source: `${code.trim()}\n\n${harness}\n`,
      harness,
      stdin: '',
      entrypoint: `${candidates.owner} operations`,
    },
  };
}

export function buildPythonProgram(
  code: string,
  input: unknown,
  slug?: string,
): RunnableProgramResult {
  if (/^\s*if\s+__name__\s*==\s*['"]__main__['"]/m.test(code)) {
    return {
      ok: true,
      program: {
        source: code,
        harness: 'This solution already defines a __main__ entrypoint.',
        stdin: JSON.stringify(input),
        entrypoint: '__main__',
      },
    };
  }
  const callables = scriptCallables(code, 'python') as PythonCallable[];
  const record = goInputRecord(input);
  // A reader/writer solver with array-form ops outranks the ops driver: the
  // sample IS this entry point's stdin transcript (mirrors the Go io program).
  const ioSolver = Array.isArray(record.ops)
    ? callables.find(
        (candidate) =>
          !candidate.owner &&
          candidate.params.length === 2 &&
          candidate.params[0]?.toLowerCase() === 'r' &&
          candidate.params[1]?.toLowerCase() === 'w',
      )
    : undefined;
  if (!ioSolver) {
    const operationsProgram = buildPythonOperationsProgram(code, input, callables, slug);
    if (operationsProgram) return operationsProgram;
  }
  const callable = ioSolver ?? bestCallable(callables, input, slug);
  if (!callable) return { ok: false, error: 'No runnable Python function was found.' };
  const deleteNodeByIndex =
    (slug === 'prep-linked-lists-delete-node' || slug === 'delete-node') &&
    callable.params.length === 1 &&
    Array.isArray(record.list);
  const treeSelectorByIndex =
    slug === 'prep-trees-lowest-common-ancestor-of-a-binary-tree' ||
    slug === 'lowest-common-ancestor-of-a-binary-tree';
  const signature = new RegExp(
    `def\\s+${callable.name}\\s*\\(([\\s\\S]*?)\\)\\s*(?:->[^:]+)?\\s*:`,
  ).exec(code)?.[1];
  const defaults = signature
    ? splitTopLevel(signature)
        .filter((param) => !/^\s*(?:self|cls)\b/.test(param))
        .map((param) => param.includes('='))
    : callable.params.map(() => false);
  const args = inputArgs(input, callable.params).map((rawValue, index) => {
    const name = callable.params[index]?.toLowerCase() ?? '';
    const type = callable.paramTypes[index] ?? '';
    let value = rawValue;
    if (
      /^(?:n|num_courses)$/.test(name) &&
      goRecordValue(record, callable.params[index] ?? '') === undefined
    ) {
      const source = record.adj ?? record.matrix ?? record.grid;
      if (Array.isArray(source)) value = source.length;
    }
    if (/^(?:edges|roads|connections|prerequisites)$/.test(name) && Array.isArray(record.adj)) {
      const oneIndexed = runnerOneIndexedGraph(slug, callable.name);
      value = runnerAdjacencyEdges(
        record.adj,
        callable.params[index] ?? '',
        slug,
        oneIndexed ? 1 : 0,
      );
    }
    if (name === 'start' && runnerOneIndexedGraph(slug, callable.name)) {
      value = Number(record.start) + 1;
    }
    if (name === 'queries' && record.src !== undefined && record.dst !== undefined) {
      value = [[record.src, record.dst]];
    }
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
    if (/WEdge/.test(type) && Array.isArray(record.edges)) value = goWeightedAdjacency(record);
    if (record.points && Array.isArray(record.points) && /^p\d+$/.test(name)) {
      const point = record.points[Number(name.slice(1)) - 1];
      value =
        point != null && typeof point === 'object' && !Array.isArray(point)
          ? Object.values(point as Record<string, unknown>)
          : point;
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
    if (/^(?:dict_map|dictionary|mapping)$/.test(name) && value === undefined) {
      value = Object.fromEntries(
        Array.from({ length: 26 }, (_, item) => [String(item + 1), String.fromCharCode(97 + item)]),
      );
    }
    // Mirrors Go's []uint64 adjacency→bitmask conversion for subset-component.
    if (slug?.endsWith('subset-component') && Array.isArray(record.adj) && value === record.adj) {
      value = record.adj.map((neighbors, node) => {
        const indexes = [node, ...(Array.isArray(neighbors) ? neighbors.map(Number) : [])];
        return indexes.reduce(
          (mask: number, bit) => mask + (bit >= 0 && bit < 52 ? 2 ** bit : 0),
          0,
        );
      });
    }
    if (/^(?:input_map|mapping)$/.test(name) && Array.isArray(record.pairs)) {
      value = Object.fromEntries(
        record.pairs.filter(Array.isArray).map((pair) => [String(pair[0]), pair[1]]),
      );
    }
    if (/^(?:List|list)\[(?:List|list|Tuple|tuple)\b/.test(type) && Array.isArray(value)) {
      value = value.map((item) =>
        item != null && typeof item === 'object' && !Array.isArray(item)
          ? Object.values(item as Record<string, unknown>)
          : item,
      );
    }
    if (
      /^(?:Tuple|tuple)\b/.test(type) &&
      value != null &&
      typeof value === 'object' &&
      !Array.isArray(value)
    ) {
      value = Object.values(value as Record<string, unknown>);
    }
    return value;
  });
  while (args.length > 0 && args[args.length - 1] === undefined && defaults[args.length - 1]) {
    args.pop();
  }
  const argumentTypes = callable.paramTypes.slice(0, args.length);
  const argumentNames = callable.params.slice(0, args.length);
  const pythonCallable = callable as PythonCallable;
  let target = pythonCallable.owner
    ? `${pythonCallable.owner}().${pythonCallable.name}`
    : pythonCallable.name;
  if (pythonCallable.owner === 'BSTIterator' && Array.isArray(record.tree)) {
    target = `BSTIterator(__runner_convert(__runner_context["tree"], "TreeNode", "root")).${pythonCallable.name}`;
  }
  const ioOperations =
    callable.params.length === 2 &&
    callable.params[0]?.toLowerCase() === 'r' &&
    callable.params[1]?.toLowerCase() === 'w' &&
    Array.isArray(record.ops);
  // Two lists that share a physical suffix — same wiring as the Go plan's
  // __runnerBuildChain path for the intersection problems.
  const sharedSuffix =
    !ioOperations &&
    callable.params.length >= 2 &&
    Array.isArray(record.prefixA) &&
    Array.isArray(record.prefixB) &&
    Array.isArray(record.shared);
  const ioPayload = ioOperations ? ioSolverPayload(record) : '';
  // Sample shapes describing a real filesystem (single file contents, an entry
  // list with sizes, or a nested tree), mirroring buildGoFileProgram. Gated on
  // the solution really doing file I/O so ordinary `text`/`content` string
  // samples are never hijacked into paths.
  const touchesFilesystem = /\bopen\s*\(|(?<![\w.])os\s*\.|\bpathlib\b|\bPath\s*\(/.test(code);
  const fileShape = !touchesFilesystem
    ? null
    : typeof record.text === 'string' || typeof record.content === 'string'
      ? ('single' as const)
      : Array.isArray(record.entries) && record.entries.length > 0
        ? ('entries' as const)
        : record.root != null &&
            typeof record.root === 'object' &&
            !Array.isArray(record.root) &&
            Array.isArray((record.root as Record<string, unknown>).children)
          ? ('tree' as const)
          : null;
  const fileRoot =
    fileShape === 'single'
      ? '__runner_input.txt'
      : fileShape === 'entries'
        ? (String(
            (record.entries as unknown[])[0] != null
              ? ((record.entries as Record<string, unknown>[])[0]?.path ?? '')
              : '',
          ).split('/')[0] ?? '')
        : fileShape === 'tree'
          ? String((record.root as Record<string, unknown>).name ?? '')
          : '';
  const fileIteratorCallable =
    fileShape === 'single'
      ? callables.find(
          (candidate) => candidate.owner && normalizedOperationName(candidate.name) === 'hasnext',
        )
      : undefined;
  const FILE_SETUP_LINES: string[] =
    fileShape === null
      ? []
      : [
          'import os as __runner_fs',
          ...(fileShape === 'single'
            ? [
                'with open("__runner_input.txt", "w") as __runner_file: __runner_file.write(str(__runner_context.get("text", __runner_context.get("content", ""))))',
              ]
            : []),
          ...(fileShape === 'entries'
            ? [
                'for __runner_entry in __runner_context.get("entries", []):',
                '    if __runner_entry.get("isDir"): __runner_fs.makedirs(__runner_entry["path"], exist_ok=True)',
                '    else:',
                '        __runner_parent = __runner_fs.path.dirname(__runner_entry["path"])',
                '        if __runner_parent: __runner_fs.makedirs(__runner_parent, exist_ok=True)',
                '        with open(__runner_entry["path"], "wb") as __runner_file: __runner_file.truncate(int(__runner_entry.get("size", 0)))',
              ]
            : []),
          ...(fileShape === 'tree'
            ? [
                'def __runner_make_tree(node, base):',
                '    path = (base + "/" + str(node["name"])) if base else str(node["name"])',
                '    __runner_fs.makedirs(path, exist_ok=True)',
                '    for file_name in node.get("files", []):',
                '        with open(path + "/" + str(file_name), "w") as handle: handle.write("x")',
                '    for child in node.get("children", []): __runner_make_tree(child, path)',
                '__runner_make_tree(__runner_context["root"], "")',
              ]
            : []),
        ];
  // read4-style adapters: mirror buildGoRead4Program — a real read4 over the
  // sample's chunks, one read per requested length, [count, text] outputs.
  const read4Callable =
    slug?.includes('read4') && Array.isArray(record.chunks) && Array.isArray(record.reads)
      ? callables.find(
          (candidate) => candidate.owner && normalizedOperationName(candidate.name) === 'read',
        )
      : undefined;
  // Two-instance methods (`a.dot_product(b)`): a {nums1, nums2} sample
  // constructs both operands through the class, mirroring buildGoPairProgram.
  const pairCallable =
    !ioOperations && Array.isArray(record.nums1) && Array.isArray(record.nums2)
      ? callables.find(
          (candidate) =>
            candidate.owner && candidate.params.length === 1 && candidate.name !== '__init__',
        )
      : undefined;
  const harness = [
    'import json as __runner_json',
    'import io as __runner_io',
    ...PYTHON_SERIALIZE_LINES,
    `__runner_context = __runner_json.loads(${JSON.stringify(JSON.stringify(input))})`,
    `__runner_entrypoint = ${JSON.stringify(callable.name)}`,
    '__runner_node_cache = None',
    `__runner_tree_selector_by_index = ${treeSelectorByIndex ? 'True' : 'False'}`,
    `__runner_args = __runner_json.loads(${JSON.stringify(JSON.stringify(args))})`,
    ...PYTHON_CONVERT_LINES,
    ...FILE_SETUP_LINES,
    ...(read4Callable
      ? [
          '__runner_read4_data = "".join(str(chunk) for chunk in __runner_context["chunks"])',
          '__runner_read4_pos = [0]',
          'def __runner_read4(block):',
          '    start = __runner_read4_pos[0]',
          '    limit = min(4, len(block), len(__runner_read4_data) - start)',
          '    for index in range(limit): block[index] = __runner_read4_data[start + index]',
          '    __runner_read4_pos[0] = start + limit',
          '    return limit',
          `__runner_reader = ${read4Callable.owner}(__runner_read4)`,
          '__runner_values = []',
        ]
      : []),
    ...(pairCallable && !read4Callable
      ? [`__runner_values = [${pairCallable.owner}(__runner_context["nums2"])]`]
      : []),
    ...(sharedSuffix && !pairCallable
      ? [
          '__runner_chain_cls = next((globals()[name] for name in ("ListNode", "Node") if name in globals()), None)',
          'def __runner_build_chain(values, tail=None):',
          '    head = tail',
          '    for value in reversed(values):',
          '        node = __runner_chain_cls(value)',
          '        node.next = head',
          '        head = node',
          '    return head',
          '__runner_shared_tail = __runner_build_chain(__runner_context["shared"])',
          '__runner_values = [__runner_build_chain(__runner_context["prefixA"], __runner_shared_tail), __runner_build_chain(__runner_context["prefixB"], __runner_shared_tail)]',
        ]
      : pairCallable || read4Callable
        ? []
        : [
            ioOperations
              ? `__runner_values = [__runner_io.StringIO(${JSON.stringify(ioPayload)}), __runner_io.StringIO()]`
              : fileShape && !fileIteratorCallable && callable.params.length === 1
                ? `__runner_values = [${JSON.stringify(fileRoot)}]`
                : `__runner_values = [__runner_convert(value, hint, name) for value, hint, name in zip(__runner_args, ${JSON.stringify(argumentTypes)}, ${JSON.stringify(argumentNames)})]`,
          ]),
    ...(deleteNodeByIndex
      ? [
          '__runner_delete_root = __runner_values[0]',
          '__runner_delete_target = __runner_delete_root',
          '__runner_delete_index = __runner_context.get("target")',
          'if not isinstance(__runner_delete_index, int) or isinstance(__runner_delete_index, bool) or __runner_delete_index < 0: raise ValueError("delete-node target must be a non-negative index")',
          'for _ in range(__runner_delete_index):',
          '    if __runner_delete_target is None: raise ValueError("delete-node target is out of bounds")',
          '    __runner_delete_target = __runner_delete_target.next',
          'if __runner_delete_target is None or getattr(__runner_delete_target, "next", None) is None: raise ValueError("delete-node target must reference a non-tail node")',
          '__runner_values[0] = __runner_delete_target',
        ]
      : []),
    ...(read4Callable
      ? [
          '__runner_read_outs = []',
          'for __runner_read_n in __runner_context["reads"]:',
          // A destination buffer of n slots, as Go and Java hand over.
          '    __runner_block = [""] * __runner_read_n',
          `    __runner_got = __runner_reader.${read4Callable.name}(__runner_block, __runner_read_n)`,
          '    __runner_read_outs.append([__runner_got, "".join(str(ch) for ch in __runner_block[:__runner_got])])',
          '__runner_result = __runner_read_outs',
        ]
      : fileIteratorCallable
        ? [
            `__runner_file_iter = ${fileIteratorCallable.owner}(${JSON.stringify(fileRoot)})`,
            '__runner_iter_outs = []',
            `while __runner_file_iter.${fileIteratorCallable.name}(): __runner_iter_outs.append(__runner_file_iter.${
              callables.find(
                (candidate) =>
                  candidate.owner === fileIteratorCallable.owner &&
                  normalizedOperationName(candidate.name) === 'next',
              )?.name ?? 'next'
            }())`,
            '__runner_result = __runner_iter_outs',
          ]
        : [
            `__runner_result = ${pairCallable ? `${pairCallable.owner}(__runner_context["nums1"]).${pairCallable.name}` : target}(*__runner_values)`,
          ]),
    // A None result echoes the (mutated) arguments ONLY for a genuinely void
    // entry point. The ast scan mirrors Go's static return-type split: a
    // value-returning function that returned None means "no answer" (null),
    // and echoing the input instead would fail the null expectation.
    'def __runner_entry_is_void():',
    '    try:',
    '        import ast',
    '        def returns_value(node):',
    '            for child in ast.iter_child_nodes(node):',
    '                if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)): continue',
    '                if isinstance(child, ast.Return) and child.value is not None and not (isinstance(child.value, ast.Constant) and child.value.value is None): return True',
    '                if returns_value(child): return True',
    '            return False',
    `        for node in ast.walk(ast.parse(__runner_json.loads(${JSON.stringify(JSON.stringify(code))}))):`,
    '            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name == __runner_entrypoint:',
    '                return not returns_value(node)',
    '    except Exception:',
    '        return True',
    '    return True',
    ioOperations
      ? '__runner_result = __runner_values[1].getvalue() if __runner_result is None else __runner_result'
      : 'if __runner_result is None and __runner_entry_is_void(): __runner_result = __runner_values[0] if len(__runner_values) == 1 else __runner_values',
    ...(deleteNodeByIndex
      ? ['if __runner_entry_is_void(): __runner_result = __runner_delete_root']
      : []),
    // A returned closure is a stream consumer: drive it with the sample's
    // stream values, matching the Go harness's closure driver.
    '__runner_stream = __runner_context.get("stream", __runner_context.get("nums")) if isinstance(__runner_context, dict) else None',
    'if callable(__runner_result) and not isinstance(__runner_result, type) and isinstance(__runner_stream, list): __runner_result = [__runner_result(item) for item in __runner_stream]',
    // A returned node exposing a niladic evaluate() is an expression tree: the
    // gradeable answer is its evaluation, matching the Go harness.
    'if hasattr(__runner_result, "evaluate") and callable(getattr(__runner_result, "evaluate", None)): __runner_result = __runner_result.evaluate()',
    // A robot argument echoes its room grid — the deterministic outcome of a
    // correct cleaner — matching the Go harness's robot echo.
    'if isinstance(__runner_result, __RunnerRobot): __runner_result = __runner_result.room',
    'if isinstance(__runner_result, list): __runner_result = [item.room if isinstance(item, __RunnerRobot) else item for item in __runner_result]',
    // File-mutating entry points report the artifact they changed: the file's
    // new contents, or the listing of what remains under the tree root.
    ...(fileShape === 'single' && !fileIteratorCallable
      ? [
          `if __runner_result is None or __runner_result == ${JSON.stringify(fileRoot)} or __runner_result == [${JSON.stringify(fileRoot)}]:`,
          `    with open(${JSON.stringify(fileRoot)}) as __runner_file: __runner_result = __runner_file.read()`,
        ]
      : []),
    ...(fileShape === 'tree' || fileShape === 'entries'
      ? [
          'def __runner_list_tree(root):',
          '    out = []',
          '    def walk(base):',
          '        try: names = sorted(__runner_fs.listdir(base))',
          '        except OSError: return',
          '        for entry_name in names:',
          '            path = base + "/" + entry_name',
          '            if __runner_fs.path.isdir(path):',
          '                out.append(path + "/")',
          '                walk(path)',
          '            else: out.append(path)',
          '    if __runner_fs.path.isdir(root): walk(root)',
          '    return out',
          `if __runner_result is None or __runner_result == ${JSON.stringify(fileRoot)} or __runner_result == [${JSON.stringify(fileRoot)}]: __runner_result = __runner_list_tree(${JSON.stringify(fileRoot)})`,
        ]
      : []),
    'print(__runner_output(__runner_result))',
  ].join('\n');
  const support: string[] = [];
  if (/\bpartition\s*\(/.test(code) && !/def\s+partition\b/.test(code)) {
    support.push(
      'def partition(nums, lo, hi):',
      '    pivot = nums[hi]; index = lo',
      '    for cursor in range(lo, hi):',
      '        if nums[cursor] <= pivot: nums[index], nums[cursor] = nums[cursor], nums[index]; index += 1',
      '    nums[index], nums[hi] = nums[hi], nums[index]; return index',
    );
  }
  if (/\bbuild_max_heap\s*\(/.test(code) && !/def\s+build_max_heap\b/.test(code)) {
    support.push(
      'def sift_down(nums, root, size):',
      '    while True:',
      '        largest = root; left = root * 2 + 1; right = left + 1',
      '        if left < size and nums[left] > nums[largest]: largest = left',
      '        if right < size and nums[right] > nums[largest]: largest = right',
      '        if largest == root: return',
      '        nums[root], nums[largest] = nums[largest], nums[root]; root = largest',
      'def build_max_heap(nums):',
      '    for index in range(len(nums) // 2 - 1, -1, -1): sift_down(nums, index, len(nums))',
    );
  }
  return {
    ok: true,
    program: {
      source: `${code.trim()}\n\n${support.join('\n')}\n\n${harness}\n`,
      harness,
      stdin: '',
      entrypoint: pythonCallable.owner
        ? `${pythonCallable.owner}.${pythonCallable.name}`
        : pythonCallable.name,
    },
  };
}

/**
 * One Python program that runs every canonical case: each case's single-run
 * source executes via exec() in fresh globals, bracketed by stdout markers.
 * Exceptions are printed inside the failing case's own stdout markers — stderr
 * is one undivided stream the suite cannot attribute — and the suite keeps
 * going, so a failure in one case never steals another case's output.
 */
/**
 * Case sources repeat the whole harness and solution and differ only around the
 * sample, so a suite stores the shared head and tail once. Splits never land
 * inside a surrogate pair, so every rebuilt source is the exact original string.
 */
function sharedSourceParts(sources: readonly string[]): {
  head: string;
  tail: string;
  middles: string[];
} {
  const [first = ''] = sources;
  const shortest = Math.min(...sources.map((source) => source.length));
  let head = 0;
  while (head < shortest && sources.every((source) => source[head] === first[head])) head += 1;
  if (head > 0 && /[\uD800-\uDBFF]/.test(first[head - 1] ?? '')) head -= 1;
  let tail = 0;
  while (
    tail < shortest - head &&
    sources.every((source) => source[source.length - 1 - tail] === first[first.length - 1 - tail])
  ) {
    tail += 1;
  }
  if (tail > 0 && /[\uDC00-\uDFFF]/.test(first[first.length - tail] ?? '')) tail -= 1;
  return {
    head: first.slice(0, head),
    tail: tail > 0 ? first.slice(first.length - tail) : '',
    middles: sources.map((source) => source.slice(head, source.length - tail)),
  };
}

export function buildPythonSuiteProgram(
  code: string,
  inputs: readonly unknown[],
  slug?: string,
): RunnableProgramResult {
  const sources: string[] = [];
  for (const input of inputs) {
    const built = buildPythonProgram(code, input, slug);
    if (!built.ok) return built;
    if (built.program.stdin !== '') {
      return {
        ok: false,
        error: 'This solution defines its own __main__ entrypoint, so cases run one by one.',
      };
    }
    sources.push(built.program.source);
  }
  const begin = `${JSON.stringify(SUITE_MARKER_OPEN)} + str(__runner_index) + ${JSON.stringify(SUITE_MARKER_BEGIN_CLOSE)}`;
  const end = `${JSON.stringify(SUITE_MARKER_OPEN)} + str(__runner_index) + ${JSON.stringify(SUITE_MARKER_END_CLOSE)}`;
  const err = `${JSON.stringify(SUITE_MARKER_OPEN)} + str(__runner_index) + ${JSON.stringify(SUITE_MARKER_ERROR_CLOSE)}`;
  const harness = [
    'import json as __runner_json',
    'import os as __runner_os',
    'import shutil as __runner_shutil',
    'import sys as __runner_sys',
    'import tempfile as __runner_tempfile',
    'import traceback as __runner_traceback',
    `__runner_suite = __runner_json.loads(${JSON.stringify(JSON.stringify(sharedSourceParts(sources)))})`,
    '__runner_suite_sources = [__runner_suite["head"] + __runner_middle + __runner_suite["tail"] for __runner_middle in __runner_suite["middles"]]',
    '__runner_original_cwd = __runner_os.getcwd()',
    'for __runner_index, __runner_source in enumerate(__runner_suite_sources):',
    `    print(${begin}, flush=True)`,
    '    __runner_case_cwd = __runner_tempfile.mkdtemp(prefix="linear-learn-suite-")',
    '    __runner_crashed = False',
    '    try:',
    '        __runner_os.chdir(__runner_case_cwd)',
    '        exec(compile(__runner_source, "<runner case %d>" % __runner_index, "exec"), {"__name__": "__runner_suite"})',
    '    except SystemExit as __runner_exit:',
    '        if __runner_exit.code not in (None, 0):',
    '            __runner_crashed = True',
    '            __runner_traceback.print_exc(file=__runner_sys.stdout)',
    '    except BaseException:',
    '        __runner_crashed = True',
    '        __runner_traceback.print_exc(file=__runner_sys.stdout)',
    '    finally:',
    '        __runner_os.chdir(__runner_original_cwd)',
    '        __runner_shutil.rmtree(__runner_case_cwd, ignore_errors=True)',
    `    print((${err} if __runner_crashed else ${end}), flush=True)`,
  ].join('\n');
  return {
    ok: true,
    program: {
      source: `${harness}\n`,
      harness,
      stdin: '',
      entrypoint: `suite of ${countLabel(inputs.length, 'case')}`,
    },
  };
}
