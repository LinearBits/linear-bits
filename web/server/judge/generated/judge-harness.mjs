// src/lib/run/harness/callables.ts
var INPUT_ALIASES = {
	nums: [
		"values",
		"array",
		"arr"
	],
	values: [
		"nums",
		"array",
		"arr"
	],
	arr: [
		"values",
		"nums",
		"array"
	],
	array: [
		"values",
		"nums",
		"arr"
	],
	target: [
		"t",
		"value",
		"goal"
	],
	t: ["target"],
	src: ["source", "start"],
	source: ["src", "start"],
	start: ["src", "source"],
	dst: ["dest", "destination"],
	dest: ["dst", "destination"],
	destination: ["dst", "dest"],
	v: [
		"vertex",
		"node",
		"query"
	],
	n: [
		"amount",
		"count",
		"size"
	],
	k: ["size", "count"],
	capacity: ["cap", "size"],
	cap: ["capacity", "size"],
	s: [
		"text",
		"string",
		"word"
	],
	text: [
		"s",
		"string",
		"word"
	],
	head: [
		"values",
		"vals",
		"list",
		"nodes"
	],
	root: [
		"tree",
		"values",
		"nodes"
	],
	matrix: ["grid", "board"],
	grid: ["matrix", "board"],
	timestamp: ["ts", "time"],
	ts: ["timestamp", "time"],
	message: ["msg", "text"],
	msg: ["message", "text"],
	first: ["p", "a"],
	second: ["q", "b"],
	p: ["first", "a"],
	q: ["second", "b"]
};
function splitTopLevel(value) {
	const parts = [];
	let start = 0;
	let round = 0;
	let square = 0;
	let curly = 0;
	let angle = 0;
	/** Open quote character, or '' outside a literal. */
	let quote = "";
	for (let index = 0; index < value.length; index += 1) {
		const char = value[index];
		if (quote) {
			if (char === "\\") index += 1;
			else if (char === quote) quote = "";
			continue;
		}
		if (char === "\"" || char === "'" || char === "`") {
			quote = char;
			continue;
		}
		if (char === "(") round += 1;
		else if (char === ")") round = Math.max(0, round - 1);
		else if (char === "[") square += 1;
		else if (char === "]") square = Math.max(0, square - 1);
		else if (char === "{") curly += 1;
		else if (char === "}") curly = Math.max(0, curly - 1);
		else if (char === "<" && value[index + 1] !== "-") angle += 1;
		else if (char === ">" && value[index - 1] !== "-") angle = Math.max(0, angle - 1);
		else if (char === "," && round === 0 && square === 0 && curly === 0 && angle === 0) {
			parts.push(value.slice(start, index).trim());
			start = index + 1;
		}
	}
	parts.push(value.slice(start).trim());
	return parts.filter(Boolean);
}
/**
* Exactly one entry per parameter, truncating extras and padding gaps with
* `undefined`. Callers zip the result against the parameter list to emit a call,
* so a short array emits a call with too few arguments — which fails to compile
* in the typed languages instead of merely binding an undefined value. Each
* language emitter renders a missing entry as that type's zero value.
*/
function toArity(values, names) {
	return names.map((_, index) => values[index]);
}
function inputArgs(input, names) {
	if (names.length === 0) return [];
	if (input == null || typeof input !== "object") return toArity([input], names);
	if (Array.isArray(input)) return names.length === 1 ? [input] : toArity(input, names);
	const entries = Object.entries(input);
	const positionalEntries = entries.filter(([key]) => ![
		"kind",
		"op",
		"name",
		"method",
		"command",
		"ops",
		"operations"
	].includes(key.toLowerCase()));
	const used = /* @__PURE__ */ new Set();
	const resolved = names.map((name) => {
		const lowered = name.toLowerCase();
		const exact = entries.find(([key]) => key.toLowerCase() === lowered && !used.has(key));
		if (!exact) return void 0;
		used.add(exact[0]);
		return exact[1];
	});
	return names.map((name, index) => {
		if (resolved[index] !== void 0) return resolved[index];
		const alias = INPUT_ALIASES[name.toLowerCase()]?.map((candidate) => entries.find(([key]) => key.toLowerCase() === candidate && !used.has(key))).find(Boolean);
		if (alias) {
			used.add(alias[0]);
			return alias[1];
		}
		const positional = positionalEntries.find(([key]) => !used.has(key)) ?? positionalEntries[index];
		if (positional && !used.has(positional[0])) used.add(positional[0]);
		return positional?.[1];
	});
}
function callableScore(callable, input) {
	const inputKeys = input != null && typeof input === "object" && !Array.isArray(input) ? Object.keys(input).map((key) => key.toLowerCase()) : [];
	let score = callable.params.length === inputKeys.length ? 2 : 0;
	for (const param of callable.params) {
		const lowered = param.toLowerCase();
		if (inputKeys.includes(lowered)) score += 6;
		else if (INPUT_ALIASES[lowered]?.some((alias) => inputKeys.includes(alias))) score += 3;
	}
	if (/^(solve|solution|search|run|calculate|compute|find|is|has|can|get|max|min|count|three|level|left|clean)/i.test(callable.name)) score += 2;
	if (/^(main|init|helper|dfs|bt|swap|sift|test|valid|copy)/i.test(callable.name)) score -= 8;
	if ("owner" in callable && callable.owner && !/^(?:Solution|Codec)$/.test(String(callable.owner))) score -= 3;
	callable.params.forEach((param, index) => {
		if (/^(?:out|memo|visited|result|res)$/i.test(param)) score -= 6;
		if (/\*$/.test(callable.paramTypes[index] ?? "") && /^(?:out|result|res)$/i.test(param)) score -= 4;
		if (/^\*(?:u?int(?:8|16|32|64)?|float(?:32|64))$/.test((callable.paramTypes[index] ?? "").trim())) score -= 6;
	});
	return score;
}
/**
* Count problem-slug tokens present in a callable name (camelCase/underscore
* aware). Used STRICTLY as a tie-breaker when two candidates score equally,
* e.g. getHeight vs getDiameter for prep-trees-nary-tree-diameter.
*/
function slugAffinity(name, slug) {
	if (!slug) return 0;
	const nameTokens = new Set(name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
	const slugTokens = new Set(slug.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean));
	let matches = 0;
	for (const token of slugTokens) if (nameTokens.has(token)) matches += 1;
	return matches;
}
function explicitSlugCallableScore(name, slug) {
	const problem = slug?.trim().toLowerCase() ?? "";
	const callable = normalizedOperationName(name);
	if (problem === "imp-23-detect-cycle" && callable.endsWith("directed") && !callable.endsWith("undirected")) return 20;
	if (problem === "imp-22-find-degree-of-vertex" && callable.includes("undirected")) return 20;
	return 0;
}
function bestCallable(callables, input, slug) {
	const rank = (callable) => callableScore(callable, input) + Math.min(slugAffinity(callable.name, slug), 3) * 3 + explicitSlugCallableScore(callable.name, slug);
	return [...callables].filter((callable) => callable.name !== "main").sort((a, b) => rank(b) - rank(a))[0] ?? null;
}
/**
* Empty stdin parses as null. Calling a multi-param helper with null binds
* null/undefined args and surfaces as a runtime NPE / panic — reject upfront.
* Zero-arg helpers stay allowed with empty input.
*/
function missingHarnessArgsError(params, input) {
	if (params.length === 0 || input != null) return null;
	return "Enter function arguments as JSON, such as {\"numbers\":[2,7,11,15],\"target\":9}.";
}
function normalizedOperationName(value) {
	return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}
// src/lib/utils/plural.ts
/**
* Count-aware nouns for user-visible copy.
*
* Twenty-odd surfaces hardcoded the plural form beside a computed count, so a
* one-item case read "1 problems", "1 tests", "1 topics", "1 moves",
* "Delete 1 reports?" — and one announced "1 collaborator(s)" to screen readers.
* Reach for these instead of writing the noun out beside a number.
*
* English-only by construction: the app ships one locale, and a fake i18n seam
* here would be more misleading than an honest helper.
*/
/** The noun alone: `plural(1, 'problem')` → "problem". */
function plural(count, one, many) {
	return count === 1 ? one : many ?? `${one}s`;
}
/**
* Count and noun together: `countLabel(1, 'problem')` → "1 problem".
* Non-finite counts render as 0 rather than leaking "NaN" into copy.
*/
function countLabel(count, one, many) {
	const n = Number.isFinite(count) ? count : 0;
	return `${n} ${plural(n, one, many)}`;
}
// src/lib/run/harness/inputShapes.ts
/** Input-shape readers shared by the Go, Python, and Java harnesses. */
function goInputRecord(input) {
	return input != null && typeof input === "object" && !Array.isArray(input) ? input : {};
}
function goRecordValue(record, name) {
	return Object.entries(record).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1];
}
function goAdjacencyEdges(value, shift = 0) {
	if (!Array.isArray(value)) return [];
	const edges = [];
	const seen = /* @__PURE__ */ new Set();
	value.forEach((neighbors, from) => {
		if (!Array.isArray(neighbors)) return;
		neighbors.forEach((rawTo) => {
			const to = Number(rawTo);
			if (!Number.isInteger(to)) return;
			const key = from < to ? `${from}:${to}` : `${to}:${from}`;
			if (seen.has(key)) return;
			seen.add(key);
			edges.push([from + shift, to + shift]);
		});
	});
	return edges;
}
function directedAdjacencyEdges(value, shift = 0) {
	if (!Array.isArray(value)) return [];
	const edges = [];
	const seen = /* @__PURE__ */ new Set();
	value.forEach((neighbors, from) => {
		if (!Array.isArray(neighbors)) return;
		neighbors.forEach((rawTo) => {
			const to = Number(rawTo);
			if (!Number.isInteger(to)) return;
			const key = `${from}:${to}`;
			if (seen.has(key)) return;
			seen.add(key);
			edges.push([from + shift, to + shift]);
		});
	});
	return edges;
}
/**
* Graph problems whose statement numbers nodes 1..n (the classic BFS Shortest
* Reach). Their samples store 0-based adjacency, so the harness shifts edges and
* the start node by one. Decided by problem, never by sniffing the learner's
* source: a correct solution that happens not to contain a given guard must
* still receive the input its statement promises.
*/
var ONE_INDEXED_GRAPH_PROBLEMS = /* @__PURE__ */ new Set(["imp-0-01-bfs-shortest-reach", "bfs-shortest-reach"]);
function runnerOneIndexedGraph(slug, callableName) {
	return callableName.toLowerCase() === "bfs" && ONE_INDEXED_GRAPH_PROBLEMS.has(slug?.trim().toLowerCase() ?? "");
}
function runnerAdjacencyEdges(value, parameterName, slug, shift = 0) {
	const problem = slug?.trim().toLowerCase() ?? "";
	if (parameterName.toLowerCase() === "prerequisites" && (problem === "course-schedule" || problem === "imp-20-course-schedule")) return directedAdjacencyEdges(value, shift).map(([before, after]) => [after, before]);
	return goAdjacencyEdges(value, shift);
}
/**
* Operation transcripts synthesized from design-problem sample inputs whose
* shape describes a call sequence without using the `ops` convention — e.g.
* parking's `cars` array is really one `addCar` call per element. Keyed by
* problem slug because the method the sequence drives is a per-problem fact;
* guessing it from key names is how a judge starts calling the wrong method.
* The synthesized records feed the Go/Python/Java operation drivers, so
* argument binding, void detection, and output collection stay shared. Every
* entry returns null when the input is not the shape it was written for, so an
* edited sample falls back to the default (usually failing loudly) instead of
* being driven with misread arguments.
*/
var OPS_SYNTHESIZERS = {
	"prep-design-design-parking-system": (record) => Array.isArray(record.cars) ? record.cars.map((car) => ({
		kind: "addCar",
		carType: car
	})) : null,
	"prep-design-design-tic-tac-toe": (record) => Array.isArray(record.moves) ? record.moves.map((move) => move != null && typeof move === "object" ? {
		kind: "move",
		...move
	} : null) : null,
	"prep-design-my-calendar-i": (record) => Array.isArray(record.books) ? record.books.map((book) => Array.isArray(book) ? {
		kind: "book",
		start: book[0],
		end: book[1]
	} : null) : null,
	"prep-stacks-queues-find-moving-average-in-sliding": (record) => Array.isArray(record.stream) ? record.stream.map((value) => ({
		kind: "next",
		val: value
	})) : null,
	"prep-design-logger-rate-limiter": (record) => Array.isArray(record.ops) ? record.ops.map((operation) => operation != null && typeof operation === "object" ? {
		kind: "shouldPrintMessage",
		...operation
	} : null) : null,
	"prep-design-rle-iterator": (record) => Array.isArray(record.calls) ? record.calls.map((count) => ({
		kind: "next",
		n: count
	})) : null,
	"prep-design-log-analyzer": (record) => Array.isArray(record.lines) ? [...record.lines.map((line) => ({
		kind: "ingest",
		line
	})), { kind: "report" }] : null,
	"prep-design-random-pick-index": (record) => Array.isArray(record.draws) ? record.draws.map(() => ({
		kind: "pick",
		target: record.target
	})) : null,
	"prep-design-random-pick-with-weight": (record) => Array.isArray(record.targets) ? record.targets.map(() => ({ kind: "pickIndex" })) : null,
	"prep-design-find-median-from-data-stream": (record) => Array.isArray(record.nums) ? record.nums.flatMap((value) => [{
		kind: "addNum",
		num: value
	}, { kind: "findMedian" }]) : null,
	"prep-trees-binary-search-tree-iterator": (record) => drainIteratorOps(record),
	"prep-streams-io-binary-tree-in-order-iterator": (record) => drainIteratorOps(record),
	"prep-streams-io-find-kth-largest-in-stream": (record) => Array.isArray(record.stream) ? record.stream.map((value) => ({
		kind: "add",
		val: value
	})) : null,
	"prep-streams-io-find-median-in-stream": (record) => Array.isArray(record.nums) ? record.nums.map((value) => ({
		kind: "add",
		val: value
	})) : null,
	"prep-streams-io-rate-limiter-iterator": (record) => {
		if (!Array.isArray(record.source)) return null;
		const burst = Math.max(0, Math.floor(Number(record.burst) || 0));
		return record.source.slice(0, burst).map(() => ({ kind: "next" }));
	}
};
/** One `next` call per non-null tree value: drains the iterator it was built on. */
function drainIteratorOps(record) {
	if (!Array.isArray(record.tree)) return null;
	return record.tree.filter((value) => value != null).map(() => ({ kind: "next" }));
}
/**
* Stdin-style payload for reader/writer solver entry points (stream-shaped
* references like `Solve...(r io.Reader, w io.Writer)`): a header line with `n`
* and the op count, then one space-joined row per array-form operation. The Go
* and Python harnesses must feed byte-identical payloads or the transcript
* outputs diverge.
*/
function ioSolverPayload(record) {
	const operations = Array.isArray(record.ops) ? record.ops : [];
	const rows = operations.map((operation) => Array.isArray(operation) ? operation.join(" ") : "").join("\n");
	return `${Number(record.n) || 0} ${operations.length}\n${rows}\n`;
}
function synthesizedOps(slug, record) {
	const synthesize = slug ? OPS_SYNTHESIZERS[slug] : void 0;
	const operations = synthesize ? synthesize(record) : null;
	if (!operations || operations.some((operation) => operation == null)) return null;
	return operations;
}
function goWeightedAdjacency(record) {
	const edges = Array.isArray(record.edges) ? record.edges : [];
	const inferred = edges.reduce((largest, edge) => {
		if (!Array.isArray(edge)) return largest;
		return Math.max(largest, Number(edge[0]) || 0, Number(edge[1]) || 0);
	}, -1);
	const count = Number(record.n) || inferred + 1;
	const adjacency = Array.from({ length: Math.max(0, count) }, () => []);
	edges.forEach((edge) => {
		if (!Array.isArray(edge)) return;
		const from = Number(edge[0]);
		const to = Number(edge[1]);
		const weight = Number(edge[2]);
		if (!adjacency[from] || !adjacency[to]) return;
		adjacency[from].push({
			Next: to,
			Weight: weight
		});
		adjacency[to].push({
			Next: from,
			Weight: weight
		});
	});
	return adjacency;
}
// src/lib/run/harness/suiteMarkers.ts
/**
* Marker protocol for suite programs: one compiled program runs every canonical
* case and brackets each case's stdout between BEGIN/END marker lines so the
* caller can re-attribute output per case. Any deviation from the strict
* BEGIN 0, END 0, BEGIN 1, ... sequence (student-forged markers, panics that
* cut the run short) makes parsing return null so callers fall back to
* per-case runs instead of misattributing output.
*/
var SUITE_MARKER_OPEN = "<<<LB_RUNNER_CASE:";
var SUITE_MARKER_BEGIN_CLOSE = ":BEGIN>>>";
var SUITE_MARKER_END_CLOSE = ":END>>>";
var SUITE_MARKER_ERROR_CLOSE = ":ERROR>>>";
function suiteCaseMarker(index, kind) {
	return `${SUITE_MARKER_OPEN}${index}${kind === "BEGIN" ? SUITE_MARKER_BEGIN_CLOSE : kind === "ERROR" ? SUITE_MARKER_ERROR_CLOSE : SUITE_MARKER_END_CLOSE}`;
}
/**
* Split combined suite stdout into per-case outcomes, distinguishing normal
* `:END>>>` completion from uncaught per-case exceptions (`:ERROR>>>`).
* Text outside marker pairs (e.g. Go init prints) is ignored; returns null on
* any marker irregularity so the caller can fall back to per-case execution.
*/
function splitSuiteOutcomes(stdout, total) {
	if (total <= 0) return null;
	const lines = stdout.replace(/\r\n/g, "\n").split("\n");
	const outcomes = [];
	let caseIndex = 0;
	let inCase = false;
	let current = [];
	for (const line of lines) {
		const trimmed = line.trim();
		if (trimmed.startsWith("<<<LB_RUNNER_CASE:")) {
			if (!inCase && trimmed === suiteCaseMarker(caseIndex, "BEGIN") && caseIndex < total) {
				inCase = true;
				current = [];
				continue;
			}
			if (inCase && trimmed === suiteCaseMarker(caseIndex, "END")) {
				outcomes.push({
					stdout: current.join("\n"),
					crashed: false
				});
				inCase = false;
				caseIndex += 1;
				continue;
			}
			if (inCase && trimmed === suiteCaseMarker(caseIndex, "ERROR")) {
				outcomes.push({
					stdout: current.join("\n"),
					crashed: true
				});
				inCase = false;
				caseIndex += 1;
				continue;
			}
			return null;
		}
		if (inCase) current.push(line);
	}
	if (inCase || caseIndex !== total) return null;
	return outcomes;
}
/**
* Split combined suite stdout into one output string per case when every case
* completed without an uncaught exception. Returns null on any marker
* irregularity or `:ERROR>>>` marker so reference-solution callers fail fast.
*/
function splitSuiteStdout(stdout, total) {
	const outcomes = splitSuiteOutcomes(stdout, total);
	if (!outcomes || outcomes.some((outcome) => outcome.crashed)) return null;
	return outcomes.map((outcome) => outcome.stdout);
}
// src/lib/run/harness/go.ts
/** Go harness: entry-point discovery, literal rendering, and program assembly. */
/**
* Import clause shared by every emitted Go program. Aliased so learner code can
* import the same packages unaliased; every alias is referenced by the
* always-emitted print helpers below, so none can trigger an unused-import error.
*/
var GO_HARNESS_IMPORT = "import (__runner_json \"encoding/json\"; __runner_fmt \"fmt\"; __runner_reflect \"reflect\"; __runner_sort \"sort\"; __runner_strconv \"strconv\"; __runner_strings \"strings\"; __runner_bytes \"bytes\"; __runner_os \"os\")";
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
var GO_PRINT_HELPERS = [
	"var _ = __runner_strings.NewReader",
	"var _ = __runner_bytes.NewBuffer",
	"var _ = __runner_os.WriteFile",
	"",
	"func __runnerPrint(value interface{}) {",
	"	switch b := value.(type) {",
	"	case []byte:",
	"		value = string(b)",
	"	case [][]byte:",
	"		rows := make([]string, len(b))",
	"		for i, row := range b { rows[i] = string(row) }",
	"		value = rows",
	"	}",
	"	encoded, err := __runner_json.Marshal(value)",
	"	if err != nil { encoded, err = __runner_json.Marshal(__runnerCyclicEncode(value)) }",
	"	if err != nil { __runner_fmt.Println(value); return }",
	"	__runner_fmt.Println(string(encoded))",
	"}",
	"",
	"// Field walk order must stay identical to the Python serializer's attr tuple.",
	"var __runnerNodeFields = []string{\"Val\", \"Label\", \"Next\", \"Prev\", \"Left\", \"Right\", \"Parent\", \"Child\", \"Children\", \"Random\", \"Neighbors\"}",
	"",
	"func __runnerIsNodeType(t __runner_reflect.Type) bool {",
	"	if t.Kind() != __runner_reflect.Ptr || t.Elem().Kind() != __runner_reflect.Struct { return false }",
	"	for _, name := range __runnerNodeFields {",
	"		if _, ok := t.Elem().FieldByName(name); ok { return true }",
	"	}",
	"	return false",
	"}",
	"",
	"func __runnerCyclicEncode(value interface{}) interface{} {",
	"	nodes := make([]interface{}, 0)",
	"	ids := make(map[uintptr]int)",
	"	var walk func(v __runner_reflect.Value) interface{}",
	"	walk = func(v __runner_reflect.Value) interface{} {",
	"		if !v.IsValid() { return nil }",
	"		switch v.Kind() {",
	"		case __runner_reflect.Interface:",
	"			if v.IsNil() { return nil }",
	"			return walk(v.Elem())",
	"		case __runner_reflect.Ptr:",
	"			if v.IsNil() { return nil }",
	"			if !__runnerIsNodeType(v.Type()) { return walk(v.Elem()) }",
	"			if id, ok := ids[v.Pointer()]; ok { return id }",
	"			id := len(nodes)",
	"			ids[v.Pointer()] = id",
	"			nodes = append(nodes, nil)",
	"			record := make(map[string]interface{})",
	"			for _, name := range __runnerNodeFields {",
	"				field := v.Elem().FieldByName(name)",
	"				if !field.IsValid() || !field.CanInterface() { continue }",
	"				encoded := walk(field)",
	"				if name == \"Children\" || name == \"Neighbors\" {",
	"					if list, ok := encoded.([]interface{}); ok && len(list) == 0 { encoded = nil }",
	"				}",
	"				record[name] = encoded",
	"			}",
	"			nodes[id] = record",
	"			return id",
	"		case __runner_reflect.Slice:",
	"			if v.IsNil() { return nil }",
	"			out := make([]interface{}, 0, v.Len())",
	"			for i := 0; i < v.Len(); i++ { out = append(out, walk(v.Index(i))) }",
	"			return out",
	"		case __runner_reflect.Array:",
	"			out := make([]interface{}, 0, v.Len())",
	"			for i := 0; i < v.Len(); i++ { out = append(out, walk(v.Index(i))) }",
	"			return out",
	"		case __runner_reflect.Map:",
	"			if v.IsNil() { return nil }",
	"			type __runnerMapEntry struct {",
	"				text string",
	"				plain bool",
	"				key __runner_reflect.Value",
	"				encodedKey interface{}",
	"			}",
	"			keys := v.MapKeys()",
	"			entries := make([]__runnerMapEntry, 0, len(keys))",
	"			for _, key := range keys {",
	"				encodedKey := walk(key)",
	"				text, plain := \"\", false",
	"				if s, ok := encodedKey.(string); ok {",
	"					text, plain = s, true",
	"				} else {",
	"					raw, rawErr := __runner_json.Marshal(encodedKey)",
	"					if rawErr != nil { raw = []byte(\"null\") }",
	"					text = string(raw)",
	"					if _, intErr := __runner_strconv.ParseInt(text, 10, 64); intErr == nil { plain = true }",
	"				}",
	"				entries = append(entries, __runnerMapEntry{text, plain, key, encodedKey})",
	"			}",
	"			__runner_sort.Slice(entries, func(a, b int) bool { return entries[a].text < entries[b].text })",
	"			object := true",
	"			for _, entry := range entries { if !entry.plain { object = false } }",
	"			if object {",
	"				out := make(map[string]interface{}, len(entries))",
	"				for _, entry := range entries { out[entry.text] = walk(v.MapIndex(entry.key)) }",
	"				return out",
	"			}",
	"			out := make([]interface{}, 0, len(entries))",
	"			for _, entry := range entries { out = append(out, []interface{}{entry.encodedKey, walk(v.MapIndex(entry.key))}) }",
	"			return out",
	"		case __runner_reflect.Struct:",
	"			out := make(map[string]interface{})",
	"			for i := 0; i < v.NumField(); i++ {",
	"				field := v.Type().Field(i)",
	"				if field.PkgPath != \"\" { continue }",
	"				out[field.Name] = walk(v.Field(i))",
	"			}",
	"			return out",
	"		case __runner_reflect.Func, __runner_reflect.Chan, __runner_reflect.UnsafePointer:",
	"			return nil",
	"		default:",
	"			if !v.CanInterface() { return nil }",
	"			return v.Interface()",
	"		}",
	"	}",
	"	encoded := walk(__runner_reflect.ValueOf(value))",
	"	if len(nodes) == 0 { return encoded }",
	"	return map[string]interface{}{\"__cyclic\": nodes, \"value\": encoded}",
	"}"
];
/** Index of the bracket closing the one at `open`, or -1 when the source is unbalanced. */
function goClosingIndex(code, open) {
	const openChar = code[open];
	const closeChar = openChar === "[" ? "]" : ")";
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
function goSignatureParams(raw) {
	const chunks = splitTopLevel(raw);
	const params = [];
	const paramTypes = [];
	let inheritedType = "";
	for (let index = chunks.length - 1; index >= 0; index -= 1) {
		const chunk = chunks[index] ?? "";
		const typed = chunk.match(/^([A-Za-z_]\w*)\s+(.+)$/s);
		if (typed) {
			inheritedType = typed[2]?.trim() ?? "";
			params.unshift(typed[1] ?? `arg${index}`);
			paramTypes.unshift(inheritedType);
		} else {
			params.unshift(chunk || `arg${index}`);
			paramTypes.unshift(inheritedType);
		}
	}
	return {
		params,
		paramTypes
	};
}
var GO_CONCRETE_TYPES = /* @__PURE__ */ new Set([
	"bool",
	"byte",
	"complex64",
	"complex128",
	"float32",
	"float64",
	"int",
	"int8",
	"int16",
	"int32",
	"int64",
	"rune",
	"string",
	"uint",
	"uint8",
	"uint16",
	"uint32",
	"uint64",
	"uintptr"
]);
/**
* Concrete stand-ins for a generic function's type parameters. The harness calls the
* function from main, where `T` is not in scope, so a literal like `[]T{1, 2}` would
* not compile; take the constraint's first concrete term and fall back to int, which
* is what `any` / `comparable` / `constraints.Ordered` come to for these testcases.
*/
function goTypeParamBindings(declaration) {
	const bindings = /* @__PURE__ */ new Map();
	for (const chunk of splitTopLevel(declaration)) {
		const parts = /^([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s+(.+)$/s.exec(chunk.trim());
		if (!parts) continue;
		const first = (parts[2] ?? "").split("|")[0]?.trim().replace(/^~/, "") ?? "";
		const concrete = GO_CONCRETE_TYPES.has(first) ? first : "int";
		for (const name of (parts[1] ?? "").split(",").map((item) => item.trim())) if (name) bindings.set(name, concrete);
	}
	return bindings;
}
function goCallables(code) {
	const callables = [];
	for (const match of code.matchAll(/func\s+(?!\()([A-Za-z_]\w*)/g)) {
		let cursor = (match.index ?? 0) + match[0].length;
		while (/\s/.test(code[cursor] ?? "")) cursor += 1;
		let bindings = null;
		if (code[cursor] === "[") {
			const typeParamsEnd = goClosingIndex(code, cursor);
			if (typeParamsEnd < 0) continue;
			bindings = goTypeParamBindings(code.slice(cursor + 1, typeParamsEnd));
			cursor = typeParamsEnd + 1;
			while (/\s/.test(code[cursor] ?? "")) cursor += 1;
		}
		if (code[cursor] !== "(") continue;
		const paramsEnd = goClosingIndex(code, cursor);
		if (paramsEnd < 0) continue;
		const signature = /^([^\n{]*)\{/.exec(code.slice(paramsEnd + 1));
		if (!signature) continue;
		const { params, paramTypes } = goSignatureParams(code.slice(cursor + 1, paramsEnd));
		const resolved = bindings;
		callables.push({
			name: match[1] ?? "",
			params,
			paramTypes: resolved ? paramTypes.map((type) => type.replace(/\b[A-Za-z_]\w*\b/g, (name) => resolved.get(name) ?? name)) : paramTypes,
			returnType: (signature[1] ?? "").trim()
		});
	}
	return callables;
}
function goMethods(code) {
	const methods = [];
	for (const match of code.matchAll(/func\s+\(\s*[A-Za-z_]\w*\s+\*?([A-Za-z_]\w*)\s*\)\s*([A-Za-z_]\w*)\s*\(([^)]*)\)\s*([^\n{]*)\{/g)) {
		const raw = splitTopLevel(match[3] ?? "");
		const params = [];
		const paramTypes = [];
		let inheritedType = "";
		for (let index = raw.length - 1; index >= 0; index -= 1) {
			const chunk = raw[index] ?? "";
			const typed = chunk.match(/^([A-Za-z_]\w*)\s+(.+)$/);
			if (typed) {
				inheritedType = typed[2]?.trim() ?? "";
				params.unshift(typed[1] ?? `arg${index}`);
				paramTypes.unshift(inheritedType);
			} else {
				params.unshift(chunk || `arg${index}`);
				paramTypes.unshift(inheritedType);
			}
		}
		methods.push({
			owner: match[1] ?? "",
			name: match[2] ?? "",
			params,
			paramTypes,
			returnType: (match[4] ?? "").trim()
		});
	}
	return methods;
}
function buildGoOperationsProgram(code, input, slug) {
	if (input == null || typeof input !== "object" || Array.isArray(input)) return null;
	const record = input;
	const operations = synthesizedOps(slug, record) ?? (Array.isArray(record.ops) ? record.ops : Array.isArray(record.operations) ? record.operations : null);
	if (!operations?.length) return null;
	const methods = goMethods(code);
	const owner = methods[0]?.owner;
	if (!owner) return null;
	const structs = goStructTypes(code);
	const constructor = bestCallable(goCallables(code).filter((callable) => {
		return callable.returnType.replace(/[()*\s]/g, "") === owner || /^(?:constructor|new)/i.test(callable.name);
	}), input, slug);
	const constructorPlan = constructor ? buildGoInvocationPlan(code, input, constructor, structs) : null;
	const lines = [
		...constructorPlan?.setup ?? [],
		constructor ? `__runnerTarget := ${constructor.name}(${(constructorPlan?.args ?? []).join(", ")})` : `var __runnerTarget ${owner}`,
		"__runnerOutputs := make([]interface{}, 0)"
	];
	let matched = 0;
	operations.forEach((operation, operationIndex) => {
		const operationRecord = operation != null && typeof operation === "object" && !Array.isArray(operation) ? operation : { kind: operation };
		const normalized = normalizedOperationName(String(operationRecord.kind ?? operationRecord.op ?? operationRecord.name ?? operationRecord.method ?? ""));
		if (!normalized) return;
		const candidates = methods.filter((candidate) => {
			if (/^(?:sift|helper)/i.test(candidate.name)) return false;
			const name = normalizedOperationName(candidate.name);
			return name === normalized || name.startsWith(normalized);
		});
		const method = candidates.find((candidate) => normalizedOperationName(candidate.name) === normalized) ?? (candidates.length === 1 ? candidates[0] : void 0);
		if (!method) return;
		const args = inputArgs(operationRecord, method.params).map((value, index) => goLiteral(value, method.paramTypes[index] ?? "", structs));
		const call = `__runnerTarget.${method.name}(${args.join(", ")})`;
		const returns = method.returnType.trim();
		const returnParts = returns.startsWith("(") && returns.endsWith(")") ? splitTopLevel(returns.slice(1, -1)) : returns ? [returns] : [];
		if (returnParts.length === 0) lines.push(call);
		else if (returnParts.length === 1) {
			const resultName = `__runnerOp${operationIndex}`;
			lines.push(`${resultName} := ${call}`);
			lines.push(`__runnerOutputs = append(__runnerOutputs, ${resultName})`);
		} else {
			const resultNames = returnParts.map((_, index) => `__runnerOp${operationIndex}_${index}`);
			lines.push(`${resultNames.join(", ")} := ${call}`);
			lines.push(`__runnerOutputs = append(__runnerOutputs, []interface{}{${resultNames.join(", ")}})`);
		}
		matched += 1;
	});
	if (matched === 0) return null;
	lines.push("__runnerPrint(__runnerOutputs)");
	const helpers = [...GO_PRINT_HELPERS, ...constructorPlan?.helpers ?? []];
	helpers.push(...goLiteralHelpers(lines.join(" "), helpers));
	const harness = [
		...helpers,
		"",
		"func main() {",
		...lines.map((line) => `\t${line}`),
		"}"
	].join("\n");
	return {
		ok: true,
		program: {
			source: `${[
				"package main",
				GO_HARNESS_IMPORT,
				code,
				goCommonTypes(code),
				harness
			].filter(Boolean).join("\n\n")}\n`,
			harness,
			stdin: "",
			entrypoint: `${owner} operations`
		}
	};
}
/**
* Helper functions demanded by rendered goLiteral output: `__runnerList(...)` /
* `__runnerTree(...)` calls compile only when their builders are emitted too.
* `existing` guards against double-defining __runnerNodeInt when tree helpers
* from an invocation plan are already present.
*/
function goLiteralHelpers(rendered, existing) {
	const helpers = [];
	const has = (marker) => existing.some((line) => line.includes(marker)) || helpers.some((line) => line.includes(marker));
	if (/__runnerList\(/.test(rendered) && !has("func __runnerList(")) helpers.push("func __runnerList(values []int) *ListNode {", "	dummy := &ListNode{}", "	tail := dummy", "	for _, value := range values { tail.Next = &ListNode{Val: value}; tail = tail.Next }", "	return dummy.Next", "}");
	if (/__runnerTree\(/.test(rendered) && !has("func __runnerTree(")) {
		if (!has("func __runnerNodeInt(")) helpers.push("func __runnerNodeInt(value interface{}) int {", "	switch typed := value.(type) { case int: return typed; case float64: return int(typed) }", "	return 0", "}");
		helpers.push("func __runnerTree(values []interface{}) *TreeNode {", "	if len(values) == 0 || values[0] == nil { return nil }", "	root := &TreeNode{Val: __runnerNodeInt(values[0])}", "	queue := []*TreeNode{root}", "	for i := 1; i < len(values) && len(queue) > 0; {", "		node := queue[0]; queue = queue[1:]", "		if i < len(values) && values[i] != nil { node.Left = &TreeNode{Val: __runnerNodeInt(values[i])}; queue = append(queue, node.Left) }; i++", "		if i < len(values) && values[i] != nil { node.Right = &TreeNode{Val: __runnerNodeInt(values[i])}; queue = append(queue, node.Right) }; i++", "	}", "	return root", "}");
	}
	return helpers;
}
function goString(value) {
	return JSON.stringify(String(value));
}
function goStructTypes(code) {
	const structs = /* @__PURE__ */ new Map();
	for (const match of code.matchAll(/type\s+([A-Za-z_]\w*)\s+struct\s*\{([\s\S]*?)\}/g)) {
		const fields = [];
		for (const raw of (match[2] ?? "").split(/[;\n]/)) {
			const field = raw.replace(/\/\/.*$/, "").trim().match(/^([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s+(.+?)\s*(?:`[^`]*`)?$/);
			if (!field) continue;
			for (const name of (field[1] ?? "").split(",").map((item) => item.trim())) fields.push({
				name,
				type: (field[2] ?? "").trim()
			});
		}
		structs.set(match[1] ?? "", fields);
	}
	return structs;
}
/**
* Zero value for a Go type. `inputArgs` pads missing arguments with `undefined` and
* every emitter is expected to render that as the parameter's zero value; emitting
* `nil` for a value type (string, bool, numeric, array, struct) does not compile.
*/
function goZeroValue(type, structs) {
	if (type === "string") return "\"\"";
	if (type === "bool") return "false";
	if (/^(?:u?int(?:8|16|32|64)?|uintptr|byte|rune|float(?:32|64)|complex(?:64|128))$/.test(type)) return "0";
	if (/^\[\d+\]/.test(type)) return `${type}{}`;
	if (structs.has(type)) return `${type}{}`;
	return "nil";
}
function goLiteral(value, rawType, structs = /* @__PURE__ */ new Map()) {
	const type = rawType.trim().replace(/^\.\.\./, "[]");
	if (value == null) return goZeroValue(type, structs);
	if (/^func\s*[([]/.test(type)) return "nil";
	if (type === "string") return goString(value);
	if (type === "bool") return value ? "true" : "false";
	if (type === "byte" && typeof value === "string") return `${goString(value)}[0]`;
	if (type === "rune" && typeof value === "string") return `rune(${value.codePointAt(0) ?? 0})`;
	if (/^(?:u?int(?:8|16|32|64)?|byte|rune|float(?:32|64)|complex(?:64|128))$/.test(type)) return Number.isFinite(Number(value)) ? String(value) : "0";
	if (type === "[]byte" && typeof value === "string") return `[]byte(${goString(value)})`;
	if (type === "[]rune" && typeof value === "string") return `[]rune(${goString(value)})`;
	if (/^\*(?:ListNode|Node)$/.test(type) && Array.isArray(value)) return `__runnerList(${goLiteral(value, "[]int")})`;
	if (/^\*TreeNode$/.test(type) && Array.isArray(value)) return `__runnerTree(${goLiteral(value, "[]interface{}")})`;
	if (type.startsWith("[]")) {
		const inner = type.slice(2).trim() || "any";
		return `${type}{${(Array.isArray(value) ? value : [value]).map((entry) => goLiteral(entry, inner, structs)).join(", ")}}`;
	}
	const arrayMatch = type.match(/^\[(\d*)\](.+)$/);
	if (arrayMatch) {
		const inner = arrayMatch[2]?.trim() || "any";
		return `${type}{${(Array.isArray(value) ? value : [value]).map((entry) => goLiteral(entry, inner, structs)).join(", ")}}`;
	}
	const mapMatch = type.match(/^map\[([^\]]+)\](.+)$/);
	if (mapMatch && typeof value === "object" && !Array.isArray(value)) {
		const keyType = mapMatch[1]?.trim() || "string";
		const valType = mapMatch[2]?.trim() || "any";
		return `${type}{${Object.entries(value).map(([key, entry]) => `${goLiteral(key, keyType, structs)}: ${goLiteral(entry, valType, structs)}`).join(", ")}}`;
	}
	if (/^(?:any|interface\{\})$/.test(type)) {
		if (Array.isArray(value)) return `[]interface{}{${value.map((entry) => goLiteral(entry, "interface{}", structs)).join(", ")}}`;
		if (typeof value === "object") return `map[string]interface{}{${Object.entries(value).map(([key, entry]) => `${goString(key)}: ${goLiteral(entry, "interface{}", structs)}`).join(", ")}}`;
	}
	const base = type.replace(/^\*/, "");
	const fields = structs.get(base);
	if (fields && (Array.isArray(value) || typeof value === "object")) {
		const record = !Array.isArray(value) ? value : null;
		const literal = `${base}{${fields.flatMap((field, index) => {
			const fieldValue = (record ? Object.entries(record).find(([key]) => key.toLowerCase() === field.name.toLowerCase()) : null)?.[1] ?? (Array.isArray(value) ? value[index] : void 0);
			return fieldValue === void 0 ? [] : [`${field.name}: ${goLiteral(fieldValue, field.type, structs)}`];
		}).join(", ")}}`;
		return type.startsWith("*") ? `&${literal}` : literal;
	}
	if (typeof value === "object" && !Array.isArray(value) && /^[*]?[A-Za-z_]\w*$/.test(type)) {
		const literal = `${base}{${Object.values(value).map((entry) => typeof entry === "string" ? goString(entry) : String(entry)).join(", ")}}`;
		return type.startsWith("*") ? `&${literal}` : literal;
	}
	if (typeof value === "string") return goString(value);
	if (typeof value === "number" || typeof value === "boolean") return String(value);
	return "nil";
}
function stripGoPackage(code) {
	return code.replace(/^\s*package\s+\w+\s*/m, "").trim();
}
function goCommonTypes(code) {
	const types = [];
	if (/\bany\b/.test(code) && !/\b(?:type|var|const|func)\s+any\b/.test(code)) types.push("type any = interface{}");
	if (/\*ListNode\b/.test(code) && !/type\s+ListNode\b/.test(code)) types.push("type ListNode struct { Val int; Next *ListNode }");
	if (/\*TreeNode\b/.test(code) && !/type\s+TreeNode\b/.test(code)) types.push("type TreeNode struct { Val int; Left *TreeNode; Right *TreeNode }");
	const needsIntBuiltinBackport = (name) => new RegExp(`(?<![.\\w])${name}\\s*\\(`).test(code) && !new RegExp(`\\bfunc\\s+${name}\\s*\\(`).test(code) && !new RegExp(`\\b(?:var|const|type)\\s+${name}\\b`).test(code);
	if (needsIntBuiltinBackport("min")) types.push("func min(values ...int) int { if len(values) == 0 { panic(\"min requires a value\") }; best := values[0]; for _, value := range values[1:] { if value < best { best = value } }; return best }");
	if (needsIntBuiltinBackport("max")) types.push("func max(values ...int) int { if len(values) == 0 { panic(\"max requires a value\") }; best := values[0]; for _, value := range values[1:] { if value > best { best = value } }; return best }");
	return types.join("\n");
}
function goTreeHelpers(type, withParent, fields = []) {
	const fieldName = (name, fallback) => fields.find((field) => field.name.toLowerCase() === name)?.name ?? fallback;
	const val = fieldName("val", "Val");
	const left = fieldName("left", "Left");
	const right = fieldName("right", "Right");
	const parent = fieldName("parent", "Parent");
	const parentLeft = withParent ? `; child.${parent} = node` : "";
	const parentRight = withParent ? `; child.${parent} = node` : "";
	return [
		"func __runnerNodeInt(value interface{}) int {",
		"	switch typed := value.(type) { case int: return typed; case float64: return int(typed) }",
		"	return 0",
		"}",
		`func __runnerBuildTree(values []interface{}) *${type} {`,
		"	if len(values) == 0 || values[0] == nil { return nil }",
		`\troot := &${type}{${val}: __runnerNodeInt(values[0])}`,
		`\tqueue := []*${type}{root}`,
		"	for i := 1; i < len(values) && len(queue) > 0; {",
		"		node := queue[0]; queue = queue[1:]",
		`\t\tif i < len(values) && values[i] != nil { child := &${type}{${val}: __runnerNodeInt(values[i])}; node.${left} = child${parentLeft}; queue = append(queue, child) }; i++`,
		`\t\tif i < len(values) && values[i] != nil { child := &${type}{${val}: __runnerNodeInt(values[i])}; node.${right} = child${parentRight}; queue = append(queue, child) }; i++`,
		"	}",
		"	return root",
		"}",
		`func __runnerFindTreeNode(root *${type}, selector int) *${type} {`,
		`\tif root == nil { return nil }; queue := []*${type}{root}; all := make([]*${type}, 0)`,
		`\tfor len(queue) > 0 { node := queue[0]; queue = queue[1:]; all = append(all, node); if node.${val} == selector { return node }; if node.${left} != nil { queue = append(queue, node.${left}) }; if node.${right} != nil { queue = append(queue, node.${right}) } }`,
		"	if selector >= 0 && selector < len(all) { return all[selector] }; return root",
		"}",
		`func __runnerFindTreeNodeAt(root *${type}, values []interface{}, selector int) *${type} {`,
		"	if selector < 0 || selector >= len(values) || values[selector] == nil { panic(\"tree selector must reference a non-null serialized index\") }",
		"	if selector == 0 { return root }",
		`\tqueue := []*${type}{root}; cursor := 1`,
		"	for len(queue) > 0 && cursor < len(values) {",
		"		node := queue[0]; queue = queue[1:]",
		`\t\tif cursor < len(values) { if values[cursor] != nil { if cursor == selector { return node.${left} }; queue = append(queue, node.${left}) }; cursor++ }`,
		`\t\tif cursor < len(values) { if values[cursor] != nil { if cursor == selector { return node.${right} }; queue = append(queue, node.${right}) }; cursor++ }`,
		"	}",
		"	panic(\"tree selector was not materialized\")",
		"}"
	];
}
function goNaryHelpers() {
	return [
		"func __runnerBuildNary(labels []int, children [][]int) *NaryNode {",
		"	if len(labels) == 0 { return nil }; nodes := make([]*NaryNode, len(labels))",
		"	for i, label := range labels { nodes[i] = &NaryNode{Val: label} }",
		"	for i, indexes := range children { if i >= len(nodes) { break }; for _, index := range indexes { if index >= 0 && index < len(nodes) { nodes[i].Children = append(nodes[i].Children, nodes[index]) } } }",
		"	return nodes[0]",
		"}",
		"func __runnerBuildNaryValues(values []interface{}) *NaryNode {",
		"	if len(values) == 0 || values[0] == nil { return nil }; nodes := make([]*NaryNode, len(values))",
		"	for i, value := range values { if value != nil { nodes[i] = &NaryNode{Val: __runnerNodeInt(value)} } }",
		"	for i, node := range nodes { if node == nil { continue }; left, right := i*2+1, i*2+2; if left < len(nodes) && nodes[left] != nil { node.Children = append(node.Children, nodes[left]) }; if right < len(nodes) && nodes[right] != nil { node.Children = append(node.Children, nodes[right]) } }",
		"	return nodes[0]",
		"}",
		"func __runnerFindNaryNode(root *NaryNode, selector int) *NaryNode {",
		"	if root == nil { return nil }; queue := []*NaryNode{root}; all := make([]*NaryNode, 0)",
		"	for len(queue) > 0 { node := queue[0]; queue = queue[1:]; all = append(all, node); if node.Val == selector { return node }; queue = append(queue, node.Children...) }",
		"	if selector >= 0 && selector < len(all) { return all[selector] }; return root",
		"}"
	];
}
function buildGoInvocationPlan(body, input, callable, structs, slug) {
	const record = goInputRecord(input);
	const mapped = inputArgs(input, callable.params);
	const setup = [];
	const helpers = [];
	const pointerTypes = callable.paramTypes.map((type) => type.trim().replace(/^\*/, ""));
	const treeType = pointerTypes.find((type) => {
		const fields = structs.get(type)?.map((field) => field.name.toLowerCase()) ?? [];
		return type === "TreeNode" || fields.includes("left") && fields.includes("right");
	});
	const naryType = pointerTypes.includes("NaryNode") ? "NaryNode" : void 0;
	const linkedType = pointerTypes.find((type) => {
		const fields = structs.get(type)?.map((field) => field.name.toLowerCase()) ?? [];
		return type === "ListNode" || fields.includes("next") && !fields.includes("left");
	});
	const graphType = pointerTypes.find((type) => structs.get(type)?.some((field) => field.name.toLowerCase() === "neighbors"));
	let treeRoot = "";
	let naryRoot = "";
	let listRoot = "";
	let graphRoot = "";
	const deleteNodeByIndex = slug === "prep-linked-lists-delete-node" || slug === "delete-node";
	const treeSelectorByIndex = slug === "prep-trees-lowest-common-ancestor-of-a-binary-tree" || slug === "lowest-common-ancestor-of-a-binary-tree";
	if (treeType && Array.isArray(record.tree)) {
		treeRoot = "__runnerTreeRoot";
		setup.push(`${treeRoot} := __runnerBuildTree(${goLiteral(record.tree, "[]interface{}", structs)})`);
		const withParent = structs.get(treeType)?.some((field) => field.name.toLowerCase() === "parent") ?? false;
		helpers.push(...goTreeHelpers(treeType, withParent, structs.get(treeType)));
	}
	if (naryType && (Array.isArray(record.nodes) || Array.isArray(record.tree))) {
		naryRoot = "__runnerNaryRoot";
		if (Array.isArray(record.nodes)) {
			const labels = record.nodes.map((node, index) => {
				if (node == null || typeof node !== "object") return index + 1;
				const item = node;
				const value = Number(item.val ?? item.label);
				return Number.isFinite(value) ? value : index + 1;
			});
			const children = record.nodes.map((node) => {
				if (node == null || typeof node !== "object") return [];
				const value = node.children;
				return Array.isArray(value) ? value.map(Number) : [];
			});
			setup.push(`${naryRoot} := __runnerBuildNary(${goLiteral(labels, "[]int", structs)}, ${goLiteral(children, "[][]int", structs)})`);
		} else setup.push(`${naryRoot} := __runnerBuildNaryValues(${goLiteral(record.tree, "[]interface{}", structs)})`);
		if (!helpers.some((line) => line.includes("__runnerBuildNary"))) helpers.push(...goNaryHelpers());
		if (!helpers.some((line) => line.includes("func __runnerNodeInt"))) helpers.unshift(...goTreeHelpers("TreeNode", false).slice(0, 4));
	}
	if (linkedType && Array.isArray(record.prefixA) && Array.isArray(record.prefixB) && Array.isArray(record.shared)) {
		setup.push(`__runnerSharedTail := __runnerBuildChain(${goLiteral(record.shared, "[]int", structs)}, nil)`, `__runnerHeadA := __runnerBuildChain(${goLiteral(record.prefixA, "[]int", structs)}, __runnerSharedTail)`, `__runnerHeadB := __runnerBuildChain(${goLiteral(record.prefixB, "[]int", structs)}, __runnerSharedTail)`);
		helpers.push(`func __runnerBuildChain(values []int, tail *${linkedType}) *${linkedType} {`, "	head := tail", `\tfor i := len(values) - 1; i >= 0; i-- { head = &${linkedType}{Val: values[i], Next: head} }`, "	return head", "}");
		const linkedParams = callable.params.map((param, index) => ({
			param,
			index
		})).filter(({ index }) => callable.paramTypes[index]?.trim().replace(/^\*/, "") === linkedType);
		if (linkedParams.length === 2) {
			const heads = ["__runnerHeadA", "__runnerHeadB"];
			return {
				args: callable.params.map((_param, index) => {
					const linkedAt = linkedParams.findIndex(({ index: at }) => at === index);
					return linkedAt >= 0 ? heads[linkedAt] : goLiteral(mapped[index], callable.paramTypes[index] ?? "", structs);
				}),
				setup,
				helpers
			};
		}
	}
	if (linkedType) {
		const linkedNodes = Array.isArray(record.nodes) ? record.nodes : null;
		const values = record.vals ?? record.values ?? record.list ?? linkedNodes;
		if (Array.isArray(values)) {
			listRoot = "__runnerListRoot";
			const fields = structs.get(linkedType)?.map((field) => field.name.toLowerCase()) ?? [];
			const withRandom = fields.includes("random");
			const withPrev = fields.includes("prev");
			const hasLoopAt = Object.prototype.hasOwnProperty.call(record, "loopAt");
			const loopAt = Number.isInteger(record.loopAt) && record.loopAt >= 0 && record.loopAt < values.length ? record.loopAt : -1;
			const circular = callable.name === "insert" && record.list === values;
			if (linkedNodes) {
				linkedNodes.forEach((node, index) => {
					const item = node != null && typeof node === "object" ? node : {};
					setup.push(`${index === 0 ? `${listRoot} :=` : `__runnerListNode${index} :=`} &${linkedType}{Val: ${Number(item.val) || 0}}`);
				});
				linkedNodes.forEach((node, index) => {
					const item = node != null && typeof node === "object" ? node : {};
					const current = index === 0 ? listRoot : `__runnerListNode${index}`;
					structs.get(linkedType)?.forEach((field) => {
						if (!field.type.includes(`*${linkedType}`)) return;
						const target = Object.entries(item).find(([key]) => key.toLowerCase() === field.name.toLowerCase())?.[1];
						if (target == null) return;
						const targetIndex = Number(target);
						if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= linkedNodes.length) return;
						setup.push(`${current}.${field.name} = ${targetIndex === 0 ? listRoot : `__runnerListNode${targetIndex}`}`);
					});
				});
			} else {
				setup.push(`${listRoot} := __runnerBuildList(${goLiteral(values, "[]int", structs)}${withRandom ? `, ${goLiteral(record.random ?? [], "[]interface{}", structs)}` : ""}${hasLoopAt ? `, ${loopAt}` : ""})`);
				helpers.push(`func __runnerBuildList(values []int${withRandom ? ", random []interface{}" : ""}${hasLoopAt ? ", loopAt int" : ""}) *${linkedType} {`, `\tif len(values) == 0 { return nil }; nodes := make([]*${linkedType}, len(values))`, `\tfor i, value := range values { nodes[i] = &${linkedType}{Val: value}; if i > 0 { nodes[i-1].Next = nodes[i]${withPrev ? "; nodes[i].Prev = nodes[i-1]" : ""} } }`, ...withRandom ? ["	for i, raw := range random { if i >= len(nodes) || raw == nil { continue }; index := __runnerNodeInt(raw); if index >= 0 && index < len(nodes) { nodes[i].Random = nodes[index] } }"] : [], ...circular ? ["	nodes[len(nodes)-1].Next = nodes[0]"] : [], ...hasLoopAt ? ["	if loopAt >= 0 && loopAt < len(nodes) { nodes[len(nodes)-1].Next = nodes[loopAt] }"] : [], "	return nodes[0]", "}");
				if (deleteNodeByIndex) {
					const next = structs.get(linkedType)?.find((field) => field.name.toLowerCase() === "next")?.name ?? "Next";
					helpers.push(`func __runnerListAt(head *${linkedType}, index int) *${linkedType} {`, "	if index < 0 { panic(\"delete-node target must be non-negative\") }", `\tfor index > 0 && head != nil { head = head.${next}; index-- }`, `\tif head == nil || head.${next} == nil { panic("delete-node target must reference a non-tail node") }`, "	return head", "}");
				}
			}
			if (withRandom && !helpers.some((line) => line.includes("func __runnerNodeInt"))) helpers.unshift(...goTreeHelpers("TreeNode", false).slice(0, 4));
		}
	}
	if (graphType && Array.isArray(record.adj)) {
		graphRoot = "__runnerGraphRoot";
		setup.push(`${graphRoot} := __runnerBuildGraph(${goLiteral(record.adj, "[][]int", structs)})`);
		helpers.push(`func __runnerBuildGraph(adj [][]int) *${graphType} {`, `\tif len(adj) == 0 { return nil }; nodes := make([]*${graphType}, len(adj))`, `\tfor i := range nodes { nodes[i] = &${graphType}{Label: i} }`, "	for i, neighbors := range adj { for _, neighbor := range neighbors { if neighbor >= 0 && neighbor < len(nodes) { nodes[i].Neighbors = append(nodes[i].Neighbors, nodes[neighbor]) } } }", "	return nodes[0]", "}");
	}
	return {
		args: callable.params.map((param, index) => {
			const type = callable.paramTypes[index]?.trim() ?? "";
			const lowered = param.toLowerCase();
			let value = mapped[index];
			if (/^(?:n|numcourses)$/.test(lowered) && goRecordValue(record, param) === void 0) {
				const source = record.adj ?? record.matrix ?? record.grid;
				if (Array.isArray(source)) value = source.length;
			}
			if (/^(?:edges|roads|connections|prerequisites)$/.test(lowered) && Array.isArray(record.adj)) {
				const oneIndexed = runnerOneIndexedGraph(slug, callable.name);
				value = runnerAdjacencyEdges(record.adj, param, slug, oneIndexed ? 1 : 0);
			}
			if (lowered === "start" && runnerOneIndexedGraph(slug, callable.name)) value = Number(record.start) + 1;
			if (lowered === "queries" && record.src !== void 0 && record.dst !== void 0) value = [[record.src, record.dst]];
			if (type === "[][]WEdge" && Array.isArray(record.edges)) value = goWeightedAdjacency(record);
			if (type === "[]uint64" && Array.isArray(record.adj)) value = record.adj.map((neighbors, node) => {
				return [node, ...Array.isArray(neighbors) ? neighbors.map(Number) : []].reduce((mask, bit) => mask + (bit >= 0 && bit < 52 ? 2 ** bit : 0), 0);
			});
			if (treeRoot && type.replace(/^\*/, "") === treeType) return /^(?:root|tree|head)$/i.test(param) ? treeRoot : treeSelectorByIndex ? `__runnerFindTreeNodeAt(${treeRoot}, ${goLiteral(record.tree, "[]interface{}", structs)}, ${Number(value)})` : `__runnerFindTreeNode(${treeRoot}, ${Number(value) || 0})`;
			if (naryRoot && type.replace(/^\*/, "") === naryType) return /^(?:root|tree)$/i.test(param) ? naryRoot : `__runnerFindNaryNode(${naryRoot}, ${Number(value) || 0})`;
			if (listRoot && type.replace(/^\*/, "") === linkedType) return deleteNodeByIndex ? `__runnerListAt(${listRoot}, ${Number(record.target)})` : listRoot;
			if (graphRoot && type.replace(/^\*/, "") === graphType) return graphRoot;
			if (type === "Robot" && Array.isArray(record.room)) {
				const start = Array.isArray(record.start) ? record.start : [0, 0];
				helpers.push("type __runnerRobotState struct { room [][]int; row, col, direction int }", "func (robot *__runnerRobotState) Move() bool { dirs := [4][2]int{{-1,0},{0,1},{1,0},{0,-1}}; nextRow, nextCol := robot.row+dirs[robot.direction][0], robot.col+dirs[robot.direction][1]; if nextRow < 0 || nextRow >= len(robot.room) || nextCol < 0 || nextCol >= len(robot.room[nextRow]) || robot.room[nextRow][nextCol] == 0 { return false }; robot.row, robot.col = nextRow, nextCol; return true }", "func (robot *__runnerRobotState) TurnLeft() { robot.direction = (robot.direction + 3) % 4 }", "func (robot *__runnerRobotState) TurnRight() { robot.direction = (robot.direction + 1) % 4 }", "func (robot *__runnerRobotState) Clean() { robot.room[robot.row][robot.col] = 2 }");
				return `&__runnerRobotState{room: ${goLiteral(record.room, "[][]int", structs)}, row: ${Number(start[0]) || 0}, col: ${Number(start[1]) || 0}}`;
			}
			if (type === "Master" && record.secret !== void 0 && /type\s+FakeMaster\b/.test(body)) return `&FakeMaster{secret: ${goString(record.secret)}}`;
			if (type === "BinaryMatrix" && Array.isArray(record.grid)) return `BinaryMatrix{grid: ${goLiteral(record.grid, "[][]int", structs)}}`;
			if (type === "[]*NestedInteger") {
				helpers.push("func __runnerNested(values []interface{}) []*NestedInteger {", "	out := make([]*NestedInteger, 0, len(values)); for _, value := range values { if nested, ok := value.([]interface{}); ok { out = append(out, &NestedInteger{List: __runnerNested(nested)}) } else { out = append(out, &NestedInteger{Integer: true, Val: __runnerNodeInt(value)}) } }; return out", "}");
				if (!helpers.some((line) => line.includes("func __runnerNodeInt"))) helpers.unshift(...goTreeHelpers("TreeNode", false).slice(0, 4));
				return `__runnerNested(${goLiteral(value, "[]interface{}", structs)})`;
			}
			if (lowered === "prefix" && Array.isArray(record.matrix) && /func\s+newRangeSumMatrix\b/.test(body)) return `newRangeSumMatrix(${goLiteral(record.matrix, "[][]int", structs)})`;
			if (record.points && Array.isArray(record.points) && /^p\d+$/.test(lowered)) value = record.points[Number(lowered.slice(1)) - 1];
			if (record.intervals && lowered === "a") value = record.intervals.map((interval) => Array.isArray(interval) ? interval[0] : interval);
			if (record.intervals && lowered === "key" && value === void 0) {
				const first = record.intervals[0];
				value = Array.isArray(first) ? first[1] : 0;
			}
			if (/^(?:input_?map|mapping)$/.test(lowered) && Array.isArray(record.pairs)) value = Object.fromEntries(record.pairs.filter(Array.isArray).map((pair) => [String(pair[0]), pair[1]]));
			return goLiteral(value, type, structs);
		}),
		setup,
		helpers,
		...deleteNodeByIndex && listRoot ? { voidEcho: [listRoot] } : {}
	};
}
/**
* Reader/writer solver entry points (`Solve...(r io.Reader, w io.Writer)` with
* array-form ops): feed the shared stdin-style payload through an in-memory
* reader and print the writer's contents as one JSON string, mirroring the
* Python harness's StringIO path byte for byte.
*/
function buildGoIoSolverProgram(body, record) {
	if (!Array.isArray(record.ops)) return null;
	const solver = goCallables(body).find((callable) => callable.params.length === 2 && /\bReader\b/.test(callable.paramTypes[0] ?? "") && /\bWriter\b/.test(callable.paramTypes[1] ?? ""));
	if (!solver) return null;
	const harness = [
		...GO_PRINT_HELPERS,
		"",
		"func main() {",
		"	__runnerBuffer := &__runner_bytes.Buffer{}",
		`\t${solver.name}(__runner_strings.NewReader(${JSON.stringify(ioSolverPayload(record))}), __runnerBuffer)`,
		"	__runnerPrint(__runnerBuffer.String())",
		"}"
	].join("\n");
	return {
		ok: true,
		program: {
			source: `${[
				"package main",
				GO_HARNESS_IMPORT,
				body,
				goCommonTypes(body),
				harness
			].filter(Boolean).join("\n\n")}\n`,
			harness,
			stdin: "",
			entrypoint: solver.name
		}
	};
}
/**
* Two-instance methods (`a.DotProduct(b)`): a {nums1, nums2} sample constructs
* both operands through the reference constructor and prints the pairing
* method's result. The Python harness mirrors this drive.
*/
function buildGoPairProgram(body, record) {
	if (!Array.isArray(record.nums1) || !Array.isArray(record.nums2)) return null;
	const structs = goStructTypes(body);
	const method = goMethods(body).find((candidate) => candidate.params.length === 1 && (candidate.paramTypes[0] ?? "").replace(/^\*/, "") === candidate.owner && candidate.returnType.trim() !== "");
	if (!method) return null;
	const constructor = goCallables(body).find((callable) => callable.params.length === 1 && callable.returnType.replace(/[()*\s]/g, "") === method.owner);
	if (!constructor) return null;
	const secondArg = (method.paramTypes[0] ?? "").startsWith("*") ? "&__runnerSecond" : "__runnerSecond";
	const harness = [
		...GO_PRINT_HELPERS,
		"",
		"func main() {",
		`\t__runnerFirst := ${constructor.name}(${goLiteral(record.nums1, constructor.paramTypes[0] ?? "[]int", structs)})`,
		`\t__runnerSecond := ${constructor.name}(${goLiteral(record.nums2, constructor.paramTypes[0] ?? "[]int", structs)})`,
		`\t__runnerPrint(__runnerFirst.${method.name}(${secondArg}))`,
		"}"
	].join("\n");
	return {
		ok: true,
		program: {
			source: `${[
				"package main",
				GO_HARNESS_IMPORT,
				body,
				goCommonTypes(body),
				harness
			].filter(Boolean).join("\n\n")}\n`,
			harness,
			stdin: "",
			entrypoint: `${method.owner}.${method.name}`
		}
	};
}
/** Deterministic listing of what remains under root: dirs get a trailing `/`. */
var GO_LIST_TREE_HELPER = [
	"func __runnerListTree(root string) []string {",
	"	out := []string{}",
	"	var walk func(dir string)",
	"	walk = func(dir string) {",
	"		items, err := __runner_os.ReadDir(dir)",
	"		if err != nil { return }",
	"		for _, item := range items {",
	"			path := dir + \"/\" + item.Name()",
	"			if item.IsDir() { out = append(out, path + \"/\"); walk(path) } else { out = append(out, path) }",
	"		}",
	"	}",
	"	if info, err := __runner_os.Stat(root); err == nil && info.IsDir() { walk(root) }",
	"	return out",
	"}"
];
/**
* Sample shapes that describe a real filesystem: a single file's contents
* (`text`/`content`), a flat entry list with sizes (`entries`), or a nested
* directory tree (`root`). The solutions genuinely open paths, so the harness
* materializes the sample inside the run's working directory. Sizes are
* applied with Truncate so multi-megabyte fixtures stay sparse.
*/
function goFileShape(record) {
	const single = typeof record.text === "string" ? record.text : typeof record.content === "string" ? record.content : null;
	if (single !== null) return {
		kind: "single",
		rootArg: "\"__runner_input.txt\"",
		setup: [`__runner_os.WriteFile("__runner_input.txt", []byte(${goString(single)}), 0644)`]
	};
	if (Array.isArray(record.entries) && record.entries.length > 0) {
		const setup = [];
		for (const entry of record.entries) {
			if (entry == null || typeof entry !== "object") return null;
			const item = entry;
			const path = String(item.path ?? "");
			if (!path || path.startsWith("/") || path.includes("..")) return null;
			if (item.isDir) setup.push(`__runner_os.MkdirAll(${goString(path)}, 0755)`);
			else {
				const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
				if (parent) setup.push(`__runner_os.MkdirAll(${goString(parent)}, 0755)`);
				setup.push(`__runner_os.WriteFile(${goString(path)}, []byte{}, 0644)`);
				const size = Number(item.size) || 0;
				if (size > 0) setup.push(`__runner_os.Truncate(${goString(path)}, ${size})`);
			}
		}
		const first = record.entries[0];
		const root = String(first.path ?? "").split("/")[0] ?? "";
		if (!root) return null;
		return {
			kind: "entries",
			rootArg: goString(root),
			setup
		};
	}
	const tree = record.root;
	if (tree != null && typeof tree === "object" && !Array.isArray(tree)) {
		const node = tree;
		if (typeof node.name === "string" && Array.isArray(node.children)) {
			const setup = [];
			const emit = (item, base) => {
				const name = String(item.name ?? "");
				if (!name || name.includes("/") || name.includes("..")) return false;
				const path = base ? `${base}/${name}` : name;
				setup.push(`__runner_os.MkdirAll(${goString(path)}, 0755)`);
				for (const file of Array.isArray(item.files) ? item.files : []) {
					const fileName = String(file);
					if (!fileName || fileName.includes("/")) return false;
					setup.push(`__runner_os.WriteFile(${goString(`${path}/${fileName}`)}, []byte("x"), 0644)`);
				}
				for (const child of Array.isArray(item.children) ? item.children : []) {
					if (child == null || typeof child !== "object") return false;
					if (!emit(child, path)) return false;
				}
				return true;
			};
			if (!emit(node, "")) return null;
			return {
				kind: "tree",
				rootArg: goString(String(node.name)),
				setup
			};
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
function buildGoFileProgram(body, record, slug) {
	if (!/(?<![\w.])os\s*\.\s*[A-Z]/.test(body)) return null;
	const shape = goFileShape(record);
	if (!shape) return null;
	const callables = goCallables(body);
	const methods = goMethods(body);
	const helpers = [...GO_PRINT_HELPERS];
	const lines = [...shape.setup];
	const iteratorOwner = methods.find((method) => /^hasnext$/i.test(method.name) && methods.some((other) => other.owner === method.owner && /^next$/i.test(other.name)))?.owner;
	const iteratorConstructor = iteratorOwner ? callables.find((callable) => callable.returnType.includes(`*${iteratorOwner}`)) : void 0;
	if (shape.kind === "single" && iteratorConstructor && iteratorOwner) {
		const hasNext = methods.find((method) => method.owner === iteratorOwner && /^hasnext$/i.test(method.name));
		const next = methods.find((method) => method.owner === iteratorOwner && /^next$/i.test(method.name));
		const multi = iteratorConstructor.returnType.trim().startsWith("(");
		lines.push(multi ? `__runnerIt, __runnerErr := ${iteratorConstructor.name}(${shape.rootArg})` : `__runnerIt := ${iteratorConstructor.name}(${shape.rootArg})`, ...multi ? ["if __runnerErr != nil { __runnerPrint(map[string]interface{}{\"error\": __runnerErr.Error()}); return }"] : [], "__runnerOuts := make([]interface{}, 0)", `for __runnerIt.${hasNext.name}() { __runnerOuts = append(__runnerOuts, __runnerIt.${next.name}()) }`, "__runnerPrint(__runnerOuts)");
	} else {
		const entry = bestCallable(callables.filter((callable) => callable.params.length === 1 && callable.paramTypes[0]?.trim() === "string"), record, slug);
		if (!entry) return null;
		const returns = entry.returnType.trim();
		const returnParts = returns.startsWith("(") && returns.endsWith(")") ? splitTopLevel(returns.slice(1, -1)) : returns ? [returns] : [];
		const call = `${entry.name}(${shape.rootArg})`;
		if (returnParts.length === 2 && returnParts[1] === "error") lines.push(`__runnerVal, __runnerErr := ${call}`, "if __runnerErr != nil { __runnerPrint(map[string]interface{}{\"error\": __runnerErr.Error()}); return }", "__runnerPrint(__runnerVal)");
		else if (returnParts.length === 1 && returnParts[0] === "error") {
			lines.push(`__runnerErr := ${call}`, "if __runnerErr != nil { __runnerPrint(map[string]interface{}{\"error\": __runnerErr.Error()}); return }");
			if (shape.kind === "single") lines.push(`__runnerData, _ := __runner_os.ReadFile(${shape.rootArg})`, "__runnerPrint(string(__runnerData))");
			else {
				helpers.push(...GO_LIST_TREE_HELPER);
				lines.push(`__runnerPrint(__runnerListTree(${shape.rootArg}))`);
			}
		} else if (returnParts.length === 1) lines.push(`__runnerPrint(${call})`);
		else return null;
	}
	const harness = [
		...helpers,
		"",
		"func main() {",
		...lines.map((line) => `\t${line}`),
		"}"
	].join("\n");
	return {
		ok: true,
		program: {
			source: `${[
				"package main",
				GO_HARNESS_IMPORT,
				body,
				goCommonTypes(body),
				harness
			].filter(Boolean).join("\n\n")}\n`,
			harness,
			stdin: "",
			entrypoint: "file sample"
		}
	};
}
/**
* read4-style adapters (`solution(read4) → read(buf, n)`): materialize the
* sample's chunks as the underlying file, hand the entry point a real read4,
* and drive the returned reader once per requested length. Each read reports
* [count, text] so both the byte count and the delivered characters grade.
*/
function buildGoRead4Program(body, record, slug) {
	if (!slug?.includes("read4")) return null;
	if (!Array.isArray(record.chunks) || !Array.isArray(record.reads)) return null;
	const callable = goCallables(body).find((candidate) => candidate.params.length === 1 && /^func\s*\(/.test(candidate.paramTypes[0]?.trim() ?? "") && /^func\s*\(/.test(candidate.returnType.trim()));
	if (!callable) return null;
	const data = record.chunks.map(String).join("");
	const reads = record.reads.map(Number).filter(Number.isFinite);
	const harness = [
		...GO_PRINT_HELPERS,
		"",
		"func main() {",
		`\t__runnerData := []byte(${JSON.stringify(data)})`,
		"	__runnerPos := 0",
		"	__runnerRead4 := func(buf []byte) int {",
		"		limit := len(__runnerData) - __runnerPos",
		"		if limit > 4 { limit = 4 }",
		"		if limit > len(buf) { limit = len(buf) }",
		"		copy(buf, __runnerData[__runnerPos:__runnerPos+limit])",
		"		__runnerPos += limit",
		"		return limit",
		"	}",
		`\t__runnerReader := ${callable.name}(__runnerRead4)`,
		"	__runnerOuts := make([]interface{}, 0)",
		`\tfor _, __runnerN := range []int{${reads.join(", ")}} {`,
		"		__runnerBuf := make([]byte, __runnerN)",
		"		__runnerGot := __runnerReader(__runnerBuf, __runnerN)",
		"		__runnerOuts = append(__runnerOuts, []interface{}{__runnerGot, string(__runnerBuf[:__runnerGot])})",
		"	}",
		"	__runnerPrint(__runnerOuts)",
		"}"
	].join("\n");
	return {
		ok: true,
		program: {
			source: `${[
				"package main",
				GO_HARNESS_IMPORT,
				body,
				goCommonTypes(body),
				harness
			].filter(Boolean).join("\n\n")}\n`,
			harness,
			stdin: "",
			entrypoint: callable.name
		}
	};
}
function buildGoProgram(code, input, slug) {
	const body = stripGoPackage(code);
	if (/func\s+main\s*\(/.test(body)) return {
		ok: true,
		program: {
			source: `package main\n\n${body}\n`,
			harness: "Your func main() is the entrypoint, so no hidden harness was added.",
			stdin: JSON.stringify(input),
			entrypoint: "main"
		}
	};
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
	if (!callable) return {
		ok: false,
		error: "No runnable Go function was found in this solution."
	};
	const missingArgs = missingHarnessArgsError(callable.params, input);
	if (missingArgs) return {
		ok: false,
		error: missingArgs
	};
	if (callable.paramTypes.some((type) => !type)) return {
		ok: false,
		error: `Could not read the parameter types for ${callable.name}.`
	};
	const structs = goStructTypes(body);
	const plan = buildGoInvocationPlan(body, input, callable, structs, slug);
	const args = plan.args;
	const returns = callable.returnType.trim();
	const returnParts = returns.startsWith("(") && returns.endsWith(")") ? splitTopLevel(returns.slice(1, -1)) : returns ? [returns] : [];
	const invocationSetup = [...plan.setup];
	const callArgs = returnParts.length === 0 ? args.map((arg, index) => {
		const name = `__runnerArg${index}`;
		invocationSetup.push(`${name} := ${arg}`);
		return name;
	}) : args;
	const call = `${callable.name}(${callArgs.join(", ")})`;
	const echoExprs = plan.voidEcho ?? callArgs.map((name, index) => (args[index] ?? "").includes("__runnerRobotState{") ? `${name}.room` : name);
	const record = goInputRecord(input);
	const streamSource = record.stream ?? record.nums;
	const pointerReturn = /^\*([A-Za-z_]\w*)$/.exec(returnParts[0] ?? "")?.[1];
	const evaluateMethod = pointerReturn ? goMethods(body).find((method) => method.owner === pointerReturn && method.params.length === 0 && /^evaluate$/i.test(method.name) && method.returnType.trim() !== "") : void 0;
	let invocation = `${call}`;
	if (returnParts.length === 1 && /^func\s*\(/.test(returnParts[0] ?? "") && Array.isArray(streamSource)) invocation = [
		`__runnerFn := ${call}`,
		"__runnerOuts := make([]interface{}, 0)",
		`for _, __runnerItem := range ${goLiteral(streamSource, "[]int", structs)} { __runnerOuts = append(__runnerOuts, __runnerFn(__runnerItem)) }`,
		"__runnerPrint(__runnerOuts)"
	].join("\n	");
	else if (evaluateMethod) invocation = `__runnerPrint(${call}.${evaluateMethod.name}())`;
	else if (returnParts.length === 1) invocation = `__runnerPrint(${call})`;
	else if (returnParts.length > 1) {
		const names = returnParts.map((_, index) => `__runnerResult${index}`);
		invocation = `${names.join(", ")} := ${call}\n\t__runnerPrint([]interface{}{${names.join(", ")}})`;
	} else if (callArgs.length === 1) invocation = `${call}\n\t__runnerPrint(${echoExprs[0]})`;
	else invocation = `${call}\n\t__runnerPrint([]interface{}{${echoExprs.join(", ")}})`;
	const helpers = [...GO_PRINT_HELPERS, ...plan.helpers];
	helpers.push(...goLiteralHelpers(args.join(" "), helpers));
	const mainBody = [...invocationSetup, invocation].join("\n	");
	const harness = `${helpers.join("\n")}\n\nfunc main() {\n\t${mainBody}\n}`;
	return {
		ok: true,
		program: {
			source: `${[
				"package main",
				GO_HARNESS_IMPORT,
				body,
				goCommonTypes(body),
				harness
			].filter(Boolean).join("\n\n")}\n`,
			harness,
			stdin: "",
			entrypoint: callable.name
		}
	};
}
var GO_MAIN_OPEN = "func main() {";
/** Split a single-case Go build into shared prefix, harness helpers, and main body. */
function goCaseParts(program) {
	if (program.stdin !== "") return null;
	const { source, harness } = program;
	if (!source.endsWith(`${harness}\n`)) return null;
	const mainAt = harness.lastIndexOf(GO_MAIN_OPEN);
	if (mainAt < 0) return null;
	const rest = harness.slice(mainAt + 13);
	const closeAt = rest.lastIndexOf("}");
	if (closeAt < 0) return null;
	return {
		prefix: source.slice(0, source.length - harness.length - 1),
		helpers: harness.slice(0, mainAt),
		body: rest.slice(0, closeAt)
	};
}
/**
* One Go program that runs every canonical case: each case's single-run main
* body becomes __runnerSuiteCaseN and the suite main brackets each call with
* stdout markers. A panic aborts the run, which the caller detects as a
* marker mismatch and retries case by case.
*/
function buildGoSuiteProgram(code, inputs, slug) {
	const parts = [];
	for (const input of inputs) {
		const built = buildGoProgram(code, input, slug);
		if (!built.ok) return built;
		const casePart = goCaseParts(built.program);
		if (!casePart) return {
			ok: false,
			error: "This Go solution runs its own main, so cases run one by one."
		};
		parts.push(casePart);
	}
	const [first] = parts;
	if (!first) return {
		ok: false,
		error: "The suite has no runnable cases."
	};
	if (parts.some((part) => part.prefix !== first.prefix || part.helpers !== first.helpers)) return {
		ok: false,
		error: "Suite cases need different harnesses, so cases run one by one."
	};
	const caseFunctions = parts.map((part, index) => `func __runnerSuiteCase${index}() {${part.body}}`);
	const mainLines = parts.flatMap((_, index) => [
		`\t__runner_fmt.Println(${JSON.stringify(suiteCaseMarker(index, "BEGIN"))})`,
		`\t__runnerSuiteRun(__runnerSuiteCase${index})`,
		`\t__runner_fmt.Println(${JSON.stringify(suiteCaseMarker(index, "END"))})`
	]);
	const harness = [
		first.helpers.trimEnd(),
		caseFunctions.join("\n\n"),
		[
			"func __runnerSuiteRun(run func()) {",
			"	original, err := __runner_os.Getwd()",
			"	if err != nil { panic(\"runner suite isolation getwd failed: \" + err.Error()) }",
			"	directory, err := __runner_os.MkdirTemp(\"\", \"linear-learn-suite-\")",
			"	if err != nil { panic(\"runner suite isolation mkdir failed: \" + err.Error()) }",
			"	if err = __runner_os.Chdir(directory); err != nil {",
			"		__runner_os.RemoveAll(directory)",
			"		panic(\"runner suite isolation chdir failed: \" + err.Error())",
			"	}",
			"	defer func() {",
			"		if err := __runner_os.Chdir(original); err != nil { panic(\"runner suite isolation restore failed: \" + err.Error()) }",
			"		if err := __runner_os.RemoveAll(directory); err != nil { panic(\"runner suite isolation cleanup failed: \" + err.Error()) }",
			"	}()",
			"	run()",
			"}"
		].join("\n"),
		`func main() {\n${mainLines.join("\n")}\n}`
	].filter(Boolean).join("\n\n");
	return {
		ok: true,
		program: {
			source: `${first.prefix}${harness}\n`,
			harness,
			stdin: "",
			entrypoint: `suite of ${countLabel(inputs.length, "case")}`
		}
	};
}
// src/lib/run/harness/java.ts
/** Java harness: class/method discovery, literal rendering, and program assembly. */
var lastClassesCode = null;
var lastClasses = [];
function javaClasses(code) {
	if (code === lastClassesCode) return lastClasses;
	const classes = scanJavaClasses(code);
	lastClassesCode = code;
	lastClasses = classes;
	return classes;
}
function scanJavaClasses(code) {
	const classes = [];
	for (const match of code.matchAll(/\b(?:class|record)\s+([A-Za-z_$][\w$]*)[^\{]*\{/g)) {
		const bodyStart = (match.index ?? 0) + match[0].lastIndexOf("{");
		let depth = 1;
		let end = code.length;
		for (let index = bodyStart + 1; index < code.length; index += 1) {
			if (code[index] === "{") depth += 1;
			else if (code[index] === "}") depth -= 1;
			if (depth === 0) {
				end = index;
				break;
			}
		}
		classes.push({
			name: match[1] ?? "Solution",
			path: match[1] ?? "Solution",
			start: match.index ?? 0,
			bodyStart,
			end
		});
	}
	classes.forEach((item) => {
		const parent = classes.filter((candidate) => candidate !== item && candidate.start < item.start && candidate.end > item.end).sort((a, b) => b.start - a.start)[0];
		if (parent) item.path = `${parent.path}.${item.name}`;
	});
	return classes;
}
function javaHarnessType(code, rawType) {
	let type = rawType;
	for (const item of javaClasses(code)) {
		if (item.path === item.name) continue;
		const escaped = item.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		type = type.replace(new RegExp(`(?<![\\w$.])${escaped}(?![\\w$])`, "g"), item.path);
	}
	return type;
}
function javaDeclarationStart(code, item) {
	const lineStart = code.lastIndexOf("\n", item.start - 1) + 1;
	const prefix = code.slice(lineStart, item.start);
	if (!/^[ \t]*(?:(?:public|protected|private|static|final|abstract|strictfp|sealed|non-sealed)[ \t]+)*$/.test(prefix)) return item.start;
	let start = lineStart;
	while (start > 0) {
		const previousEnd = start - 1;
		const previousStart = code.lastIndexOf("\n", previousEnd - 1) + 1;
		if (!code.slice(previousStart, previousEnd).trim().startsWith("@")) break;
		start = previousStart;
	}
	return start;
}
/** Put a declared Main before helper classes for runners that launch the first class in a file. */
function javaMainFirstSource(code) {
	const topLevel = javaClasses(code).filter((item) => !item.path.includes("."));
	const main = topLevel.find((item) => item.name === "Main");
	const first = topLevel[0];
	if (!main || !first || main === first) return code;
	const mainStart = javaDeclarationStart(code, main);
	const insertion = javaDeclarationStart(code, first);
	if (mainStart <= insertion) return code;
	let mainEnd = main.end + 1;
	while (mainEnd < code.length && /\s/.test(code[mainEnd] ?? "")) mainEnd += 1;
	const declaration = code.slice(mainStart, main.end + 1).trim();
	const remaining = code.slice(0, mainStart) + code.slice(mainEnd);
	return `${remaining.slice(0, insertion)}${declaration}\n\n${remaining.slice(insertion)}`;
}
function javaClassForType(code, rawType) {
	const type = rawType.replace(/.*\./, "").replace(/<.*$/, "").replace(/\[\]$/, "").trim();
	return javaClasses(code).find((item) => item.name === type);
}
function javaClassBody(code, rawType) {
	const item = javaClassForType(code, rawType);
	return item ? code.slice(item.bodyStart + 1, item.end) : "";
}
/** Words that open a statement: `} else if (x) {` must never read as a method `if`. */
var JAVA_STATEMENT_WORDS = /* @__PURE__ */ new Set([
	"assert",
	"case",
	"catch",
	"do",
	"else",
	"for",
	"if",
	"new",
	"return",
	"switch",
	"synchronized",
	"throw",
	"try",
	"while"
]);
var JAVA_TYPE_KEYWORDS = /* @__PURE__ */ new Set([
	"record",
	"class",
	"interface",
	"enum"
]);
function javaCallables(code) {
	const classes = javaClasses(code);
	const outerOwner = classes.find((item) => item.path === "Solution")?.path ?? classes[0]?.path ?? "Solution";
	const callables = [];
	for (const match of code.matchAll(/(?:(public|protected|private)\s+)?(?:(static)\s+)?(?:final\s+)?([A-Za-z_$][\w$<>\[\], ?.]*?)\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*(?:throws\s+[^\{]+)?\{/g)) {
		const name = match[4] ?? "";
		const position = match.index ?? 0;
		const owner = classes.filter((item) => item.bodyStart < position && item.end > position).sort((a, b) => b.start - a.start)[0]?.path ?? outerOwner;
		if (!name || name === owner.split(".").pop()) continue;
		const returnWords = (match[3] ?? "").trim().split(/\s+/);
		if (JAVA_STATEMENT_WORDS.has(name) || JAVA_STATEMENT_WORDS.has(returnWords.at(-1) ?? "")) continue;
		if (JAVA_TYPE_KEYWORDS.has(returnWords.at(-1) ?? "")) continue;
		const params = [];
		const paramTypes = [];
		for (const [index, rawParam] of splitTopLevel(match[5] ?? "").entries()) {
			const tokens = rawParam.replace(/@[A-Za-z_$][\w$]*(?:\([^)]*\))?\s*/g, "").replace(/^final\s+/, "").trim().split(/\s+/).filter(Boolean);
			const rawName = tokens.pop() ?? `arg${index}`;
			const arraySuffix = rawName.endsWith("[]") ? "[]" : "";
			params.push(rawName.replace(/\[\]$/, ""));
			paramTypes.push(`${tokens.join(" ")}${arraySuffix}`.trim());
		}
		callables.push({
			name,
			params,
			paramTypes,
			returnType: (match[3] ?? "").trim(),
			owner,
			static: match[2] === "static",
			visibility: match[1] ?? ""
		});
	}
	return callables;
}
function javaHelperSuffix(rawType) {
	return rawType.replace(/.*\./, "").replace(/[^A-Za-z0-9_$]/g, "");
}
function javaParameterParts(raw) {
	const tokens = raw.replace(/@[A-Za-z_$][\w$]*(?:\([^)]*\))?\s*/g, "").replace(/^final\s+/, "").trim().split(/\s+/).filter(Boolean);
	const rawName = tokens.pop() ?? "arg";
	const arraySuffix = rawName.endsWith("[]") ? "[]" : "";
	return {
		name: rawName.replace(/\[\]$/, ""),
		type: `${tokens.join(" ")}${arraySuffix}`.trim()
	};
}
function javaRecordComponents(code, item) {
	const header = code.slice(item.start, item.bodyStart);
	if (!/\brecord\b/.test(header)) return null;
	const match = header.match(/\(([^)]*)\)\s*$/);
	if (!match) return null;
	return splitTopLevel(match[1] ?? "").filter(Boolean).map(javaParameterParts);
}
function javaConstructors(code, rawType) {
	const item = javaClassForType(code, rawType);
	if (!item) return [];
	const body = javaClassBody(code, rawType);
	const pattern = new RegExp(`(?:public|protected|private)?\\s*${item.name}\\s*\\(([^)]*)\\)\\s*(?:throws\\s+[^{]+)?\\{`, "g");
	const constructors = [...body.matchAll(pattern)].map((match) => splitTopLevel(match[1] ?? "").filter(Boolean).map(javaParameterParts));
	if (constructors.length) return constructors;
	const recordComponents = javaRecordComponents(code, item);
	return recordComponents ? [recordComponents] : [];
}
function javaNodeValueField(code, rawType) {
	return javaClassBody(code, rawType).match(/\b(?:public\s+|private\s+|protected\s+)?(?:int|long|Integer|Long)\s+(val|value)\b/)?.[1] ?? null;
}
function javaNodeCreation(code, rawType, value) {
	const nodeClass = javaClassForType(code, rawType);
	const qualified = nodeClass?.path ?? rawType;
	if (!nodeClass && rawType.trim() === "ListNode") return `new ListNode(${value})`;
	const constructor = javaConstructors(code, rawType).filter((params) => params.length > 0).sort((a, b) => a.length - b.length)[0];
	if (!constructor) return `new ${qualified}()`;
	return `new ${qualified}(${constructor.map((param, index) => index === 0 ? value : javaLiteral(void 0, param.type, code)).join(", ")})`;
}
function javaNodeInitialize(code, rawType, target, valueExpr) {
	if (rawType === "TreeNode" && !/class\s+TreeNode\b/.test(code)) return [`${target} = new TreeNode(${valueExpr});`];
	const create = javaNodeCreation(code, rawType, valueExpr);
	const hasValueCtor = javaConstructors(code, rawType).some((params) => params.length > 0);
	const field = javaNodeValueField(code, rawType);
	if (hasValueCtor || !field) return [`${target} = ${create};`];
	return [`${target} = ${create};`, `${target}.${field} = ${valueExpr};`];
}
function javaLiteral(value, rawType, code = "") {
	const type = rawType.trim().replace(/^final\s+/, "");
	if (value == null) {
		if (type === "boolean") return "false";
		if (type === "char") return `'\\0'`;
		if (/^(?:byte|short|int|long|float|double)$/.test(type)) return "0";
		return "null";
	}
	if (type === "String" || type === "java.lang.String") return JSON.stringify(String(value));
	if (type === "Path" || type === "java.nio.file.Path") return `java.nio.file.Paths.get(${JSON.stringify(String(value))})`;
	if (type === "char" || type === "Character") return `'${(String(value)[0] ?? "\0").replaceAll("'", "\\'")}'`;
	if ((type === "char[]" || type === "Character[]") && typeof value === "string") return `new char[]{${[...value].map((char) => `'${char.replaceAll("'", "\\'")}'`).join(", ")}}`;
	if ((type === "char[][]" || type === "Character[][]") && Array.isArray(value) && value.every((entry) => typeof entry === "string")) return `new char[][]{${value.map((row) => javaLiteral(row, "char[]", code)).join(", ")}}`;
	if (type === "boolean" || type === "Boolean") return value ? "true" : "false";
	if (type === "byte" || type === "Byte") {
		if (typeof value === "string" && value.length === 1) return `((byte)'${value.replaceAll("'", "\\'")}')`;
		const numeric = Number(value);
		return `(byte)${Number.isFinite(numeric) ? String(numeric) : "0"}`;
	}
	if (/^(?:short|int|Integer|long|Long|float|Float|double|Double)$/.test(type)) {
		const suffix = /^(?:long|Long)$/.test(type) ? "L" : /^(?:float|Float)$/.test(type) ? "f" : "";
		return `${Number.isFinite(Number(value)) ? String(value) : "0"}${suffix}`;
	}
	const baseType = type.replace(/.*\./, "");
	const classBody = javaClassBody(code, baseType);
	if (Array.isArray(value) && (baseType === "TreeNode" || /\b(?:TreeNode|Node)\s+(?:left|right)\b|\b(?:left|right)\s*[,;]/.test(classBody))) return `__runnerTree${javaHelperSuffix(baseType)}(${javaLiteral(value, "Integer[]", code)})`;
	if (Array.isArray(value) && (baseType === "ListNode" || baseType === "RandomNode" || baseType === "DLLNode" || /\b\w+\s+next\b/.test(classBody))) return `__runnerList${javaHelperSuffix(baseType)}(${javaLiteral(value, "int[]", code)})`;
	if (type.endsWith("[]")) {
		const inner = type.slice(0, -2).trim() || "Object";
		if ((inner === "byte" || inner === "Byte") && typeof value === "string") return `new byte[]{${[...value].map((char) => `((byte)'${char.replaceAll("'", "\\'")}')`).join(", ")}}`;
		const values = Array.isArray(value) ? value : value != null && typeof value === "object" ? Object.values(value) : [value];
		if ((inner === "byte[]" || inner === "Byte[]") && Array.isArray(value) && value.every((entry) => typeof entry === "string")) return `new byte[][]{${value.map((row) => javaLiteral(row, "byte[]", code)).join(", ")}}`;
		return `new ${javaClassForType(code, inner)?.path ?? inner}[]{${values.map((entry) => javaLiteral(entry, inner, code)).join(", ")}}`;
	}
	const listMatch = type.match(/(?:java\.util\.)?(?:List|Collection)<(.+)>/);
	if (listMatch) {
		const inner = listMatch[1]?.trim() || "Object";
		const values = Array.isArray(value) ? value : [value];
		if (/^(?:java\.util\.)?List<(?:java\.lang\.)?Integer>$/.test(inner) && values.length >= 128 && values.every((row) => Array.isArray(row) && row.every((n) => Number.isInteger(n) && (n | 0) === n))) {
			const packed = values.map((row) => row.join(",")).join(";");
			if (packed.length < 65535) return `java.util.Arrays.stream(${JSON.stringify(packed)}.split(";", -1)).map(__runnerRow -> __runnerRow.isEmpty() ? java.util.Arrays.<Integer>asList() : java.util.Arrays.asList(java.util.Arrays.stream(__runnerRow.split(",")).map(Integer::valueOf).toArray(Integer[]::new))).collect(java.util.stream.Collectors.toList())`;
		}
		return `java.util.Arrays.asList(${values.map((entry) => javaLiteral(entry, inner, code)).join(", ")})`;
	}
	const mapMatch = type.match(/(?:java\.util\.)?Map<([^,]+),\s*(.+)>/);
	if (mapMatch && (Array.isArray(value) || typeof value === "object")) {
		const keyType = mapMatch[1]?.trim() ?? "Object";
		const valueType = mapMatch[2]?.trim() ?? "Object";
		return `new java.util.LinkedHashMap<${javaClassForType(code, keyType)?.path ?? keyType}, ${javaClassForType(code, valueType)?.path ?? valueType}>() {{ ${(Array.isArray(value) ? value.every((entry) => entry != null && typeof entry === "object" && !Array.isArray(entry) && ("id" in entry || "key" in entry)) ? value.map((entry) => {
			const item = entry;
			return [item.id ?? item.key, item.name ?? item.value ?? item.label ?? item];
		}) : value.filter(Array.isArray).map((entry) => [entry[0], entry[1]]) : Object.entries(value)).map(([key, entry]) => `put(${javaLiteral(key, keyType, code)}, ${javaLiteral(entry, valueType, code)});`).join(" ")} }}`;
	}
	const classInfo = javaClassForType(code, type);
	if (classInfo) {
		if (classInfo.name === "NestedInteger") {
			if (Array.isArray(value)) return `new ${classInfo.path}(false, 0, java.util.Arrays.asList(${value.map((entry) => javaLiteral(entry, classInfo.name, code)).join(", ")}))`;
			return `new ${classInfo.path}(true, ${Number(value) || 0}, new java.util.ArrayList<>())`;
		}
		const constructors = javaConstructors(code, type);
		const record = value != null && typeof value === "object" && !Array.isArray(value) ? value : null;
		const candidates = constructors.map((params) => ({
			params,
			score: params.reduce((score, param) => score + (record && Object.keys(record).some((key) => key.toLowerCase() === param.name.toLowerCase()) ? 2 : 0), 0)
		})).sort((a, b) => b.score - a.score || a.params.length - b.params.length);
		let selected = candidates[0]?.params ?? [];
		if (Array.isArray(value)) {
			const singleComposite = candidates.find((candidate) => candidate.params.length === 1 && /\[\]|(?:List|Collection)</.test(candidate.params[0]?.type ?? ""));
			if (singleComposite) selected = singleComposite.params;
			else selected = candidates.filter((candidate) => candidate.params.length <= value.length).sort((a, b) => b.params.length - a.params.length)[0]?.params ?? selected;
		}
		const constructorArgs = selected.map((param, index) => {
			return javaLiteral((record ? Object.entries(record).find(([key]) => key.toLowerCase() === param.name.toLowerCase())?.[1] : void 0) ?? (Array.isArray(value) && selected.length === 1 ? value : Array.isArray(value) ? value[index] : void 0), param.type, code);
		});
		return `new ${classInfo.path}(${constructorArgs.join(", ")})`;
	}
	if (typeof value === "string") return JSON.stringify(value);
	if (typeof value === "number" || typeof value === "boolean") return String(value);
	return "null";
}
/**
* Java source for the harness printer, shared by both program shapes so the two
* copies cannot drift. Strings and chars go through a real JSON escaper: emitting
* `"` + value + `"` produced invalid JSON for any result containing a quote,
* backslash, newline, tab, or control character, and the judge then failed correct
* solutions. Maps print as JSON objects instead of Java's `{a=1}` toString form.
*/
var JAVA_FORMAT_HELPERS = [
	"static String __runnerEscape(String text) {",
	"    StringBuilder out = new StringBuilder(\"\\\"\");",
	"    for (int index = 0; index < text.length(); index++) {",
	"      char item = text.charAt(index);",
	"      if (item == '\"' || item == '\\\\') out.append('\\\\').append(item);",
	"      else if (item == '\\n') out.append(\"\\\\n\");",
	"      else if (item == '\\r') out.append(\"\\\\r\");",
	"      else if (item == '\\t') out.append(\"\\\\t\");",
	"      else if (item == '\\b') out.append(\"\\\\b\");",
	"      else if (item == '\\f') out.append(\"\\\\f\");",
	"      else if (item < 0x20) out.append(\"\\\\\").append(String.format(\"u%04x\", (int) item));",
	"      else out.append(item);",
	"    }",
	"    return out.append('\"').toString();",
	"  }",
	"  static final String[] __runnerNodeAttrs = {\"val\", \"label\", \"next\", \"prev\", \"left\", \"right\", \"parent\", \"child\", \"children\", \"random\", \"neighbors\"};",
	"  static final String[] __runnerNodeKeys = {\"Val\", \"Label\", \"Next\", \"Prev\", \"Left\", \"Right\", \"Parent\", \"Child\", \"Children\", \"Random\", \"Neighbors\"};",
	"  static java.lang.reflect.Field __runnerNodeField(Object value, String name, String key) {",
	"    for (Class<?> type = value.getClass(); type != null && type != Object.class; type = type.getSuperclass()) {",
	"      for (String candidate : new String[]{name, key}) {",
	"        try { java.lang.reflect.Field field = type.getDeclaredField(candidate); field.setAccessible(true); return field; } catch (ReflectiveOperationException ignored) {}",
	"      }",
	"    }",
	"    return null;",
	"  }",
	"  static boolean __runnerIsNode(Object value) {",
	"    if (value == null || !value.getClass().getSimpleName().endsWith(\"Node\")) return false;",
	"    return __runnerNodeField(value, \"val\", \"Val\") != null || __runnerNodeField(value, \"label\", \"Label\") != null;",
	"  }",
	"  static java.util.List<java.lang.reflect.Field> __runnerPojoFields(Object value) {",
	"    java.util.ArrayList<java.lang.reflect.Field> fields = new java.util.ArrayList<java.lang.reflect.Field>();",
	"    Package owner = value.getClass().getPackage(); String packageName = owner == null ? \"\" : owner.getName();",
	"    if (packageName.startsWith(\"java.\")) return fields;",
	"    for (Class<?> type = value.getClass(); type != null && type != Object.class; type = type.getSuperclass()) {",
	"      for (java.lang.reflect.Field field : type.getDeclaredFields()) {",
	"        if (java.lang.reflect.Modifier.isStatic(field.getModifiers()) || field.isSynthetic()) continue;",
	"        field.setAccessible(true); fields.add(field);",
	"      }",
	"    }",
	"    return fields;",
	"  }",
	"  static String __runnerPojoKey(String name) {",
	"    if (\"id\".equals(name)) return \"ID\";",
	"    return name.isEmpty() ? name : Character.toUpperCase(name.charAt(0)) + name.substring(1);",
	"  }",
	"  static String __runnerFormat(Object value) {",
	"    try { return __runnerFormatPlain(value, new java.util.IdentityHashMap<Object, Boolean>()); }",
	"    catch (IllegalStateException cycle) { return __runnerFormatPlain(__runnerCyclicEncode(value), new java.util.IdentityHashMap<Object, Boolean>()); }",
	"  }",
	"  static void __runnerEnter(Object value, java.util.IdentityHashMap<Object, Boolean> path) {",
	"    if (path.put(value, Boolean.TRUE) != null) throw new IllegalStateException(\"cycle in result structure\");",
	"  }",
	"  static String __runnerFormatPlain(Object value, java.util.IdentityHashMap<Object, Boolean> path) {",
	"    if (value == null) return \"null\";",
	"    if (value instanceof String || value instanceof Character) return __runnerEscape(String.valueOf(value));",
	"    if (value instanceof java.nio.file.Path) return __runnerEscape(value.toString().replace(\"\\\\\", \"/\"));",
	"    if (value instanceof byte[]) return __runnerEscape(new String((byte[]) value, java.nio.charset.StandardCharsets.UTF_8));",
	"    if (value.getClass().isArray()) {",
	"      __runnerEnter(value, path);",
	"      try {",
	"        int length = java.lang.reflect.Array.getLength(value); StringBuilder out = new StringBuilder(\"[\");",
	"        for (int i = 0; i < length; i++) { if (i > 0) out.append(\",\"); out.append(__runnerFormatPlain(java.lang.reflect.Array.get(value, i), path)); }",
	"        return out.append(\"]\").toString();",
	"      } finally { path.remove(value); }",
	"    }",
	"    if (value instanceof java.util.Map<?, ?>) {",
	"      __runnerEnter(value, path);",
	"      try {",
	"        for (Object key : ((java.util.Map<?, ?>) value).keySet()) {",
	"          if (key != null && !(key instanceof String) && !(key instanceof Number) && !(key instanceof Boolean) && !(key instanceof Character) && !__runnerPojoFields(key).isEmpty()) return \"{}\";",
	"        }",
	"        StringBuilder out = new StringBuilder(\"{\"); boolean first = true;",
	"        for (java.util.Map.Entry<?, ?> entry : ((java.util.Map<?, ?>) value).entrySet()) { if (!first) out.append(\",\"); out.append(__runnerEscape(String.valueOf(entry.getKey()))).append(\":\").append(__runnerFormatPlain(entry.getValue(), path)); first = false; }",
	"        return out.append(\"}\").toString();",
	"      } finally { path.remove(value); }",
	"    }",
	"    if (value instanceof Iterable<?>) {",
	"      __runnerEnter(value, path);",
	"      try {",
	"        StringBuilder out = new StringBuilder(\"[\"); boolean first = true;",
	"        for (Object item : (Iterable<?>) value) { if (!first) out.append(\",\"); out.append(__runnerFormatPlain(item, path)); first = false; }",
	"        return out.append(\"]\").toString();",
	"      } finally { path.remove(value); }",
	"    }",
	"    if (__runnerIsNode(value)) {",
	"      __runnerEnter(value, path);",
	"      try {",
	"        StringBuilder out = new StringBuilder(\"{\"); boolean first = true;",
	"        for (int index = 0; index < __runnerNodeAttrs.length; index++) {",
	"          java.lang.reflect.Field field = __runnerNodeField(value, __runnerNodeAttrs[index], __runnerNodeKeys[index]); if (field == null) continue;",
	"          Object encoded; try { encoded = field.get(value); } catch (IllegalAccessException error) { encoded = null; }",
	"          if ((\"Children\".equals(__runnerNodeKeys[index]) || \"Neighbors\".equals(__runnerNodeKeys[index])) && encoded instanceof java.util.Collection<?> && ((java.util.Collection<?>) encoded).isEmpty()) encoded = null;",
	"          if (!first) out.append(\",\"); out.append(__runnerEscape(__runnerNodeKeys[index])).append(\":\");",
	"          out.append(__runnerFormatPlain(encoded, path)); first = false;",
	"        }",
	"        return out.append(\"}\").toString();",
	"      } finally { path.remove(value); }",
	"    }",
	"    java.util.List<java.lang.reflect.Field> pojoFields = __runnerPojoFields(value);",
	"    if (!pojoFields.isEmpty()) {",
	"      __runnerEnter(value, path);",
	"      try {",
	"        StringBuilder out = new StringBuilder(\"{\"); boolean first = true;",
	"        for (java.lang.reflect.Field field : pojoFields) {",
	"          if (!first) out.append(\",\"); out.append(__runnerEscape(__runnerPojoKey(field.getName()))).append(\":\");",
	"          try { out.append(__runnerFormatPlain(field.get(value), path)); } catch (IllegalAccessException error) { out.append(\"null\"); } first = false;",
	"        }",
	"        return out.append(\"}\").toString();",
	"      } finally { path.remove(value); }",
	"    }",
	"    return String.valueOf(value);",
	"  }",
	"  static Object __runnerCyclicEncode(Object value) {",
	"    java.util.ArrayList<Object> nodes = new java.util.ArrayList<Object>();",
	"    Object encoded = __runnerCyclicWalk(value, new java.util.IdentityHashMap<Object, Integer>(), nodes);",
	"    if (nodes.isEmpty()) return encoded;",
	"    java.util.LinkedHashMap<String, Object> out = new java.util.LinkedHashMap<String, Object>(); out.put(\"__cyclic\", nodes); out.put(\"value\", encoded); return out;",
	"  }",
	"  static Object __runnerCyclicWalk(Object value, java.util.IdentityHashMap<Object, Integer> ids, java.util.ArrayList<Object> nodes) {",
	"    if (value == null || value instanceof String || value instanceof Character || value instanceof Number || value instanceof Boolean) return value;",
	"    if (value instanceof byte[]) return new String((byte[]) value, java.nio.charset.StandardCharsets.UTF_8);",
	"    if (__runnerIsNode(value)) {",
	"      Integer prior = ids.get(value); if (prior != null) return prior;",
	"      int id = nodes.size(); ids.put(value, id); nodes.add(null); java.util.LinkedHashMap<String, Object> record = new java.util.LinkedHashMap<String, Object>();",
	"      for (int index = 0; index < __runnerNodeAttrs.length; index++) {",
	"        java.lang.reflect.Field field = __runnerNodeField(value, __runnerNodeAttrs[index], __runnerNodeKeys[index]); if (field == null) continue;",
	"        Object encoded = null; try { encoded = __runnerCyclicWalk(field.get(value), ids, nodes); } catch (IllegalAccessException ignored) {}",
	"        if ((\"Children\".equals(__runnerNodeKeys[index]) || \"Neighbors\".equals(__runnerNodeKeys[index])) && encoded instanceof java.util.List<?> && ((java.util.List<?>) encoded).isEmpty()) encoded = null;",
	"        record.put(__runnerNodeKeys[index], encoded);",
	"      }",
	"      nodes.set(id, record); return id;",
	"    }",
	"    if (value.getClass().isArray()) {",
	"      int length = java.lang.reflect.Array.getLength(value); java.util.ArrayList<Object> out = new java.util.ArrayList<Object>(length);",
	"      for (int index = 0; index < length; index++) out.add(__runnerCyclicWalk(java.lang.reflect.Array.get(value, index), ids, nodes)); return out;",
	"    }",
	"    if (value instanceof Iterable<?>) {",
	"      java.util.ArrayList<Object> out = new java.util.ArrayList<Object>(); for (Object item : (Iterable<?>) value) out.add(__runnerCyclicWalk(item, ids, nodes)); return out;",
	"    }",
	"    if (value instanceof java.util.Map<?, ?>) {",
	"      java.util.LinkedHashMap<String, Object> out = new java.util.LinkedHashMap<String, Object>();",
	"      for (java.util.Map.Entry<?, ?> entry : ((java.util.Map<?, ?>) value).entrySet()) out.put(String.valueOf(entry.getKey()), __runnerCyclicWalk(entry.getValue(), ids, nodes)); return out;",
	"    }",
	"    return value;",
	"  }"
];
function javaCommonTypes(code) {
	const types = [];
	if (/\bListNode\b/.test(code) && !/class\s+ListNode\b/.test(code)) types.push("class ListNode { int val; ListNode next; ListNode() {} ListNode(int val) { this.val = val; } }");
	if (/\bTreeNode\b/.test(code) && !/class\s+TreeNode\b/.test(code)) types.push("class TreeNode { int val; TreeNode left; TreeNode right; TreeNode(int val) { this.val = val; } }");
	return types.join("\n");
}
/** Keep imports legal while satisfying Java runners that execute the first declared class. */
function javaExecutableSource(body, harness) {
	const importPattern = /^[ \t]*import[ \t]+(?:static[ \t]+)?[^;\n]+;[ \t]*(?:\/\/[^\n]*)?$/gm;
	const imports = [...body.matchAll(importPattern)].map((match) => match[0].trim());
	const declarations = body.replace(importPattern, "").trim();
	return `${[
		imports.join("\n"),
		harness,
		declarations,
		javaCommonTypes(declarations)
	].filter(Boolean).join("\n\n")}\n`;
}
/** Emit list/tree/nary/robot helpers referenced by rendered Java expressions. */
function javaStructureHelpers(body, expressions, options = {}) {
	const helpers = [];
	if (expressions.some((arg) => arg.startsWith("new __RunnerRobot("))) {
		const robotType = javaClassForType(body, "Robot")?.path ?? `${options.outerOwner ?? "Solution"}.Robot`;
		helpers.push(`static class __RunnerRobot implements ${robotType} {`, "    int[][] room; int row, col, direction;", "    __RunnerRobot(int[][] room, int row, int col) { this.room = room; this.row = row; this.col = col; }", "    public boolean move() { int[][] dirs = {{-1,0},{0,1},{1,0},{0,-1}}; int nr = row + dirs[direction][0], nc = col + dirs[direction][1]; if (nr < 0 || nr >= room.length || nc < 0 || nc >= room[nr].length || room[nr][nc] == 0) return false; row = nr; col = nc; return true; }", "    public void turnLeft() { direction = (direction + 3) % 4; }", "    public void turnRight() { direction = (direction + 1) % 4; }", "    public void clean() { room[row][col] = 2; }", "  }");
	}
	[...new Set(expressions.flatMap((arg) => [...arg.matchAll(/__runnerList([A-Za-z0-9_$]+)\(/g), ...arg.matchAll(/__runnerBuildChain([A-Za-z0-9_$]+)\(/g)].map((match) => match[1] ?? "ListNode")))].forEach((type) => {
		const qualified = javaClassForType(body, type)?.path ?? type;
		const classBody = javaClassBody(body, type);
		const withPrev = /\b\w+\s+prev\b/.test(classBody);
		const withRandom = /\b\w+\s+random\b/.test(classBody);
		const initRoot = javaNodeInitialize(body, type, "node", "values[i]");
		const suffix = javaHelperSuffix(type);
		helpers.push(`static ${qualified} __runnerList${suffix}(int[] values) { return __runnerList${suffix}(values, null, -1); }`, ...withRandom ? [`static ${qualified} __runnerList${suffix}(int[] values, Integer[] random) { return __runnerList${suffix}(values, random, -1); }`] : [`static ${qualified} __runnerList${suffix}(int[] values, int loopAt) { return __runnerList${suffix}(values, null, loopAt); }`], `static ${qualified} __runnerList${suffix}(int[] values, Integer[] random, int loopAt) {`, "    if (values.length == 0) return null;", `    ${qualified}[] nodes = new ${qualified}[values.length];`, `    for (int i = 0; i < values.length; i++) { int value = values[i]; ${qualified} node; ${initRoot.join(" ")} nodes[i] = node; if (i > 0) { nodes[i - 1].next = node;${withPrev ? " node.prev = nodes[i - 1];" : ""} } }`, ...withRandom ? ["    if (random != null) for (int i = 0; i < random.length && i < nodes.length; i++) if (random[i] != null && random[i] >= 0 && random[i] < nodes.length) nodes[i].random = nodes[random[i]];"] : [], ...options.circularList ? ["    if (loopAt < 0) nodes[nodes.length - 1].next = nodes[0];"] : [], "    if (loopAt >= 0 && loopAt < nodes.length) nodes[nodes.length - 1].next = nodes[loopAt];", "    return nodes[0];", "  }", `static ${qualified} __runnerBuildChain${suffix}(int[] values, ${qualified} tail) {`, `    ${qualified} head = tail;`, `    for (int i = values.length - 1; i >= 0; i--) { int value = values[i]; ${qualified} node; ${initRoot.join(" ")} node.next = head;${withPrev ? " if (head != null) head.prev = node;" : ""} head = node; }`, "    return head;", "  }");
	});
	[...new Set(expressions.flatMap((arg) => [...arg.matchAll(/__runnerBuildGraph([A-Za-z0-9_$]+)\(/g)].map((match) => match[1] ?? "GraphNode")))].forEach((type) => {
		const qualified = javaClassForType(body, type)?.path ?? type;
		const classBody = javaClassBody(body, type);
		const initNode = javaNodeInitialize(body, type, "node", "i");
		const needsLabelAssign = !javaConstructors(body, type).some((params) => params.length > 0) && /\blabel\b/.test(classBody);
		helpers.push(`static ${qualified} __runnerBuildGraph${javaHelperSuffix(type)}(int[][] adj) {`, "    if (adj.length == 0) return null;", `    ${qualified}[] nodes = new ${qualified}[adj.length];`, `    for (int i = 0; i < adj.length; i++) { ${qualified} node; ${initNode.join(" ")}${needsLabelAssign ? " node.label = i;" : ""} nodes[i] = node; if (nodes[i].neighbors == null) nodes[i].neighbors = new java.util.ArrayList<>(); }`, "    for (int i = 0; i < adj.length; i++) for (int neighbor : adj[i]) if (neighbor >= 0 && neighbor < nodes.length) nodes[i].neighbors.add(nodes[neighbor]);", "    return nodes[0];", "  }");
	});
	[...new Set(expressions.flatMap((arg) => [...arg.matchAll(/__runnerTree([A-Za-z0-9_$]+)\(/g)].map((match) => match[1] ?? "TreeNode")))].forEach((type) => {
		const qualified = javaClassForType(body, type)?.path ?? type;
		const withParent = /\b(?:TreeNode|Node)\s+parent\b/.test(javaClassBody(body, type));
		const initRoot = javaNodeInitialize(body, type, "root", "values[0]");
		const initChild = javaNodeInitialize(body, type, "child", "values[i]");
		helpers.push(`static ${qualified} __runnerTree${javaHelperSuffix(type)}(Integer[] values) {`, "    if (values.length == 0 || values[0] == null) return null;", `    ${qualified} root; ${initRoot.join(" ")} java.util.ArrayDeque<${qualified}> queue = new java.util.ArrayDeque<>(); queue.add(root);`, `    for (int i = 1; i < values.length && !queue.isEmpty();) { ${qualified} node = queue.remove();`, `      if (i < values.length && values[i] != null) { ${qualified} child; ${initChild.join(" ")} node.left = child;${withParent ? " child.parent = node;" : ""} queue.add(child); } i++;`, `      if (i < values.length && values[i] != null) { ${qualified} child; ${initChild.join(" ")} node.right = child;${withParent ? " child.parent = node;" : ""} queue.add(child); } i++;`, "    } return root;", "  }");
	});
	if (expressions.some((arg) => arg.includes("__runnerNaryNaryNode(") || arg.includes("__runnerNaryValuesNaryNode(") || arg.includes("__runnerFindNaryNaryNode("))) {
		const qualified = javaClassForType(body, "NaryNode")?.path ?? `${options.outerOwner ?? "Solution"}.NaryNode`;
		const naryCtors = javaConstructors(body, "NaryNode");
		const twoArg = naryCtors.some((params) => params.length >= 2);
		const oneArg = naryCtors.some((params) => params.length === 1);
		const field = javaNodeValueField(body, "NaryNode") ?? "val";
		const createNode = twoArg ? `new ${qualified}(labels[i], new java.util.ArrayList<>())` : oneArg ? `new ${qualified}(labels[i])` : `new ${qualified}()`;
		const createFromValue = twoArg ? `new ${qualified}(values[i], new java.util.ArrayList<>())` : oneArg ? `new ${qualified}(values[i])` : `new ${qualified}()`;
		helpers.push(`static ${qualified} __runnerNaryNaryNode(int[] labels, int[][] children) {`, `    if (labels.length == 0) return null; ${qualified}[] nodes = new ${qualified}[labels.length];`, `    for (int i = 0; i < labels.length; i++) { nodes[i] = ${createNode};${!twoArg && !oneArg ? ` nodes[i].${field} = labels[i];` : ""} if (nodes[i].children == null) nodes[i].children = new java.util.ArrayList<>(); }`, "    for (int i = 0; i < children.length && i < nodes.length; i++) for (int child : children[i]) if (child >= 0 && child < nodes.length) nodes[i].children.add(nodes[child]);", "    return nodes[0];", "  }", `static ${qualified} __runnerNaryValuesNaryNode(Integer[] values) {`, "    if (values.length == 0 || values[0] == null) return null;", `    ${qualified}[] nodes = new ${qualified}[values.length];`, `    for (int i = 0; i < values.length; i++) if (values[i] != null) { nodes[i] = ${createFromValue};${!twoArg && !oneArg ? ` nodes[i].${field} = values[i];` : ""} if (nodes[i].children == null) nodes[i].children = new java.util.ArrayList<>(); }`, `    for (int i = 0; i < values.length; i++) { if (nodes[i] == null) continue; int left = 2 * i + 1, right = 2 * i + 2; if (left < values.length && nodes[left] != null) nodes[i].children.add(nodes[left]); if (right < values.length && nodes[right] != null) nodes[i].children.add(nodes[right]); }`, "    return nodes[0];", "  }", `static ${qualified} __runnerFindNaryNaryNode(${qualified} root, long target) {`, `    if (root == null) return null; java.util.ArrayDeque<${qualified}> queue = new java.util.ArrayDeque<>(); queue.add(root);`, `    while (!queue.isEmpty()) { ${qualified} node = queue.remove(); if ((long) node.${field} == target) return node; if (node.children != null) for (${qualified} child : node.children) if (child != null) queue.add(child); }`, "    return null;", "  }");
	}
	[...new Set(expressions.flatMap((arg) => [...arg.matchAll(/__runnerFindTree([A-Za-z0-9_$]+)\(/g)].map((match) => match[1] ?? "TreeNode")))].forEach((type) => {
		const qualified = javaClassForType(body, type)?.path ?? type;
		const field = javaNodeValueField(body, type) ?? "val";
		helpers.push(`static ${qualified} __runnerFindTree${javaHelperSuffix(type)}(${qualified} root, long target) {`, `    java.util.ArrayList<${qualified}> pool = new java.util.ArrayList<>();`, `    java.util.ArrayDeque<${qualified}> queue = new java.util.ArrayDeque<>();`, "    if (root != null) queue.add(root);", `    while (!queue.isEmpty()) { ${qualified} node = queue.remove(); pool.add(node); if (node.left != null) queue.add(node.left); if (node.right != null) queue.add(node.right); }`, `    for (${qualified} node : pool) if ((long) node.${field} == target) return node;`, "    if (target >= 0 && target < pool.size()) return pool.get((int) target);", "    return pool.isEmpty() ? null : pool.get(0);", "  }");
	});
	[...new Set(expressions.flatMap((arg) => [...arg.matchAll(/__runnerBuildTreeNodes([A-Za-z0-9_$]+)\(/g)].map((match) => match[1] ?? "TreeNode")))].forEach((type) => {
		const qualified = javaClassForType(body, type)?.path ?? type;
		const initNode = javaNodeInitialize(body, type, "node", "values[i]");
		const withParent = /\b(?:TreeNode|Node)\s+parent\b/.test(javaClassBody(body, type));
		helpers.push(`static ${qualified}[] __runnerBuildTreeNodes${javaHelperSuffix(type)}(Integer[] values) {`, `    ${qualified}[] nodes = new ${qualified}[values.length];`, `    for (int i = 0; i < values.length; i++) { if (values[i] == null) continue; ${qualified} node; ${initNode.join(" ")} nodes[i] = node; }`, `    for (int i = 0, child = 1; i < child && child < values.length; i++) { if (nodes[i] == null) continue; int left = child++, right = child++; if (left < values.length && nodes[left] != null) { nodes[i].left = nodes[left];${withParent ? " nodes[left].parent = nodes[i];" : ""} } if (right < values.length && nodes[right] != null) { nodes[i].right = nodes[right];${withParent ? " nodes[right].parent = nodes[i];" : ""} } }`, "    return nodes;", "  }");
	});
	return helpers;
}
function buildJavaOperationsProgram(body, input, candidates, outerOwner, slug) {
	const record = goInputRecord(input);
	const operations = synthesizedOps(slug, record) ?? (Array.isArray(record.ops) ? record.ops : Array.isArray(record.operations) ? record.operations : null);
	if (!operations?.length) return null;
	const aliases = {
		add: ["addContact"],
		m: ["union", "merge"],
		q: [
			"sizeOf",
			"size",
			"find"
		],
		startswith: ["startsWith"]
	};
	const operationName = (operation) => {
		if (Array.isArray(operation)) return String(operation[0] ?? "");
		if (operation != null && typeof operation === "object") {
			const item = operation;
			return String(item.kind ?? item.op ?? item.name ?? item.method ?? "");
		}
		return String(operation ?? "");
	};
	const resolveMethod = (methods, wanted) => {
		if (!wanted) return void 0;
		const exact = methods.find((method) => normalizedOperationName(method.name) === wanted);
		if (exact) return exact;
		const alias = methods.find((method) => aliases[wanted]?.some((candidate) => normalizedOperationName(candidate) === normalizedOperationName(method.name)));
		if (alias) return alias;
		const prefixed = methods.filter((method) => !/^(?:sift|helper)/i.test(method.name) && normalizedOperationName(method.name).startsWith(wanted));
		return prefixed.length === 1 ? prefixed[0] : void 0;
	};
	const groups = /* @__PURE__ */ new Map();
	candidates.forEach((candidate) => {
		if (candidate.visibility === "private") return;
		groups.set(candidate.owner, [...groups.get(candidate.owner) ?? [], candidate]);
	});
	const selected = [...groups.entries()].map(([owner, methods]) => ({
		owner,
		methods,
		score: operations.filter((operation) => resolveMethod(methods, normalizedOperationName(operationName(operation))) !== void 0).length
	})).sort((a, b) => b.score - a.score || Number(a.owner === outerOwner && outerOwner === "Solution") - Number(b.owner === outerOwner && outerOwner === "Solution"))[0];
	if (!selected || selected.score === 0) return null;
	const constructor = javaConstructors(body, selected.owner).sort((a, b) => b.length - a.length)[0] ?? [];
	const constructorValues = inputArgs(input, constructor.map((param) => param.name));
	const constructorArgs = constructor.map((param, index) => javaLiteral(constructorValues[index], param.type, body));
	const lines = [`    ${selected.owner} __runnerTarget = new ${selected.owner}(${constructorArgs.join(", ")});`, "    java.util.List<Object> __runnerOutputs = new java.util.ArrayList<>();"];
	const callArgs = [];
	operations.forEach((operation) => {
		const wanted = normalizedOperationName(operationName(operation));
		const method = resolveMethod(selected.methods, wanted);
		if (!method) return;
		const values = Array.isArray(operation) ? operation.slice(1) : operation != null && typeof operation === "object" ? inputArgs(operation, method.params) : [];
		const args = method.paramTypes.map((type, index) => javaLiteral(values[index], type, body));
		callArgs.push(...args);
		const call = `__runnerTarget.${method.name}(${args.join(", ")})`;
		lines.push(method.returnType === "void" ? `    ${call};` : `    __runnerOutputs.add(${call});`);
	});
	lines.push("    System.out.println(__runnerFormat(__runnerOutputs));");
	const mainBody = lines.join("\n");
	if (/\bclass\s+Main\b/.test(body)) return {
		ok: false,
		error: "Java operations harness needs a free Main class name; rename class Main first."
	};
	const harness = [
		"public class Main {",
		`  ${[...JAVA_FORMAT_HELPERS, ...javaStructureHelpers(body, [...constructorArgs, ...callArgs], { outerOwner })].join("\n  ")}`,
		"  public static void main(String[] args) {",
		mainBody,
		"  }",
		"}"
	].join("\n");
	return {
		ok: true,
		program: {
			source: javaExecutableSource(body, harness),
			harness,
			stdin: "",
			entrypoint: `${selected.owner} operations`
		}
	};
}
function javaFileShape(record) {
	const single = typeof record.text === "string" ? record.text : typeof record.content === "string" ? record.content : null;
	if (single !== null) return {
		kind: "single",
		rootArg: "\"__runner_input.txt\"",
		setup: [`java.nio.file.Files.writeString(java.nio.file.Paths.get("__runner_input.txt"), ${JSON.stringify(single)});`]
	};
	if (Array.isArray(record.entries) && record.entries.length > 0) {
		const setup = [];
		for (const entry of record.entries) {
			if (entry == null || typeof entry !== "object") return null;
			const item = entry;
			const path = String(item.path ?? "");
			if (!path || path.startsWith("/") || path.includes("..")) return null;
			if (item.isDir) setup.push(`java.nio.file.Files.createDirectories(java.nio.file.Paths.get(${JSON.stringify(path)}));`);
			else {
				const parent = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
				if (parent) setup.push(`java.nio.file.Files.createDirectories(java.nio.file.Paths.get(${JSON.stringify(parent)}));`);
				setup.push(`java.nio.file.Files.write(java.nio.file.Paths.get(${JSON.stringify(path)}), new byte[0]);`);
				const size = Number(item.size) || 0;
				if (size > 0) setup.push(`try (java.io.RandomAccessFile __runnerFile = new java.io.RandomAccessFile(${JSON.stringify(path)}, "rw")) { __runnerFile.setLength(${size}); }`);
			}
		}
		const first = record.entries[0];
		const root = String(first.path ?? "").split("/")[0] ?? "";
		if (!root) return null;
		return {
			kind: "entries",
			rootArg: JSON.stringify(root),
			setup
		};
	}
	const tree = record.root;
	if (tree != null && typeof tree === "object" && !Array.isArray(tree)) {
		const node = tree;
		if (typeof node.name === "string" && Array.isArray(node.children)) {
			const setup = [];
			const emit = (item, base) => {
				const name = String(item.name ?? "");
				if (!name || name.includes("/") || name.includes("..")) return false;
				const path = base ? `${base}/${name}` : name;
				setup.push(`java.nio.file.Files.createDirectories(java.nio.file.Paths.get(${JSON.stringify(path)}));`);
				for (const file of Array.isArray(item.files) ? item.files : []) {
					const fileName = String(file);
					if (!fileName || fileName.includes("/")) return false;
					setup.push(`java.nio.file.Files.writeString(java.nio.file.Paths.get(${JSON.stringify(`${path}/${fileName}`)}), "x");`);
				}
				for (const child of Array.isArray(item.children) ? item.children : []) {
					if (child == null || typeof child !== "object") return false;
					if (!emit(child, path)) return false;
				}
				return true;
			};
			if (!emit(node, "")) return null;
			return {
				kind: "tree",
				rootArg: JSON.stringify(String(node.name)),
				setup
			};
		}
	}
	return null;
}
function javaPathExpression(rootArg, paramType) {
	const type = paramType.trim();
	if (type === "String" || type === "java.lang.String") return rootArg;
	return `java.nio.file.Paths.get(${rootArg})`;
}
function buildJavaPairProgram(body, record) {
	if (!Array.isArray(record.nums1) || !Array.isArray(record.nums2)) return null;
	const method = javaCallables(body).find((candidate) => candidate.params.length === 1 && candidate.returnType !== "void" && candidate.visibility !== "private" && (candidate.paramTypes[0]?.replace(/.*\./, "") ?? "") === candidate.owner.replace(/.*\./, ""));
	if (!method) return null;
	const constructors = javaConstructors(body, method.owner);
	const constructor = constructors.find((params) => params.length === 1) ?? constructors[0];
	if (!constructor?.length) return null;
	const first = javaLiteral(record.nums1, constructor[0].type, body);
	const second = javaLiteral(record.nums2, constructor[0].type, body);
	const harness = [
		"public class Main {",
		`  ${[...JAVA_FORMAT_HELPERS, ...javaStructureHelpers(body, [first, second], { outerOwner: method.owner })].join("\n  ")}`,
		"  public static void main(String[] args) {",
		`    ${method.owner} __runnerFirst = new ${method.owner}(${first});`,
		`    ${method.owner} __runnerSecond = new ${method.owner}(${second});`,
		`    System.out.println(__runnerFormat(__runnerFirst.${method.name}(__runnerSecond)));`,
		"  }",
		"}"
	].join("\n");
	return {
		ok: true,
		program: {
			source: javaExecutableSource(body, harness),
			harness,
			stdin: "",
			entrypoint: `${method.owner}.${method.name}`
		}
	};
}
function buildJavaFileProgram(body, record, candidates, slug) {
	if (!/\b(?:Files|Paths|Path|FileReader|FileInputStream|RandomAccessFile)\b/.test(body)) return null;
	const shape = javaFileShape(record);
	if (!shape) return null;
	if (/\bclass\s+Main\b/.test(body)) return {
		ok: false,
		error: "Java file harness needs a free Main class name; rename class Main first."
	};
	const iteratorOwner = candidates.find((method) => normalizedOperationName(method.name) === "hasnext" && candidates.some((other) => other.owner === method.owner && normalizedOperationName(other.name) === "next"))?.owner;
	const iteratorConstructor = iteratorOwner ? javaConstructors(body, iteratorOwner).sort((a, b) => b.length - a.length)[0] : void 0;
	const lines = [...shape.setup.map((line) => `    ${line}`)];
	let entrypoint = "file sample";
	if (shape.kind === "single" && iteratorOwner && iteratorConstructor) {
		const hasNext = candidates.find((method) => method.owner === iteratorOwner && normalizedOperationName(method.name) === "hasnext");
		const next = candidates.find((method) => method.owner === iteratorOwner && normalizedOperationName(method.name) === "next");
		const ctorType = iteratorConstructor[0]?.type ?? "Path";
		lines.push(`    ${iteratorOwner} __runnerIt = new ${iteratorOwner}(${javaPathExpression(shape.rootArg, ctorType)});`, "    java.util.List<Object> __runnerOuts = new java.util.ArrayList<>();", `    while (__runnerIt.${hasNext.name}()) __runnerOuts.add(__runnerIt.${next.name}());`, "    System.out.println(__runnerFormat(__runnerOuts));");
		entrypoint = `${iteratorOwner} file iterator`;
	} else {
		const pathParam = (type) => /^(?:Path|java\.nio\.file\.Path|String|java\.lang\.String)$/.test(type.trim());
		const entry = [...candidates].filter((callable) => callable.params.length === 1 && pathParam(callable.paramTypes[0] ?? "") && callable.visibility !== "private" && callable.name !== "main").sort((a, b) => explicitSlugCallableScore(b.name, slug) - explicitSlugCallableScore(a.name, slug) || slugAffinity(b.name, slug) - slugAffinity(a.name, slug))[0] ?? null;
		if (!entry) return null;
		const arg = javaPathExpression(shape.rootArg, entry.paramTypes[0] ?? "Path");
		const call = entry.static ? `${entry.owner}.${entry.name}(${arg})` : `new ${entry.owner}().${entry.name}(${arg})`;
		if (entry.returnType === "void") {
			lines.push(`    ${call};`);
			if (shape.kind === "single") lines.push(`    System.out.println(__runnerFormat(java.nio.file.Files.readString(java.nio.file.Paths.get(${shape.rootArg}))));`);
			else lines.push("    System.out.println(__runnerFormat(__runnerListTree(java.nio.file.Paths.get(" + shape.rootArg + "))));");
		} else lines.push(`    System.out.println(__runnerFormat(${call}));`);
		entrypoint = entry.name;
	}
	const classHelpers = [...JAVA_FORMAT_HELPERS];
	if (shape.kind !== "single" && lines.some((line) => line.includes("__runnerListTree("))) classHelpers.push("static java.util.List<String> __runnerListTree(java.nio.file.Path root) throws java.io.IOException {", "    java.util.ArrayList<String> out = new java.util.ArrayList<>();", "    if (!java.nio.file.Files.isDirectory(root)) return out;", "    try (var walk = java.nio.file.Files.walk(root)) {", "      walk.sorted().forEach(path -> {", "        if (path.equals(root)) return;", "        String relative = root.relativize(path).toString().replace(\"\\\\\", \"/\");", "        String prefixed = root.getFileName() + \"/\" + relative;", "        out.add(java.nio.file.Files.isDirectory(path) ? prefixed + \"/\" : prefixed);", "      });", "    }", "    return out;", "  }");
	const harness = [
		"public class Main {",
		`  ${classHelpers.join("\n  ")}`,
		"  public static void main(String[] args) throws Exception {",
		lines.join("\n"),
		"  }",
		"}"
	].join("\n");
	return {
		ok: true,
		program: {
			source: javaExecutableSource(body, harness),
			harness,
			stdin: "",
			entrypoint
		}
	};
}
/**
* Reader/writer solver entry points (`solve...(Reader r, Writer w)` with
* array-form ops): feed the shared stdin-style payload and print the writer's
* contents as one JSON string, matching Go/Python byte for byte.
*/
function buildJavaIoSolverProgram(body, record, candidates) {
	if (!Array.isArray(record.ops)) return null;
	const solver = candidates.find((callable) => callable.params.length === 2 && /\bReader\b/.test(callable.paramTypes[0] ?? "") && /\bWriter\b/.test(callable.paramTypes[1] ?? ""));
	if (!solver) return null;
	const ownerCall = solver.static ? `${solver.owner}.${solver.name}` : `new ${solver.owner}().${solver.name}`;
	const harness = [
		"public class Main {",
		`  ${JAVA_FORMAT_HELPERS.join("\n  ")}`,
		"  public static void main(String[] args) throws Exception {",
		`    java.io.StringReader __runnerIn = new java.io.StringReader(${JSON.stringify(ioSolverPayload(record))});`,
		"    java.io.StringWriter __runnerOut = new java.io.StringWriter();",
		`    ${ownerCall}(__runnerIn, __runnerOut);`,
		"    System.out.println(__runnerFormat(__runnerOut.toString()));",
		"  }",
		"}"
	].join("\n");
	return {
		ok: true,
		program: {
			source: javaExecutableSource(body, harness),
			harness,
			stdin: "",
			entrypoint: solver.name
		}
	};
}
/**
* read4-style adapters (`new Reader(read4) → read(buf, n)`): materialize the
* sample's chunks as the underlying file and drive one read per requested length.
*/
function buildJavaRead4Program(body, record, slug) {
	if (!slug?.includes("read4")) return null;
	if (!Array.isArray(record.chunks) || !Array.isArray(record.reads)) return null;
	const classes = javaClasses(body);
	const readerOwner = classes.find((item) => item.name === "Reader")?.path ?? classes.find((item) => /Reader$/.test(item.name))?.path;
	if (!readerOwner) return null;
	const readMethod = javaCallables(body).find((candidate) => candidate.owner === readerOwner && normalizedOperationName(candidate.name) === "read" && candidate.params.length === 2);
	if (!readMethod) return null;
	const data = record.chunks.map(String).join("");
	const reads = record.reads.map(Number).filter(Number.isFinite);
	const harness = [
		"public class Main {",
		`  ${JAVA_FORMAT_HELPERS.join("\n  ")}`,
		"  public static void main(String[] args) {",
		`    final char[] __runnerData = ${JSON.stringify(data)}.toCharArray();`,
		"    final int[] __runnerPos = new int[]{0};",
		`    ${readerOwner}.Read4 __runnerRead4 = (char[] buffer) -> {`,
		"      int limit = Math.min(4, Math.min(buffer.length, __runnerData.length - __runnerPos[0]));",
		"      for (int i = 0; i < limit; i++) buffer[i] = __runnerData[__runnerPos[0] + i];",
		"      __runnerPos[0] += limit;",
		"      return limit;",
		"    };",
		`    ${readerOwner} __runnerReader = new ${readerOwner}(__runnerRead4);`,
		"    java.util.ArrayList<Object> __runnerOuts = new java.util.ArrayList<>();",
		`    for (int __runnerN : new int[]{${reads.join(", ")}}) {`,
		"      char[] __runnerBuf = new char[__runnerN];",
		`      int __runnerGot = __runnerReader.${readMethod.name}(__runnerBuf, __runnerN);`,
		"      __runnerOuts.add(java.util.Arrays.asList(__runnerGot, new String(__runnerBuf, 0, __runnerGot)));",
		"    }",
		"    System.out.println(__runnerFormat(__runnerOuts));",
		"  }",
		"}"
	].join("\n");
	return {
		ok: true,
		program: {
			source: javaExecutableSource(body, harness),
			harness,
			stdin: "",
			entrypoint: `${readerOwner}.${readMethod.name}`
		}
	};
}
function buildJavaProgram(code, input, slug) {
	const body = code.replace(/^\s*package\s+[\w.]+\s*;\s*/m, "").replace(/\bpublic\s+(?=(?:(?:final|abstract|static|sealed|non-sealed|strictfp)\s+)*(?:class|interface|enum|record)\b)/g, "").trim();
	const candidates = javaCallables(body);
	const outerOwner = javaClasses(body).find((item) => item.path === "Solution")?.path ?? javaClasses(body)[0]?.path ?? "Solution";
	const hasMainClass = javaClasses(body).some((item) => item.path === "Main");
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
	const declaredMain = candidates.find((callable) => callable.owner === "Main" && callable.name === "main" && callable.static && callable.returnType === "void");
	if (hasMainClass && declaredMain) return {
		ok: true,
		program: {
			source: `${[javaMainFirstSource(body), javaCommonTypes(body)].filter(Boolean).join("\n\n")}\n`,
			harness: "Your class Main is the entrypoint, so no hidden harness was added.",
			stdin: JSON.stringify(input),
			entrypoint: "main"
		}
	};
	if (hasMainClass) return {
		ok: false,
		error: "This Java solution already defines class Main; add a main method or rename it."
	};
	const existingMain = candidates.find((callable) => callable.owner === outerOwner && callable.name === "main" && callable.static && callable.returnType === "void");
	const skipNiladicEvaluate = (candidate) => {
		if (!/^evaluate$/i.test(candidate.name) || candidate.params.length !== 0) return false;
		return candidates.some((other) => other !== candidate && other.visibility !== "private" && other.name !== "main" && other.returnType.replace(/.*\./, "").replace(/<.*>/, "").trim() === candidate.owner.replace(/.*\./, ""));
	};
	const callable = existingMain ? null : [...candidates].filter((candidate) => candidate.owner === outerOwner && candidate.name !== "main" && candidate.visibility !== "private" && !skipNiladicEvaluate(candidate)).sort((a, b) => callableScore(b, input) - callableScore(a, input) || explicitSlugCallableScore(b.name, slug) - explicitSlugCallableScore(a.name, slug) || slugAffinity(b.name, slug) - slugAffinity(a.name, slug))[0] ?? [...candidates].filter((candidate) => candidate.name !== "main" && candidate.visibility !== "private" && !skipNiladicEvaluate(candidate)).sort((a, b) => callableScore(b, input) - callableScore(a, input) || explicitSlugCallableScore(b.name, slug) - explicitSlugCallableScore(a.name, slug) || slugAffinity(b.name, slug) - slugAffinity(a.name, slug))[0] ?? null;
	if (!existingMain && !callable) return {
		ok: false,
		error: "No runnable Java method was found."
	};
	const activeCallable = callable ?? existingMain;
	if (!existingMain) {
		const missingArgs = missingHarnessArgsError(activeCallable.params, input);
		if (missingArgs) return {
			ok: false,
			error: missingArgs
		};
	}
	const record = goInputRecord(input);
	const deleteNodeByIndex = !existingMain && (slug === "prep-linked-lists-delete-node" || slug === "delete-node") && activeCallable.returnType === "void" && activeCallable.params.length === 1 && Array.isArray(record.list);
	const sharedTreeType = (existingMain ? [] : activeCallable.params.flatMap((param, index) => {
		const name = param.toLowerCase();
		const type = (activeCallable.paramTypes[index] ?? "").replace(/.*\./, "");
		if (!/^(?:p|q|a|b|first|second)$/.test(name) || !/^(?:TreeNode|Node)$/.test(type) || !Array.isArray(record.tree)) return [];
		return [{
			name,
			type,
			index
		}];
	}))[0]?.type;
	const treeSelectorByIndex = slug === "prep-trees-lowest-common-ancestor-of-a-binary-tree" || slug === "lowest-common-ancestor-of-a-binary-tree";
	const sharedTreeExpr = sharedTreeType && Array.isArray(record.tree) && !treeSelectorByIndex ? `__runnerTree${javaHelperSuffix(sharedTreeType)}(${javaLiteral(record.tree, "Integer[]", body)})` : null;
	const treeLiteral = Array.isArray(record.tree) && sharedTreeType ? javaLiteral(record.tree, "Integer[]", body) : null;
	const paramBaseTypes = existingMain ? [] : activeCallable.paramTypes.map((type) => type.replace(/.*\./, "").replace(/\[\]$/, "").trim());
	const linkedType = paramBaseTypes.find((type) => {
		if (!type) return false;
		const classBody = javaClassBody(body, type);
		return type === "ListNode" || type === "RandomNode" || type === "DLLNode" || /\b\w+\s+next\b/.test(classBody) && !/\b(?:left|right)\b/.test(classBody);
	});
	const graphType = paramBaseTypes.find((type) => /\bneighbors\b/i.test(javaClassBody(body, type)));
	const naryType = paramBaseTypes.includes("NaryNode") ? "NaryNode" : void 0;
	const sharedSuffix = !!linkedType && Array.isArray(record.prefixA) && Array.isArray(record.prefixB) && Array.isArray(record.shared);
	const linkedValues = Array.isArray(record.nodes) ? null : record.vals ?? record.values ?? record.list;
	const loopAt = Number.isInteger(record.loopAt) && Array.isArray(linkedValues) && record.loopAt >= 0 && record.loopAt < linkedValues.length ? record.loopAt : -1;
	const listNeedsSetup = !!linkedType && !sharedSuffix && (Array.isArray(record.nodes) || Array.isArray(record.random) || loopAt >= 0);
	const naryFromNodes = Array.isArray(record.nodes) ? record.nodes : null;
	const naryFromTree = !naryFromNodes && Array.isArray(record.tree) ? record.tree : null;
	const naryLabels = naryFromNodes ? naryFromNodes.flatMap((node, itemIndex) => {
		if (node == null) return [];
		if (node != null && typeof node === "object") {
			const item = node;
			const value = Number(item.val ?? item.label);
			return [Number.isFinite(value) ? value : itemIndex + 1];
		}
		return [Number(node) || itemIndex + 1];
	}) : null;
	const naryChildren = naryFromNodes ? (() => {
		const indexMap = /* @__PURE__ */ new Map();
		naryFromNodes.forEach((node, itemIndex) => {
			if (node != null) indexMap.set(itemIndex, indexMap.size);
		});
		return naryFromNodes.flatMap((node) => {
			if (node == null) return [];
			const raw = node != null && typeof node === "object" ? node.children : [];
			return [[...(Array.isArray(raw) ? raw : []).map(Number).flatMap((child) => indexMap.has(child) ? [indexMap.get(child)] : [])]];
		});
	})() : null;
	const sharedNaryExpr = naryType && naryLabels && naryChildren ? `__runnerNaryNaryNode(${javaLiteral(naryLabels, "int[]", body)}, ${javaLiteral(naryChildren, "int[][]", body)})` : naryType && naryFromTree ? `__runnerNaryValuesNaryNode(${javaLiteral(naryFromTree, "Integer[]", body)})` : null;
	const structuralSetup = [];
	if (sharedSuffix && linkedType) {
		const qualified = javaClassForType(body, linkedType)?.path ?? linkedType;
		const suffix = javaHelperSuffix(linkedType);
		structuralSetup.push(`${qualified} __runnerSharedTail = __runnerBuildChain${suffix}(${javaLiteral(record.shared, "int[]", body)}, null);`, `${qualified} __runnerHeadA = __runnerBuildChain${suffix}(${javaLiteral(record.prefixA, "int[]", body)}, __runnerSharedTail);`, `${qualified} __runnerHeadB = __runnerBuildChain${suffix}(${javaLiteral(record.prefixB, "int[]", body)}, __runnerSharedTail);`);
	} else if (listNeedsSetup && linkedType && Array.isArray(linkedValues)) {
		const qualified = javaClassForType(body, linkedType)?.path ?? linkedType;
		const suffix = javaHelperSuffix(linkedType);
		const randomExpr = /\b\w+\s+random\b/.test(javaClassBody(body, linkedType)) ? javaLiteral(Array.isArray(record.random) ? record.random.map((entry) => entry == null ? null : Number(entry)) : [], "Integer[]", body) : "null";
		structuralSetup.push(`${qualified} __runnerListRoot = __runnerList${suffix}(${javaLiteral(linkedValues, "int[]", body)}, ${randomExpr}, ${loopAt});`);
	} else if (listNeedsSetup && linkedType && Array.isArray(record.nodes)) {
		const qualified = javaClassForType(body, linkedType)?.path ?? linkedType;
		const nodes = record.nodes;
		structuralSetup.push(`${qualified}[] __runnerListNodes = new ${qualified}[${nodes.length}];`, ...nodes.map((node, index) => {
			const value = Number((node != null && typeof node === "object" ? node : {}).val) || 0;
			return `__runnerListNodes[${index}] = ${javaNodeCreation(body, linkedType, String(value))};`;
		}), ...nodes.flatMap((node, index) => {
			const item = node != null && typeof node === "object" ? node : {};
			return [
				"next",
				"prev",
				"random",
				"child"
			].flatMap((field) => {
				if (!(field in item) || item[field] == null) return [];
				const targetIndex = Number(item[field]);
				if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= nodes.length) return [];
				return [`__runnerListNodes[${index}].${field} = __runnerListNodes[${targetIndex}];`];
			});
		}), `${qualified} __runnerListRoot = __runnerListNodes.length == 0 ? null : __runnerListNodes[0];`);
	}
	if (graphType && Array.isArray(record.adj)) {
		const qualified = javaClassForType(body, graphType)?.path ?? graphType;
		structuralSetup.push(`${qualified} __runnerGraphRoot = __runnerBuildGraph${javaHelperSuffix(graphType)}(${javaLiteral(record.adj, "int[][]", body)});`);
	}
	if (sharedNaryExpr && naryType) {
		const qualified = javaClassForType(body, naryType)?.path ?? naryType;
		structuralSetup.push(`${qualified} __runnerNaryRoot = ${sharedNaryExpr};`);
	}
	const linkedParamIndexes = existingMain ? [] : activeCallable.params.map((_, index) => index).filter((index) => paramBaseTypes[index] === linkedType);
	const args = existingMain ? ["new String[0]"] : inputArgs(input, activeCallable.params).map((rawValue, index) => {
		const name = activeCallable.params[index]?.toLowerCase() ?? "";
		const type = activeCallable.paramTypes[index] ?? "";
		const baseType = type.replace(/.*\./, "").replace(/\[\]$/, "").trim();
		let value = rawValue;
		if (treeSelectorByIndex && sharedTreeType && name === "root" && /^(?:TreeNode|Node)$/.test(type.replace(/.*\./, ""))) return "__runnerSharedNodes[0]";
		if (treeSelectorByIndex && sharedTreeType && /^(?:p|q|a|b|first|second)$/.test(name) && /^(?:TreeNode|Node)$/.test(type.replace(/.*\./, "")) && !Array.isArray(rawValue)) return `__runnerSharedNodes[${Number(rawValue) || 0}]`;
		if (sharedTreeExpr && name === "root" && /^(?:TreeNode|Node)$/.test(type.replace(/.*\./, "")) && Array.isArray(record.tree)) return "__runnerSharedTree";
		if (sharedTreeExpr && /^(?:p|q|a|b|first|second)$/.test(name) && /^(?:TreeNode|Node)$/.test(type.replace(/.*\./, "")) && !Array.isArray(rawValue)) return `__runnerFindTree${javaHelperSuffix(type.replace(/.*\./, ""))}(__runnerSharedTree, ${javaLiteral(rawValue, "long", body)})`;
		if (sharedSuffix && linkedType && baseType === linkedType) return linkedParamIndexes.indexOf(index) === 0 ? "__runnerHeadA" : "__runnerHeadB";
		if (listNeedsSetup && linkedType && baseType === linkedType) return "__runnerListRoot";
		if (graphType && baseType === graphType && Array.isArray(record.adj)) return "__runnerGraphRoot";
		if (sharedNaryExpr && naryType && baseType === naryType) return /^(?:root|tree)$/i.test(name) ? "__runnerNaryRoot" : `__runnerFindNaryNaryNode(__runnerNaryRoot, ${javaLiteral(rawValue, "long", body)})`;
		if (/^(?:n|numcourses)$/.test(name) && goRecordValue(record, activeCallable.params[index] ?? "") === void 0) {
			const source = record.adj ?? record.matrix ?? record.grid;
			if (Array.isArray(source)) value = source.length;
		}
		if (/^(?:edges|roads|connections|prerequisites)$/.test(name) && Array.isArray(record.adj)) {
			const oneIndexed = runnerOneIndexedGraph(slug, activeCallable.name);
			value = runnerAdjacencyEdges(record.adj, activeCallable.params[index] ?? "", slug, oneIndexed ? 1 : 0);
		}
		if (name === "start" && runnerOneIndexedGraph(slug, activeCallable.name)) value = Number(record.start) + 1;
		if (name === "queries" && record.src !== void 0 && record.dst !== void 0) value = [[record.src, record.dst]];
		if (/WEdge/.test(type) && Array.isArray(record.edges)) value = goWeightedAdjacency(record);
		if (/^(?:long|Long)\[\]$/.test(type.replace(/\s+/g, "")) && Array.isArray(record.adj)) value = record.adj.map((neighbors, node) => {
			return [node, ...Array.isArray(neighbors) ? neighbors.map(Number) : []].reduce((mask, bit) => mask + (bit >= 0 && bit < 52 ? 2 ** bit : 0), 0);
		});
		if (record.points && Array.isArray(record.points) && /^p\d+$/.test(name)) value = record.points[Number(name.slice(1)) - 1];
		if (record.intervals && name === "a") value = record.intervals.map((interval) => Array.isArray(interval) ? interval[0] : interval);
		if (record.intervals && name === "key" && value === void 0) {
			const first = record.intervals[0];
			value = Array.isArray(first) ? first[1] : 0;
		}
		if (/^(?:dict|dictmap|dictionary|mapping)$/.test(name) && value === void 0) value = Object.fromEntries(Array.from({ length: 26 }, (_, item) => [String(item + 1), String.fromCharCode(97 + item)]));
		if (/^(?:inputmap|mapping)$/.test(name) && Array.isArray(record.pairs)) value = record.pairs;
		if (name === "prefix" && Array.isArray(record.matrix)) {
			const matrix = record.matrix;
			const width = Array.isArray(matrix[0]) ? matrix[0].length : 0;
			const prefix = Array.from({ length: matrix.length + 1 }, () => Array.from({ length: width + 1 }, () => 0));
			matrix.forEach((row, rowIndex) => row.forEach((entry, columnIndex) => {
				prefix[rowIndex + 1][columnIndex + 1] = Number(entry) + prefix[rowIndex][columnIndex + 1] + prefix[rowIndex + 1][columnIndex] - prefix[rowIndex][columnIndex];
			}));
			value = prefix;
		}
		if (type === "Robot" && Array.isArray(record.room)) {
			const start = Array.isArray(record.start) ? record.start : [0, 0];
			return `new __RunnerRobot(${javaLiteral(record.room, "int[][]", body)}, ${Number(start[0]) || 0}, ${Number(start[1]) || 0})`;
		}
		return javaLiteral(value, type, body);
	});
	const ownerConstructor = javaConstructors(body, activeCallable.owner).sort((a, b) => b.length - a.length)[0] ?? [];
	const ownerValues = inputArgs(input, ownerConstructor.map((param) => param.name));
	const ownerArgs = ownerConstructor.map((param, index) => javaLiteral(ownerValues[index], param.type, body));
	const ownerCall = activeCallable.static ? `${activeCallable.owner}.${activeCallable.name}` : `new ${activeCallable.owner}(${ownerArgs.join(", ")}).${activeCallable.name}`;
	const argNames = args.map((_, index) => `__runnerArg${index}`);
	const deleteNodeType = javaHarnessType(body, activeCallable.paramTypes[0] ?? "ListNode");
	const deleteNodeHelper = `__runnerListAt${javaHelperSuffix(activeCallable.paramTypes[0] ?? "ListNode")}`;
	const argDeclarations = existingMain ? [] : [
		...treeSelectorByIndex && treeLiteral && sharedTreeType ? [`${javaClassForType(body, sharedTreeType)?.path ?? sharedTreeType}[] __runnerSharedNodes = __runnerBuildTreeNodes${javaHelperSuffix(sharedTreeType)}(${treeLiteral});`] : [],
		...sharedTreeExpr && sharedTreeType ? [`${javaClassForType(body, sharedTreeType)?.path ?? sharedTreeType} __runnerSharedTree = ${sharedTreeExpr};`] : [],
		...structuralSetup,
		...args.flatMap((argument, index) => deleteNodeByIndex && index === 0 ? [`${deleteNodeType} __runnerDeleteRoot = ${argument};`, `${deleteNodeType} ${argNames[index]} = ${deleteNodeHelper}(__runnerDeleteRoot, ${Number(record.target)});`] : [`${argument.startsWith("new __RunnerRobot(") ? "__RunnerRobot" : javaHarnessType(body, activeCallable.paramTypes[index] ?? "Object")} ${argNames[index]} = ${argument};`])
	];
	const call = `${ownerCall}(${(existingMain ? args : argNames).join(", ")})`;
	const returnBase = activeCallable.returnType.replace(/.*\./, "").replace(/<.*>/, "").trim();
	const evaluateMethod = !existingMain && activeCallable.returnType !== "void" && returnBase && javaCallables(body).find((method) => method.owner.replace(/.*\./, "") === returnBase && method.params.length === 0 && /^evaluate$/i.test(method.name) && method.returnType !== "void");
	let invocation = `${call};`;
	if (!existingMain && activeCallable.returnType !== "void") invocation = evaluateMethod ? `${argDeclarations.join("\n    ")}\n    ${returnBase} __runnerBuilt = ${call};\n    Object __runnerResult = __runnerBuilt == null ? null : __runnerBuilt.${evaluateMethod.name}();\n    System.out.println(__runnerFormat(__runnerResult));` : `${argDeclarations.join("\n    ")}\n    Object __runnerResult = ${call};\n    System.out.println(__runnerFormat(__runnerResult));`;
	else if (!existingMain) {
		const output = deleteNodeByIndex ? "__runnerDeleteRoot" : activeCallable.paramTypes[0] === "Robot" && argNames.length === 1 ? `${argNames[0]}.room` : argNames.length === 1 ? argNames[0] : `new Object[]{${argNames.join(", ")}}`;
		invocation = `${argDeclarations.join("\n    ")}\n    ${call};\n    System.out.println(__runnerFormat(${output}));`;
	}
	const allJavaExpressions = [
		...args,
		...ownerArgs,
		...structuralSetup,
		...sharedTreeExpr ? [sharedTreeExpr] : [],
		...sharedNaryExpr ? [sharedNaryExpr, "__runnerFindNaryNaryNode("] : [],
		...treeSelectorByIndex && treeLiteral && sharedTreeType ? [`__runnerBuildTreeNodes${javaHelperSuffix(sharedTreeType)}(${treeLiteral})`] : [],
		...graphType && Array.isArray(record.adj) ? [`__runnerBuildGraph${javaHelperSuffix(graphType)}(`] : [],
		...sharedSuffix && linkedType ? [`__runnerBuildChain${javaHelperSuffix(linkedType)}(`] : [],
		...listNeedsSetup && linkedType ? [`__runnerList${javaHelperSuffix(linkedType)}(`] : []
	];
	const classHelpers = [...JAVA_FORMAT_HELPERS, ...javaStructureHelpers(body, allJavaExpressions, {
		circularList: activeCallable.name === "insert",
		outerOwner
	})];
	if (deleteNodeByIndex) classHelpers.push(`static ${deleteNodeType} ${deleteNodeHelper}(${deleteNodeType} head, int index) {`, "    if (index < 0) throw new IllegalArgumentException(\"delete-node target must be non-negative\");", "    while (index > 0 && head != null) { head = head.next; index--; }", "    if (head == null || head.next == null) throw new IllegalArgumentException(\"delete-node target must reference a non-tail node\");", "    return head;", "  }");
	const harness = [
		"public class Main {",
		`  ${classHelpers.join("\n  ")}`,
		"  public static void main(String[] args) {",
		`    ${invocation}`,
		"  }",
		"}"
	].join("\n");
	return {
		ok: true,
		program: {
			source: javaExecutableSource(body, harness),
			harness,
			stdin: "",
			entrypoint: existingMain ? "main" : activeCallable.name
		}
	};
}
var JAVA_CLASS_OPEN = "public class Main {";
var JAVA_MAIN_OPEN = "  public static void main(String[] args) {";
/** Split a single-case Java build into shared prefix, Main helpers, and main body. */
function javaCaseParts(program) {
	if (program.stdin !== "") return null;
	const { source, harness } = program;
	const harnessAt = source.indexOf(harness);
	if (harnessAt < 0) return null;
	if (!harness.startsWith(JAVA_CLASS_OPEN) || !harness.endsWith("\n}")) return null;
	const mainAt = harness.lastIndexOf(`\n${JAVA_MAIN_OPEN}\n`);
	if (mainAt < 0) return null;
	const rest = harness.slice(mainAt + 42 + 2);
	const closeAt = rest.lastIndexOf("\n  }");
	if (closeAt < 0) return null;
	return {
		prefix: source.slice(0, harnessAt),
		suffix: source.slice(harnessAt + harness.length),
		helpers: harness.slice(19, mainAt),
		body: rest.slice(0, closeAt)
	};
}
/**
* One Java program that runs every canonical case: each case's single-run main
* body becomes __runnerSuiteCaseN and the suite main brackets each call with
* stdout markers, catching Throwable so one failing case cannot stop the rest.
*/
function buildJavaSuiteProgram(code, inputs, slug) {
	const parts = [];
	for (const input of inputs) {
		const built = buildJavaProgram(code, input, slug);
		if (!built.ok) return built;
		const casePart = javaCaseParts(built.program);
		if (!casePart) return {
			ok: false,
			error: "This Java solution runs its own main, so cases run one by one."
		};
		parts.push(casePart);
	}
	const [first] = parts;
	if (!first) return {
		ok: false,
		error: "The suite has no runnable cases."
	};
	if (parts.some((part) => part.prefix !== first.prefix || part.suffix !== first.suffix || part.helpers !== first.helpers)) return {
		ok: false,
		error: "Suite cases need different harnesses, so cases run one by one."
	};
	const caseMethods = parts.map((part, index) => [
		`  static void __runnerSuiteCase${index}() throws Exception {`,
		part.body,
		"  }"
	].join("\n"));
	const mainLines = parts.flatMap((_, index) => [
		`    System.out.println(${JSON.stringify(suiteCaseMarker(index, "BEGIN"))});`,
		`    boolean __runnerCrashed${index} = false;`,
		`    try { __runnerSuiteCase${index}(); } catch (Throwable __runnerThrown) { __runnerCrashed${index} = true; __runnerThrown.printStackTrace(System.out); }`,
		`    System.out.println(__runnerCrashed${index} ? ${JSON.stringify(suiteCaseMarker(index, "ERROR"))} : ${JSON.stringify(suiteCaseMarker(index, "END"))});`
	]);
	const harness = [
		JAVA_CLASS_OPEN,
		first.helpers.replace(/^\n+|\n+$/g, ""),
		...caseMethods,
		"  public static void main(String[] args) {",
		...mainLines,
		"  }",
		"}"
	].filter(Boolean).join("\n");
	return {
		ok: true,
		program: {
			source: `${first.prefix}${harness}${first.suffix}`,
			harness,
			stdin: "",
			entrypoint: `suite of ${countLabel(inputs.length, "case")}`
		}
	};
}
// src/lib/run/harness/script.ts
/** JavaScript/TypeScript harness, plus the shared script callable scanner Python reuses. */
function stripScriptCommentsStringsAndBodies(code) {
	let out = "";
	let depth = 0;
	let i = 0;
	const n = code.length;
	while (i < n) {
		const ch = code[i];
		const next = code[i + 1];
		if (ch === "/" && next === "/") {
			out += "  ";
			i += 2;
			while (i < n && code[i] !== "\n") {
				out += " ";
				i += 1;
			}
			continue;
		}
		if (ch === "/" && next === "*") {
			out += "  ";
			i += 2;
			while (i < n && !(code[i] === "*" && code[i + 1] === "/")) {
				out += code[i] === "\n" ? "\n" : " ";
				i += 1;
			}
			if (i < n) {
				out += "  ";
				i += 2;
			}
			continue;
		}
		if (ch === "\"" || ch === "'" || ch === "`") {
			const quote = ch;
			out += " ";
			i += 1;
			while (i < n && code[i] !== quote) {
				if (code[i] === "\\" && i + 1 < n) {
					out += code[i] === "\n" ? "\n" : " ";
					i += 1;
				}
				out += code[i] === "\n" ? "\n" : " ";
				i += 1;
			}
			if (i < n) {
				out += " ";
				i += 1;
			}
			continue;
		}
		if (ch === "{") {
			if (depth === 0) out += "{";
			else out += " ";
			depth += 1;
			i += 1;
			continue;
		}
		if (ch === "}") {
			depth = Math.max(0, depth - 1);
			if (depth === 0) out += "}";
			else out += " ";
			i += 1;
			continue;
		}
		out += depth === 0 || ch === "\n" ? ch : " ";
		i += 1;
	}
	return out;
}
function scriptCallables(code, lang) {
	const callables = [];
	if (lang === "python") {
		let owner;
		const ownerByLine = [];
		const lines = code.split("\n");
		for (const [index, line] of lines.entries()) {
			const classMatch = line.match(/^class\s+([A-Za-z_]\w*)\s*[:(]/);
			if (classMatch) owner = classMatch[1];
			else if (line.trim() && !/^[ \t]/.test(line)) owner = void 0;
			ownerByLine[index] = owner;
		}
		for (const match of code.matchAll(/^([ \t]*)(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(([\s\S]*?)\)\s*(?:->\s*([^:\n]+))?\s*:/gm)) {
			if (!match || /^__|^_/.test(match[2] ?? "")) continue;
			const params = [];
			const paramTypes = [];
			splitTopLevel(match[3] ?? "").forEach((rawParam) => {
				const withoutDefault = rawParam.split("=", 1)[0]?.trim() ?? "";
				const separator = withoutDefault.indexOf(":");
				const name = (separator >= 0 ? withoutDefault.slice(0, separator) : withoutDefault).trim();
				if (!name || name === "self" || name === "cls") return;
				params.push(name);
				paramTypes.push(separator >= 0 ? withoutDefault.slice(separator + 1).trim() : "");
			});
			const indentation = (match[1] ?? "").replace(/\t/g, "    ").length;
			const callableOwner = ownerByLine[code.slice(0, match.index).split("\n").length - 1];
			callables.push({
				name: match[2] ?? "",
				params,
				paramTypes,
				returnType: (match[4] ?? "").trim(),
				...indentation > 0 && indentation <= 4 && callableOwner ? { owner: callableOwner } : {}
			});
		}
		return callables;
	}
	const parseJsParams = (raw) => splitTopLevel(raw).map((param) => param.replace(/\?.*$/, "").split(/[:=]/, 1)[0]?.trim() ?? "").filter(Boolean);
	const topLevelCode = stripScriptCommentsStringsAndBodies(code);
	for (const match of topLevelCode.matchAll(/(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*(?:<[^>{}()]*>)?\s*\(([^)]*)\)/g)) callables.push({
		name: match[1] ?? "",
		params: parseJsParams(match[2] ?? ""),
		paramTypes: [],
		returnType: ""
	});
	for (const match of topLevelCode.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::\s*[^=;]+?)?\s*=\s*(?:async\s*)?(?:function\s*\(([^)]*)\)|\(([^)]*)\)\s*(?::\s*[^=;{]+?)?\s*=>|([A-Za-z_$][\w$]*)\s*=>)/g)) {
		const name = match[1] ?? "";
		if (!name || callables.some((callable) => callable.name === name && !callable.owner)) continue;
		const rawParams = match[2] ?? match[3] ?? (match[4] ? match[4] : "");
		callables.push({
			name,
			params: parseJsParams(rawParams),
			paramTypes: [],
			returnType: ""
		});
	}
	for (const classMatch of topLevelCode.matchAll(/\bclass\s+([A-Za-z_$][\w$]*)\s*(?:extends\s+[^{]+)?\{/g)) {
		const owner = classMatch[1] ?? "";
		if (!owner) continue;
		const bodyStart = (classMatch.index ?? 0) + classMatch[0].length;
		const bodyEnd = topLevelCode.indexOf("}", bodyStart);
		const classBody = stripScriptCommentsStringsAndBodies(code.slice(bodyStart, bodyEnd >= 0 ? bodyEnd : code.length));
		for (const methodMatch of classBody.matchAll(/(?:(?:public|private|protected|static|async|readonly|override)\s+)*([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*(?::\s*[^{]+)?\{/g)) {
			const name = methodMatch[1] ?? "";
			if (!name || name === "constructor" || /^(if|for|while|switch|catch)$/.test(name)) continue;
			const isStatic = /(?:^|\s)static\s/.test(methodMatch[0]);
			if (callables.some((callable) => callable.name === name && callable.owner === owner)) continue;
			callables.push({
				name,
				params: parseJsParams(methodMatch[2] ?? ""),
				paramTypes: [],
				returnType: "",
				owner,
				static: isStatic
			});
		}
	}
	return callables;
}
function scriptInvocationArgs(callable, lang) {
	return lang === "typescript" ? callable.params.map((_, index) => `__runnerArgs[${index}] as any`).join(", ") : "...__runnerArgs";
}
function scriptCallTarget(callable) {
	if (!callable.owner) return callable.name;
	return callable.static ? `${callable.owner}.${callable.name}` : `new ${callable.owner}().${callable.name}`;
}
function scriptSupportBlocks(code, lang) {
	const support = [];
	if (lang === "typescript" && /\bpartition\s*\(/.test(code) && !/function\s+partition\b/.test(code)) support.push("function partition(nums: number[], lo: number, hi: number): number {", "  const pivot = nums[hi]; let index = lo;", "  for (let cursor = lo; cursor < hi; cursor++) { if (nums[cursor] <= pivot) { [nums[index], nums[cursor]] = [nums[cursor], nums[index]]; index++; } }", "  [nums[index], nums[hi]] = [nums[hi], nums[index]]; return index;", "}");
	if (lang === "typescript" && /\bbuildMaxHeap\s*\(/.test(code) && !/function\s+buildMaxHeap\b/.test(code)) support.push("function siftDown(nums: number[], root: number, size: number): void {", "  while (true) { let largest = root; const left = root * 2 + 1; const right = left + 1; if (left < size && nums[left] > nums[largest]) largest = left; if (right < size && nums[right] > nums[largest]) largest = right; if (largest === root) return; [nums[root], nums[largest]] = [nums[largest], nums[root]]; root = largest; }", "}", "function buildMaxHeap(nums: number[]): void { for (let index = Math.floor(nums.length / 2) - 1; index >= 0; index--) siftDown(nums, index, nums.length); }");
	return support;
}
/**
* One script program that awaits every canonical case in order, bracketing
* each case's console output with stdout markers. A thrown error is logged
* inside the failing case's own markers — stderr is one undivided stream the
* suite cannot attribute — and the loop continues with the next case.
*/
function buildScriptSuiteProgram(code, inputs, lang, slug) {
	const callables = scriptCallables(code, lang);
	const callable = bestCallable(callables, inputs[0], slug);
	if (!callable) return {
		ok: false,
		error: `No runnable ${lang} function was found.`
	};
	for (const input of inputs) {
		const candidate = bestCallable(callables, input, slug);
		if (!candidate || candidate.name !== callable.name || candidate.owner !== callable.owner || candidate.static !== callable.static) return {
			ok: false,
			error: "Suite cases resolve to different entry functions, so cases run one by one."
		};
	}
	const argsPerCase = inputs.map((input) => inputArgs(input, callable.params));
	const support = scriptSupportBlocks(code, lang);
	const begin = `${JSON.stringify(SUITE_MARKER_OPEN)} + __runnerIndex + ${JSON.stringify(SUITE_MARKER_BEGIN_CLOSE)}`;
	const end = `${JSON.stringify(SUITE_MARKER_OPEN)} + __runnerIndex + ${JSON.stringify(SUITE_MARKER_END_CLOSE)}`;
	const err = `${JSON.stringify(SUITE_MARKER_OPEN)} + __runnerIndex + ${JSON.stringify(SUITE_MARKER_ERROR_CLOSE)}`;
	const argsDeclaration = `const __runnerSuiteArgs = JSON.parse(${JSON.stringify(JSON.stringify(argsPerCase))});`;
	const callExpr = `${scriptCallTarget(callable)}(${scriptInvocationArgs(callable, lang)})`;
	const printResultLine = (indent) => `${indent}console.log(JSON.stringify(__runnerResult === undefined ? (__runnerArgs.length === 1 ? __runnerArgs[0] : __runnerArgs) : __runnerResult));`;
	const harness = lang === "javascript" ? [
		argsDeclaration,
		"await (async () => {",
		"  for (let __runnerIndex = 0; __runnerIndex < __runnerSuiteArgs.length; __runnerIndex += 1) {",
		`    console.log(${begin});`,
		"    const __runnerArgs = __runnerSuiteArgs[__runnerIndex];",
		"    let __runnerCrashed = false;",
		"    try {",
		`      const __runnerResult = await ${callExpr};`,
		printResultLine("      "),
		"    } catch (__runnerError) {",
		"      __runnerCrashed = true;",
		"      console.log((__runnerError && __runnerError.stack) || String(__runnerError));",
		"    }",
		`    console.log(__runnerCrashed ? (${err}) : (${end}));`,
		"  }",
		"})();"
	].join("\n") : [
		argsDeclaration,
		"const __runnerRunSuiteCase = (__runnerIndex: number): void => {",
		"  if (__runnerIndex >= __runnerSuiteArgs.length) return;",
		`  console.log(${begin});`,
		"  const __runnerArgs = __runnerSuiteArgs[__runnerIndex];",
		"  const __runnerFinishCase = (__runnerCrashed: boolean): void => {",
		`    console.log(__runnerCrashed ? (${err}) : (${end}));`,
		"    __runnerRunSuiteCase(__runnerIndex + 1);",
		"  };",
		"  const __runnerPrintCase = (__runnerResult: any): void => {",
		printResultLine("    "),
		"    __runnerFinishCase(false);",
		"  };",
		"  try {",
		`    const __runnerOut: any = ${callExpr};`,
		"    if (__runnerOut && typeof __runnerOut.then === 'function') {",
		"      __runnerOut.then(__runnerPrintCase, (__runnerError: any) => {",
		"        console.log((__runnerError && __runnerError.stack) || String(__runnerError));",
		"        __runnerFinishCase(true);",
		"      });",
		"    } else {",
		"      __runnerPrintCase(__runnerOut);",
		"    }",
		"  } catch (__runnerError: any) {",
		"    console.log((__runnerError && __runnerError.stack) || String(__runnerError));",
		"    __runnerFinishCase(true);",
		"  }",
		"};",
		"__runnerRunSuiteCase(0);"
	].join("\n");
	return {
		ok: true,
		program: {
			source: `${code.trim()}\n\n${support.join("\n")}\n\n${harness}\n`,
			harness,
			stdin: "",
			entrypoint: `suite of ${countLabel(inputs.length, "case")}`
		}
	};
}
// src/lib/run/harness/python.ts
/** Python harness: operation-sequence driver and single-call program assembly. */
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
var PYTHON_SERIALIZE_LINES = [
	"import sys as __runner_sys",
	"__runner_sys.setrecursionlimit(max(__runner_sys.getrecursionlimit(), 100000))",
	"__runner_node_attrs = ((\"val\", \"Val\"), (\"label\", \"Label\"), (\"next\", \"Next\"), (\"prev\", \"Prev\"), (\"left\", \"Left\"), (\"right\", \"Right\"), (\"parent\", \"Parent\"), (\"child\", \"Child\"), (\"children\", \"Children\"), (\"random\", \"Random\"), (\"neighbors\", \"Neighbors\"))",
	"def __runner_fields(value):",
	"    fields = getattr(value, \"__dict__\", None)",
	"    if isinstance(fields, dict): return fields",
	"    slots = getattr(type(value), \"__slots__\", None)",
	"    if slots is None: return None",
	"    if isinstance(slots, str): slots = (slots,)",
	"    try:",
	"        return {name: getattr(value, name) for name in slots if hasattr(value, name)}",
	"    except TypeError: return None",
	"def __runner_serialize(value, path=None):",
	"    if isinstance(value, (bytes, bytearray)): return value.decode(\"utf-8\", \"replace\")",
	"    if isinstance(value, (list, tuple, dict)):",
	"        if path is None: path = set()",
	"        if id(value) in path: raise ValueError(\"cycle in result structure\")",
	"        path.add(id(value))",
	"        try:",
	"            if isinstance(value, dict):",
	"                return {(key.decode(\"utf-8\", \"replace\") if isinstance(key, (bytes, bytearray)) else key): __runner_serialize(item, path) for key, item in value.items()}",
	"            return [__runner_serialize(item, path) for item in value]",
	"        finally: path.discard(id(value))",
	"    fields = __runner_fields(value)",
	"    if not isinstance(fields, dict) or not type(value).__name__.endswith(\"Node\"): return value",
	"    if \"val\" not in fields and \"label\" not in fields: return value",
	"    if path is None: path = set()",
	"    if id(value) in path: raise ValueError(\"cycle in result structure\")",
	"    path.add(id(value))",
	"    node = {}",
	"    for attr, key in __runner_node_attrs:",
	"        if attr not in fields: continue",
	"        item = __runner_serialize(fields[attr], path)",
	"        if item == [] and key in (\"Children\", \"Neighbors\"): item = None",
	"        node[key] = item",
	"    path.discard(id(value))",
	"    return node",
	"def __runner_cyclic_encode(value):",
	"    nodes = []",
	"    ids = {}",
	"    def is_node(item):",
	"        fields = __runner_fields(item)",
	"        return isinstance(fields, dict) and any(attr in fields for attr, _ in __runner_node_attrs)",
	"    def walk(item):",
	"        if isinstance(item, (bytes, bytearray)): return item.decode(\"utf-8\", \"replace\")",
	"        if isinstance(item, (list, tuple)): return [walk(entry) for entry in item]",
	"        if isinstance(item, dict):",
	"            entries = []",
	"            for key in item:",
	"                encoded_key = walk(key)",
	"                if isinstance(encoded_key, str): text, plain = encoded_key, True",
	"                else:",
	"                    text = __runner_json.dumps(encoded_key, default=str, separators=(\",\", \":\"))",
	"                    plain = isinstance(encoded_key, int) and not isinstance(encoded_key, bool)",
	"                entries.append((text, plain, key))",
	"            entries.sort(key=lambda entry: entry[0])",
	"            if all(entry[1] for entry in entries):",
	"                return {entry[0]: walk(item[entry[2]]) for entry in entries}",
	"            return [[walk(entry[2]), walk(item[entry[2]])] for entry in entries]",
	"        if is_node(item):",
	"            if id(item) in ids: return ids[id(item)]",
	"            node_id = len(nodes)",
	"            ids[id(item)] = node_id",
	"            nodes.append(None)",
	"            fields = __runner_fields(item)",
	"            record = {}",
	"            for attr, key in __runner_node_attrs:",
	"                if attr not in fields: continue",
	"                encoded = walk(fields[attr])",
	"                if encoded == [] and key in (\"Children\", \"Neighbors\"): encoded = None",
	"                record[key] = encoded",
	"            nodes[node_id] = record",
	"            return node_id",
	"        return item",
	"    encoded = walk(value)",
	"    if not nodes: return encoded",
	"    return {\"__cyclic\": nodes, \"value\": encoded}",
	"def __runner_deep_json(value):",
	"    out = []",
	"    stack = [(\"value\", value)]",
	"    while stack:",
	"        kind, item = stack.pop()",
	"        if kind == \"raw\":",
	"            out.append(item)",
	"            continue",
	"        if isinstance(item, dict):",
	"            out.append(\"{\")",
	"            entries = list(item.items())",
	"            stack.append((\"raw\", \"}\"))",
	"            for index in range(len(entries) - 1, -1, -1):",
	"                key, entry = entries[index]",
	"                stack.append((\"value\", entry))",
	"                stack.append((\"raw\", \":\"))",
	"                key_json = __runner_json.dumps({key: None}, default=str, separators=(\",\", \":\"))",
	"                stack.append((\"raw\", key_json[1:-6]))",
	"                if index > 0: stack.append((\"raw\", \",\"))",
	"            continue",
	"        if isinstance(item, (list, tuple)):",
	"            out.append(\"[\")",
	"            stack.append((\"raw\", \"]\"))",
	"            for index in range(len(item) - 1, -1, -1):",
	"                stack.append((\"value\", item[index]))",
	"                if index > 0: stack.append((\"raw\", \",\"))",
	"            continue",
	"        out.append(__runner_json.dumps(item, default=str, separators=(\",\", \":\")))",
	"    return \"\".join(out)",
	"def __runner_output(value):",
	"    try:",
	"        encoded = __runner_serialize(value)",
	"        try: return __runner_json.dumps(encoded, default=str, separators=(\",\", \":\"))",
	"        except RecursionError: return __runner_deep_json(encoded)",
	"    except (ValueError, TypeError):",
	"        return __runner_json.dumps(__runner_cyclic_encode(value), default=str, separators=(\",\", \":\"))"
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
var PYTHON_VOID_SCAN_LINES = [
	"def __runner_value_methods(source, owner):",
	"    try:",
	"        import ast",
	"        def returns_value(node):",
	"            for child in ast.iter_child_nodes(node):",
	"                if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)): continue",
	"                if isinstance(child, ast.Return) and child.value is not None and not (isinstance(child.value, ast.Constant) and child.value.value is None): return True",
	"                if returns_value(child): return True",
	"            return False",
	"        for node in ast.parse(source).body:",
	"            if isinstance(node, ast.ClassDef) and node.name == owner:",
	"                return {item.name for item in node.body if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)) and returns_value(item)}",
	"    except Exception:",
	"        return None",
	"    return None",
	"def __runner_record(name, result):",
	"    if __runner_returning is None or name in __runner_returning: __runner_outputs.append(result)"
];
/**
* `__RunnerRobot` and `__runner_convert` — the shared input materializer that
* turns JSON sample values into the node/graph/robot objects a solution's
* signature expects. One constant so the single-call harness and the operations
* driver build inputs identically; it expects `__runner_context`,
* `__runner_entrypoint`, and `__runner_node_cache` to be defined first.
*/
var PYTHON_CONVERT_LINES = [
	"class __RunnerRobot:",
	"    def __init__(self, room, start): self.room = room; self.row = start[0]; self.col = start[1]; self.direction = 0",
	"    def move(self):",
	"        dirs = ((-1, 0), (0, 1), (1, 0), (0, -1)); nr = self.row + dirs[self.direction][0]; nc = self.col + dirs[self.direction][1]",
	"        if nr < 0 or nr >= len(self.room) or nc < 0 or nc >= len(self.room[nr]) or self.room[nr][nc] == 0: return False",
	"        self.row, self.col = nr, nc; return True",
	"    def turn_left(self): self.direction = (self.direction + 3) % 4",
	"    def turn_right(self): self.direction = (self.direction + 1) % 4",
	"    def clean(self): self.room[self.row][self.col] = 2",
	"    def turnLeft(self): self.turn_left()",
	"    def turnRight(self): self.turn_right()",
	"def __runner_convert(value, hint, name=\"\"):",
	"    hint = (hint or \"\").replace(\"typing.\", \"\").replace(\" \", \"\").replace(\"\\\"\", \"\").replace(\"'\", \"\")",
	"    if value is None: return None",
	"    if hint.startswith(\"Optional[\") and hint.endswith(\"]\"): return __runner_convert(value, hint[9:-1], name)",
	"    if \"|\" in hint:",
	"        parts = [part for part in hint.split(\"|\") if part != \"None\"]",
	"        if len(parts) == 1: return __runner_convert(value, parts[0], name)",
	"    if (hint.startswith(\"List[\") or hint.startswith(\"list[\")) and hint.endswith(\"]\"):",
	"        inner = hint[hint.index(\"[\")+1:-1]; return [__runner_convert(item, inner, name) for item in value]",
	"    if hint.startswith(\"Dict[\") or hint.startswith(\"dict[\") or hint.startswith(\"Mapping[\"): return value",
	"    base = hint.split(\"[\")[0] if hint else \"\"",
	"    if not base and name in (\"root\", \"tree\", \"p\", \"q\"): base = next((item for item in (\"TreeNode\", \"treeNode\", \"Node\", \"NaryNode\") if item in globals()), \"\")",
	"    if not base and name in (\"head\", \"l1\", \"l2\"): base = next((item for item in (\"ListNode\", \"RandomNode\", \"DLLNode\", \"MultilevelNode\", \"Node\") if item in globals()), \"\")",
	"    if not base and name in (\"src\", \"source\") and \"GraphNode\" in globals(): base = \"GraphNode\"",
	"    if not base and name == \"bm\" and \"BinaryMatrix\" in globals(): base = \"BinaryMatrix\"",
	"    if base == \"Robot\" and isinstance(value, list): return __RunnerRobot(value, __runner_context.get(\"start\", [0, 0]))",
	"    if name == \"master\" and isinstance(__runner_context, dict) and isinstance(__runner_context.get(\"secret\"), str):",
	"        class __RunnerMaster:",
	"            def __init__(self, secret): self.secret = secret",
	"            def guess(self, word): return sum(a == b for a, b in zip(word, self.secret))",
	"            def Guess(self, word): return self.guess(word)",
	"        return __RunnerMaster(__runner_context[\"secret\"])",
	"    cls = globals().get(base)",
	"    if cls is None: return value",
	"    if base == \"NestedInteger\":",
	"        if isinstance(value, list):",
	"            try: return cls(False, 0, [__runner_convert(item, \"NestedInteger\", name) for item in value])",
	"            except TypeError: return value",
	"        try: return cls(True, value)",
	"        except TypeError: return value",
	"    global __runner_node_cache",
	"    if name in (\"p\", \"q\", \"a\", \"b\") and not isinstance(value, (list, dict)) and isinstance(__runner_context, dict) and (\"tree\" in __runner_context or \"nodes\" in __runner_context):",
	"        if __runner_node_cache is None: __runner_convert(__runner_context.get(\"tree\", __runner_context.get(\"nodes\", [])), base, \"root\")",
	"        if __runner_tree_selector_by_index and isinstance(value, int) and not isinstance(value, bool):",
	"            if 0 <= value < len(__runner_node_cache or []) and __runner_node_cache[value] is not None: return __runner_node_cache[value]",
	"            raise ValueError(\"tree selector must reference a non-null serialized index\")",
	"        pool = [node for node in __runner_node_cache or [] if node is not None]",
	"        if pool:",
	"            found = next((node for node in pool if getattr(node, \"val\", getattr(node, \"label\", None)) == value), None)",
	"            return found or (pool[value] if isinstance(value, int) and 0 <= value < len(pool) else pool[0])",
	"    if base == \"GraphNode\" and isinstance(value, list):",
	"        nodes = [cls(index) for index in range(len(value))]",
	"        for index, neighbors in enumerate(value): nodes[index].neighbors = [nodes[item] for item in neighbors if isinstance(item, int) and 0 <= item < len(nodes)]",
	"        return nodes[0] if nodes else None",
	"    if isinstance(value, list) and (base.endswith(\"Node\") or base in (\"TreeNode\", \"ListNode\")):",
	"        def __runner_scalar(raw):",
	"            if isinstance(raw, str):",
	"                try: return int(raw)",
	"                except ValueError:",
	"                    try: return float(raw)",
	"                    except ValueError: return raw",
	"            return raw",
	"        nodes = [None if item is None else cls(__runner_scalar(item.get(\"val\", item.get(\"label\", 0))) if isinstance(item, dict) else item) for item in value]",
	"        is_tree = name in (\"root\", \"tree\") or \"tree\" in base.lower()",
	"        first = next((node for node in nodes if node is not None), None)",
	"        binary_tree = is_tree and first is not None and hasattr(first, \"left\") and not any(isinstance(item, dict) for item in value)",
	"        for index, item in enumerate(value):",
	"            if nodes[index] is None: continue",
	"            if isinstance(item, dict):",
	"                for field in (\"next\", \"random\", \"child\", \"left\", \"right\", \"parent\"):",
	"                    target = item.get(field)",
	"                    if isinstance(target, int) and 0 <= target < len(nodes) and hasattr(nodes[index], field): setattr(nodes[index], field, nodes[target])",
	"                children = item.get(\"children\")",
	"                if isinstance(children, list) and hasattr(nodes[index], \"children\"): nodes[index].children = [nodes[target] for target in children if isinstance(target, int) and 0 <= target < len(nodes)]",
	"            elif is_tree and not binary_tree:",
	"                left, right = index * 2 + 1, index * 2 + 2",
	"                if hasattr(nodes[index], \"children\") and not hasattr(nodes[index], \"left\"): nodes[index].children = [nodes[heir] for heir in (left, right) if heir < len(nodes) and nodes[heir] is not None]",
	"            elif not is_tree and index > 0 and nodes[index - 1] is not None and hasattr(nodes[index - 1], \"next\"):",
	"                nodes[index - 1].next = nodes[index]",
	"                if hasattr(nodes[index], \"prev\"): nodes[index].prev = nodes[index - 1]",
	"        if binary_tree:",
	"            queue = [nodes[0]] if nodes[0] is not None else []",
	"            cursor = 1",
	"            while cursor < len(nodes) and queue:",
	"                node = queue.pop(0)",
	"                for side in (\"left\", \"right\"):",
	"                    if cursor >= len(nodes): break",
	"                    child = nodes[cursor]",
	"                    cursor += 1",
	"                    if child is None: continue",
	"                    setattr(node, side, child)",
	"                    if hasattr(child, \"parent\"): child.parent = node",
	"                    queue.append(child)",
	"        if not is_tree and isinstance(__runner_context, dict) and isinstance(__runner_context.get(\"random\"), list):",
	"            for index, raw in enumerate(__runner_context[\"random\"]):",
	"                if not isinstance(raw, int) or isinstance(raw, bool) or index >= len(nodes): continue",
	"                if 0 <= raw < len(nodes) and nodes[index] is not None and hasattr(nodes[index], \"random\"): nodes[index].random = nodes[raw]",
	"        if __runner_entrypoint == \"insert\" and nodes and nodes[-1] is not None and hasattr(nodes[-1], \"next\"): nodes[-1].next = nodes[0]",
	"        __runner_loop_at = __runner_context.get(\"loopAt\") if isinstance(__runner_context, dict) else None",
	"        if not is_tree and isinstance(__runner_loop_at, int) and not isinstance(__runner_loop_at, bool):",
	"            if nodes and 0 <= __runner_loop_at < len(nodes) and nodes[-1] is not None and hasattr(nodes[-1], \"next\"): nodes[-1].next = nodes[__runner_loop_at]",
	"        __runner_node_cache = nodes",
	"        return nodes[0] if nodes else None",
	"    if isinstance(value, dict):",
	"        try: return cls(**value)",
	"        except TypeError:",
	"            try: return cls(*value.values())",
	"            except TypeError: return value",
	"    if isinstance(value, list):",
	"        try: return cls(value)",
	"        except TypeError:",
	"            try: return cls(*value)",
	"            except TypeError: return value",
	"    try: return cls(value)",
	"    except TypeError: return value"
];
function buildPythonOperationsProgram(code, input, callables, slug) {
	const record = goInputRecord(input);
	const operations = synthesizedOps(slug, record) ?? (Array.isArray(record.ops) ? record.ops : Array.isArray(record.operations) ? record.operations : null);
	if (!operations?.length) return null;
	const byOwner = /* @__PURE__ */ new Map();
	callables.forEach((callable) => {
		if (!callable.owner) return;
		byOwner.set(callable.owner, [...byOwner.get(callable.owner) ?? [], callable]);
	});
	const operationName = (operation) => {
		if (Array.isArray(operation)) return String(operation[0] ?? "");
		if (operation != null && typeof operation === "object") {
			const item = operation;
			return String(item.kind ?? item.op ?? item.name ?? item.method ?? "");
		}
		return String(operation ?? "");
	};
	const aliases = {
		m: ["union", "merge"],
		q: [
			"size_of",
			"size",
			"find"
		],
		startswith: ["starts_with"]
	};
	const resolveMethod = (methods, wanted) => {
		if (!wanted) return void 0;
		const exact = methods.find((method) => normalizedOperationName(method.name) === wanted);
		if (exact) return exact;
		const alias = methods.find((method) => aliases[wanted]?.some((candidate) => normalizedOperationName(candidate) === normalizedOperationName(method.name)));
		if (alias) return alias;
		const prefixed = methods.filter((method) => !/^(?:sift|helper)/i.test(method.name) && normalizedOperationName(method.name).startsWith(wanted));
		return prefixed.length === 1 ? prefixed[0] : void 0;
	};
	const candidates = [...byOwner.entries()].map(([owner, methods]) => ({
		owner,
		methods,
		score: operations.filter((operation) => resolveMethod(methods, normalizedOperationName(operationName(operation))) !== void 0).length
	})).sort((a, b) => b.score - a.score)[0];
	if (!candidates || candidates.score === 0) return null;
	const classStart = code.search(new RegExp(`^class\\s+${candidates.owner}\\b`, "m"));
	const classTail = classStart >= 0 ? code.slice(classStart) : "";
	const nextTopLevel = classTail.slice(1).search(/^class\s+|^def\s+/m);
	const initSignatures = [...(nextTopLevel >= 0 ? classTail.slice(0, nextTopLevel + 1) : classTail).matchAll(/^([ \t]+)def\s+__init__\s*\(([\s\S]*?)\)\s*(?:->[^:\n]+)?\s*:/gm)];
	let outerInit;
	for (const match of initSignatures) if (!outerInit || match[1].length < outerInit[1].length) outerInit = match;
	const initParams = splitTopLevel(outerInit?.[2] ?? "").map((param) => param.split(/[:=]/, 1)[0]?.trim() ?? "").filter((param) => param && param !== "self" && param !== "cls");
	const initArgs = inputArgs(input, initParams);
	const lines = [
		"import json as __runner_json",
		...PYTHON_SERIALIZE_LINES,
		...PYTHON_VOID_SCAN_LINES,
		`__runner_context = __runner_json.loads(${JSON.stringify(JSON.stringify(input))})`,
		"__runner_entrypoint = \"\"",
		"__runner_node_cache = None",
		"__runner_tree_selector_by_index = False",
		...PYTHON_CONVERT_LINES,
		`__runner_returning = __runner_value_methods(__runner_json.loads(${JSON.stringify(JSON.stringify(code))}), ${JSON.stringify(candidates.owner)})`,
		`__runner_init_args = [__runner_convert(value, "", name) for value, name in zip(__runner_json.loads(${JSON.stringify(JSON.stringify(initArgs))}), ${JSON.stringify(initParams)})]`,
		`__runner_target = ${candidates.owner}(*__runner_init_args)`,
		"__runner_outputs = []"
	];
	operations.forEach((operation) => {
		const method = resolveMethod(candidates.methods, normalizedOperationName(operationName(operation)));
		if (!method) return;
		let args;
		if (Array.isArray(operation)) args = operation.slice(1);
		else if (operation != null && typeof operation === "object") args = inputArgs(operation, method.params);
		else args = [];
		const call = `__runner_target.${method.name}(*__runner_json.loads(${JSON.stringify(JSON.stringify(args))}))`;
		lines.push(`__runner_record(${JSON.stringify(method.name)}, ${call})`);
	});
	lines.push("print(__runner_output(__runner_outputs))");
	const harness = lines.join("\n");
	return {
		ok: true,
		program: {
			source: `${code.trim()}\n\n${harness}\n`,
			harness,
			stdin: "",
			entrypoint: `${candidates.owner} operations`
		}
	};
}
function buildPythonProgram(code, input, slug) {
	if (/^\s*if\s+__name__\s*==\s*['"]__main__['"]/m.test(code)) return {
		ok: true,
		program: {
			source: code,
			harness: "This solution already defines a __main__ entrypoint.",
			stdin: JSON.stringify(input),
			entrypoint: "__main__"
		}
	};
	const callables = scriptCallables(code, "python");
	const record = goInputRecord(input);
	const ioSolver = Array.isArray(record.ops) ? callables.find((candidate) => !candidate.owner && candidate.params.length === 2 && candidate.params[0]?.toLowerCase() === "r" && candidate.params[1]?.toLowerCase() === "w") : void 0;
	if (!ioSolver) {
		const operationsProgram = buildPythonOperationsProgram(code, input, callables, slug);
		if (operationsProgram) return operationsProgram;
	}
	const callable = ioSolver ?? bestCallable(callables, input, slug);
	if (!callable) return {
		ok: false,
		error: "No runnable Python function was found."
	};
	const deleteNodeByIndex = (slug === "prep-linked-lists-delete-node" || slug === "delete-node") && callable.params.length === 1 && Array.isArray(record.list);
	const treeSelectorByIndex = slug === "prep-trees-lowest-common-ancestor-of-a-binary-tree" || slug === "lowest-common-ancestor-of-a-binary-tree";
	const signature = new RegExp(`def\\s+${callable.name}\\s*\\(([\\s\\S]*?)\\)\\s*(?:->[^:]+)?\\s*:`).exec(code)?.[1];
	const defaults = signature ? splitTopLevel(signature).filter((param) => !/^\s*(?:self|cls)\b/.test(param)).map((param) => param.includes("=")) : callable.params.map(() => false);
	const args = inputArgs(input, callable.params).map((rawValue, index) => {
		const name = callable.params[index]?.toLowerCase() ?? "";
		const type = callable.paramTypes[index] ?? "";
		let value = rawValue;
		if (/^(?:n|num_courses)$/.test(name) && goRecordValue(record, callable.params[index] ?? "") === void 0) {
			const source = record.adj ?? record.matrix ?? record.grid;
			if (Array.isArray(source)) value = source.length;
		}
		if (/^(?:edges|roads|connections|prerequisites)$/.test(name) && Array.isArray(record.adj)) {
			const oneIndexed = runnerOneIndexedGraph(slug, callable.name);
			value = runnerAdjacencyEdges(record.adj, callable.params[index] ?? "", slug, oneIndexed ? 1 : 0);
		}
		if (name === "start" && runnerOneIndexedGraph(slug, callable.name)) value = Number(record.start) + 1;
		if (name === "queries" && record.src !== void 0 && record.dst !== void 0) value = [[record.src, record.dst]];
		if (name === "prefix" && Array.isArray(record.matrix)) {
			const matrix = record.matrix;
			const width = Array.isArray(matrix[0]) ? matrix[0].length : 0;
			const prefix = Array.from({ length: matrix.length + 1 }, () => Array.from({ length: width + 1 }, () => 0));
			matrix.forEach((row, rowIndex) => row.forEach((entry, columnIndex) => {
				prefix[rowIndex + 1][columnIndex + 1] = Number(entry) + prefix[rowIndex][columnIndex + 1] + prefix[rowIndex + 1][columnIndex] - prefix[rowIndex][columnIndex];
			}));
			value = prefix;
		}
		if (/WEdge/.test(type) && Array.isArray(record.edges)) value = goWeightedAdjacency(record);
		if (record.points && Array.isArray(record.points) && /^p\d+$/.test(name)) {
			const point = record.points[Number(name.slice(1)) - 1];
			value = point != null && typeof point === "object" && !Array.isArray(point) ? Object.values(point) : point;
		}
		if (record.intervals && name === "a") value = record.intervals.map((interval) => Array.isArray(interval) ? interval[0] : interval);
		if (record.intervals && name === "key" && value === void 0) {
			const first = record.intervals[0];
			value = Array.isArray(first) ? first[1] : 0;
		}
		if (/^(?:dict_map|dictionary|mapping)$/.test(name) && value === void 0) value = Object.fromEntries(Array.from({ length: 26 }, (_, item) => [String(item + 1), String.fromCharCode(97 + item)]));
		if (slug?.endsWith("subset-component") && Array.isArray(record.adj) && value === record.adj) value = record.adj.map((neighbors, node) => {
			return [node, ...Array.isArray(neighbors) ? neighbors.map(Number) : []].reduce((mask, bit) => mask + (bit >= 0 && bit < 52 ? 2 ** bit : 0), 0);
		});
		if (/^(?:input_map|mapping)$/.test(name) && Array.isArray(record.pairs)) value = Object.fromEntries(record.pairs.filter(Array.isArray).map((pair) => [String(pair[0]), pair[1]]));
		if (/^(?:List|list)\[(?:List|list|Tuple|tuple)\b/.test(type) && Array.isArray(value)) value = value.map((item) => item != null && typeof item === "object" && !Array.isArray(item) ? Object.values(item) : item);
		if (/^(?:Tuple|tuple)\b/.test(type) && value != null && typeof value === "object" && !Array.isArray(value)) value = Object.values(value);
		return value;
	});
	while (args.length > 0 && args[args.length - 1] === void 0 && defaults[args.length - 1]) args.pop();
	const argumentTypes = callable.paramTypes.slice(0, args.length);
	const argumentNames = callable.params.slice(0, args.length);
	const pythonCallable = callable;
	let target = pythonCallable.owner ? `${pythonCallable.owner}().${pythonCallable.name}` : pythonCallable.name;
	if (pythonCallable.owner === "BSTIterator" && Array.isArray(record.tree)) target = `BSTIterator(__runner_convert(__runner_context["tree"], "TreeNode", "root")).${pythonCallable.name}`;
	const ioOperations = callable.params.length === 2 && callable.params[0]?.toLowerCase() === "r" && callable.params[1]?.toLowerCase() === "w" && Array.isArray(record.ops);
	const sharedSuffix = !ioOperations && callable.params.length >= 2 && Array.isArray(record.prefixA) && Array.isArray(record.prefixB) && Array.isArray(record.shared);
	const ioPayload = ioOperations ? ioSolverPayload(record) : "";
	const fileShape = !/\bopen\s*\(|(?<![\w.])os\s*\.|\bpathlib\b|\bPath\s*\(/.test(code) ? null : typeof record.text === "string" || typeof record.content === "string" ? "single" : Array.isArray(record.entries) && record.entries.length > 0 ? "entries" : record.root != null && typeof record.root === "object" && !Array.isArray(record.root) && Array.isArray(record.root.children) ? "tree" : null;
	const fileRoot = fileShape === "single" ? "__runner_input.txt" : fileShape === "entries" ? String(record.entries[0] != null ? record.entries[0]?.path ?? "" : "").split("/")[0] ?? "" : fileShape === "tree" ? String(record.root.name ?? "") : "";
	const fileIteratorCallable = fileShape === "single" ? callables.find((candidate) => candidate.owner && normalizedOperationName(candidate.name) === "hasnext") : void 0;
	const FILE_SETUP_LINES = fileShape === null ? [] : [
		"import os as __runner_fs",
		...fileShape === "single" ? ["with open(\"__runner_input.txt\", \"w\") as __runner_file: __runner_file.write(str(__runner_context.get(\"text\", __runner_context.get(\"content\", \"\"))))"] : [],
		...fileShape === "entries" ? [
			"for __runner_entry in __runner_context.get(\"entries\", []):",
			"    if __runner_entry.get(\"isDir\"): __runner_fs.makedirs(__runner_entry[\"path\"], exist_ok=True)",
			"    else:",
			"        __runner_parent = __runner_fs.path.dirname(__runner_entry[\"path\"])",
			"        if __runner_parent: __runner_fs.makedirs(__runner_parent, exist_ok=True)",
			"        with open(__runner_entry[\"path\"], \"wb\") as __runner_file: __runner_file.truncate(int(__runner_entry.get(\"size\", 0)))"
		] : [],
		...fileShape === "tree" ? [
			"def __runner_make_tree(node, base):",
			"    path = (base + \"/\" + str(node[\"name\"])) if base else str(node[\"name\"])",
			"    __runner_fs.makedirs(path, exist_ok=True)",
			"    for file_name in node.get(\"files\", []):",
			"        with open(path + \"/\" + str(file_name), \"w\") as handle: handle.write(\"x\")",
			"    for child in node.get(\"children\", []): __runner_make_tree(child, path)",
			"__runner_make_tree(__runner_context[\"root\"], \"\")"
		] : []
	];
	const read4Callable = slug?.includes("read4") && Array.isArray(record.chunks) && Array.isArray(record.reads) ? callables.find((candidate) => candidate.owner && normalizedOperationName(candidate.name) === "read") : void 0;
	const pairCallable = !ioOperations && Array.isArray(record.nums1) && Array.isArray(record.nums2) ? callables.find((candidate) => candidate.owner && candidate.params.length === 1 && candidate.name !== "__init__") : void 0;
	const harness = [
		"import json as __runner_json",
		"import io as __runner_io",
		...PYTHON_SERIALIZE_LINES,
		`__runner_context = __runner_json.loads(${JSON.stringify(JSON.stringify(input))})`,
		`__runner_entrypoint = ${JSON.stringify(callable.name)}`,
		"__runner_node_cache = None",
		`__runner_tree_selector_by_index = ${treeSelectorByIndex ? "True" : "False"}`,
		`__runner_args = __runner_json.loads(${JSON.stringify(JSON.stringify(args))})`,
		...PYTHON_CONVERT_LINES,
		...FILE_SETUP_LINES,
		...read4Callable ? [
			"__runner_read4_data = \"\".join(str(chunk) for chunk in __runner_context[\"chunks\"])",
			"__runner_read4_pos = [0]",
			"def __runner_read4(block):",
			"    start = __runner_read4_pos[0]",
			"    limit = min(4, len(block), len(__runner_read4_data) - start)",
			"    for index in range(limit): block[index] = __runner_read4_data[start + index]",
			"    __runner_read4_pos[0] = start + limit",
			"    return limit",
			`__runner_reader = ${read4Callable.owner}(__runner_read4)`,
			"__runner_values = []"
		] : [],
		...pairCallable && !read4Callable ? [`__runner_values = [${pairCallable.owner}(__runner_context["nums2"])]`] : [],
		...sharedSuffix && !pairCallable ? [
			"__runner_chain_cls = next((globals()[name] for name in (\"ListNode\", \"Node\") if name in globals()), None)",
			"def __runner_build_chain(values, tail=None):",
			"    head = tail",
			"    for value in reversed(values):",
			"        node = __runner_chain_cls(value)",
			"        node.next = head",
			"        head = node",
			"    return head",
			"__runner_shared_tail = __runner_build_chain(__runner_context[\"shared\"])",
			"__runner_values = [__runner_build_chain(__runner_context[\"prefixA\"], __runner_shared_tail), __runner_build_chain(__runner_context[\"prefixB\"], __runner_shared_tail)]"
		] : pairCallable || read4Callable ? [] : [ioOperations ? `__runner_values = [__runner_io.StringIO(${JSON.stringify(ioPayload)}), __runner_io.StringIO()]` : fileShape && !fileIteratorCallable && callable.params.length === 1 ? `__runner_values = [${JSON.stringify(fileRoot)}]` : `__runner_values = [__runner_convert(value, hint, name) for value, hint, name in zip(__runner_args, ${JSON.stringify(argumentTypes)}, ${JSON.stringify(argumentNames)})]`],
		...deleteNodeByIndex ? [
			"__runner_delete_root = __runner_values[0]",
			"__runner_delete_target = __runner_delete_root",
			"__runner_delete_index = __runner_context.get(\"target\")",
			"if not isinstance(__runner_delete_index, int) or isinstance(__runner_delete_index, bool) or __runner_delete_index < 0: raise ValueError(\"delete-node target must be a non-negative index\")",
			"for _ in range(__runner_delete_index):",
			"    if __runner_delete_target is None: raise ValueError(\"delete-node target is out of bounds\")",
			"    __runner_delete_target = __runner_delete_target.next",
			"if __runner_delete_target is None or getattr(__runner_delete_target, \"next\", None) is None: raise ValueError(\"delete-node target must reference a non-tail node\")",
			"__runner_values[0] = __runner_delete_target"
		] : [],
		...read4Callable ? [
			"__runner_read_outs = []",
			"for __runner_read_n in __runner_context[\"reads\"]:",
			"    __runner_block = [\"\"] * __runner_read_n",
			`    __runner_got = __runner_reader.${read4Callable.name}(__runner_block, __runner_read_n)`,
			"    __runner_read_outs.append([__runner_got, \"\".join(str(ch) for ch in __runner_block[:__runner_got])])",
			"__runner_result = __runner_read_outs"
		] : fileIteratorCallable ? [
			`__runner_file_iter = ${fileIteratorCallable.owner}(${JSON.stringify(fileRoot)})`,
			"__runner_iter_outs = []",
			`while __runner_file_iter.${fileIteratorCallable.name}(): __runner_iter_outs.append(__runner_file_iter.${callables.find((candidate) => candidate.owner === fileIteratorCallable.owner && normalizedOperationName(candidate.name) === "next")?.name ?? "next"}())`,
			"__runner_result = __runner_iter_outs"
		] : [`__runner_result = ${pairCallable ? `${pairCallable.owner}(__runner_context["nums1"]).${pairCallable.name}` : target}(*__runner_values)`],
		"def __runner_entry_is_void():",
		"    try:",
		"        import ast",
		"        def returns_value(node):",
		"            for child in ast.iter_child_nodes(node):",
		"                if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)): continue",
		"                if isinstance(child, ast.Return) and child.value is not None and not (isinstance(child.value, ast.Constant) and child.value.value is None): return True",
		"                if returns_value(child): return True",
		"            return False",
		`        for node in ast.walk(ast.parse(__runner_json.loads(${JSON.stringify(JSON.stringify(code))}))):`,
		"            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name == __runner_entrypoint:",
		"                return not returns_value(node)",
		"    except Exception:",
		"        return True",
		"    return True",
		ioOperations ? "__runner_result = __runner_values[1].getvalue() if __runner_result is None else __runner_result" : "if __runner_result is None and __runner_entry_is_void(): __runner_result = __runner_values[0] if len(__runner_values) == 1 else __runner_values",
		...deleteNodeByIndex ? ["if __runner_entry_is_void(): __runner_result = __runner_delete_root"] : [],
		"__runner_stream = __runner_context.get(\"stream\", __runner_context.get(\"nums\")) if isinstance(__runner_context, dict) else None",
		"if callable(__runner_result) and not isinstance(__runner_result, type) and isinstance(__runner_stream, list): __runner_result = [__runner_result(item) for item in __runner_stream]",
		"if hasattr(__runner_result, \"evaluate\") and callable(getattr(__runner_result, \"evaluate\", None)): __runner_result = __runner_result.evaluate()",
		"if isinstance(__runner_result, __RunnerRobot): __runner_result = __runner_result.room",
		"if isinstance(__runner_result, list): __runner_result = [item.room if isinstance(item, __RunnerRobot) else item for item in __runner_result]",
		...fileShape === "single" && !fileIteratorCallable ? [`if __runner_result is None or __runner_result == ${JSON.stringify(fileRoot)} or __runner_result == [${JSON.stringify(fileRoot)}]:`, `    with open(${JSON.stringify(fileRoot)}) as __runner_file: __runner_result = __runner_file.read()`] : [],
		...fileShape === "tree" || fileShape === "entries" ? [
			"def __runner_list_tree(root):",
			"    out = []",
			"    def walk(base):",
			"        try: names = sorted(__runner_fs.listdir(base))",
			"        except OSError: return",
			"        for entry_name in names:",
			"            path = base + \"/\" + entry_name",
			"            if __runner_fs.path.isdir(path):",
			"                out.append(path + \"/\")",
			"                walk(path)",
			"            else: out.append(path)",
			"    if __runner_fs.path.isdir(root): walk(root)",
			"    return out",
			`if __runner_result is None or __runner_result == ${JSON.stringify(fileRoot)} or __runner_result == [${JSON.stringify(fileRoot)}]: __runner_result = __runner_list_tree(${JSON.stringify(fileRoot)})`
		] : [],
		"print(__runner_output(__runner_result))"
	].join("\n");
	const support = [];
	if (/\bpartition\s*\(/.test(code) && !/def\s+partition\b/.test(code)) support.push("def partition(nums, lo, hi):", "    pivot = nums[hi]; index = lo", "    for cursor in range(lo, hi):", "        if nums[cursor] <= pivot: nums[index], nums[cursor] = nums[cursor], nums[index]; index += 1", "    nums[index], nums[hi] = nums[hi], nums[index]; return index");
	if (/\bbuild_max_heap\s*\(/.test(code) && !/def\s+build_max_heap\b/.test(code)) support.push("def sift_down(nums, root, size):", "    while True:", "        largest = root; left = root * 2 + 1; right = left + 1", "        if left < size and nums[left] > nums[largest]: largest = left", "        if right < size and nums[right] > nums[largest]: largest = right", "        if largest == root: return", "        nums[root], nums[largest] = nums[largest], nums[root]; root = largest", "def build_max_heap(nums):", "    for index in range(len(nums) // 2 - 1, -1, -1): sift_down(nums, index, len(nums))");
	return {
		ok: true,
		program: {
			source: `${code.trim()}\n\n${support.join("\n")}\n\n${harness}\n`,
			harness,
			stdin: "",
			entrypoint: pythonCallable.owner ? `${pythonCallable.owner}.${pythonCallable.name}` : pythonCallable.name
		}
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
function sharedSourceParts(sources) {
	const [first = ""] = sources;
	const shortest = Math.min(...sources.map((source) => source.length));
	let head = 0;
	while (head < shortest && sources.every((source) => source[head] === first[head])) head += 1;
	if (head > 0 && /[\uD800-\uDBFF]/.test(first[head - 1] ?? "")) head -= 1;
	let tail = 0;
	while (tail < shortest - head && sources.every((source) => source[source.length - 1 - tail] === first[first.length - 1 - tail])) tail += 1;
	if (tail > 0 && /[\uDC00-\uDFFF]/.test(first[first.length - tail] ?? "")) tail -= 1;
	return {
		head: first.slice(0, head),
		tail: tail > 0 ? first.slice(first.length - tail) : "",
		middles: sources.map((source) => source.slice(head, source.length - tail))
	};
}
function buildPythonSuiteProgram(code, inputs, slug) {
	const sources = [];
	for (const input of inputs) {
		const built = buildPythonProgram(code, input, slug);
		if (!built.ok) return built;
		if (built.program.stdin !== "") return {
			ok: false,
			error: "This solution defines its own __main__ entrypoint, so cases run one by one."
		};
		sources.push(built.program.source);
	}
	const begin = `${JSON.stringify(SUITE_MARKER_OPEN)} + str(__runner_index) + ${JSON.stringify(SUITE_MARKER_BEGIN_CLOSE)}`;
	const end = `${JSON.stringify(SUITE_MARKER_OPEN)} + str(__runner_index) + ${JSON.stringify(SUITE_MARKER_END_CLOSE)}`;
	const err = `${JSON.stringify(SUITE_MARKER_OPEN)} + str(__runner_index) + ${JSON.stringify(SUITE_MARKER_ERROR_CLOSE)}`;
	const harness = [
		"import json as __runner_json",
		"import os as __runner_os",
		"import shutil as __runner_shutil",
		"import sys as __runner_sys",
		"import tempfile as __runner_tempfile",
		"import traceback as __runner_traceback",
		`__runner_suite = __runner_json.loads(${JSON.stringify(JSON.stringify(sharedSourceParts(sources)))})`,
		"__runner_suite_sources = [__runner_suite[\"head\"] + __runner_middle + __runner_suite[\"tail\"] for __runner_middle in __runner_suite[\"middles\"]]",
		"__runner_original_cwd = __runner_os.getcwd()",
		"for __runner_index, __runner_source in enumerate(__runner_suite_sources):",
		`    print(${begin}, flush=True)`,
		"    __runner_case_cwd = __runner_tempfile.mkdtemp(prefix=\"linear-learn-suite-\")",
		"    __runner_crashed = False",
		"    try:",
		"        __runner_os.chdir(__runner_case_cwd)",
		"        exec(compile(__runner_source, \"<runner case %d>\" % __runner_index, \"exec\"), {\"__name__\": \"__runner_suite\"})",
		"    except SystemExit as __runner_exit:",
		"        if __runner_exit.code not in (None, 0):",
		"            __runner_crashed = True",
		"            __runner_traceback.print_exc(file=__runner_sys.stdout)",
		"    except BaseException:",
		"        __runner_crashed = True",
		"        __runner_traceback.print_exc(file=__runner_sys.stdout)",
		"    finally:",
		"        __runner_os.chdir(__runner_original_cwd)",
		"        __runner_shutil.rmtree(__runner_case_cwd, ignore_errors=True)",
		`    print((${err} if __runner_crashed else ${end}), flush=True)`
	].join("\n");
	return {
		ok: true,
		program: {
			source: `${harness}\n`,
			harness,
			stdin: "",
			entrypoint: `suite of ${countLabel(inputs.length, "case")}`
		}
	};
}
// src/lib/editor/languageAliases.ts
/**
* The ONE alias table for language ids, deliberately free of CodeMirror imports.
*
* This lived in `languageExtension.ts` next to the CodeMirror language loaders.
* Read-only consumers that only need to resolve an alias — Shiki snippet highlighting,
* and `HighlightedCode` through it — must not pull those packs. Keep this module
* dependency-free so it stays cheap to import: `@/lib/run/runnerTypes` and
* `@/lib/programmingLanguage` both sit near the boot graph and now import it.
*
* WHY ONE TABLE. Three normalizers used to carry their own hand-copied alias list
* and drift apart, and the drift was silent: `golang` was missing from the editor's
* copy, so DB content tagged `golang` ran as Go in the sandbox while the editor fell
* through to plain text — no syntax highlighting, no Go grammar, 2-space indent
* instead of tabs. `jsx`/`tsx` were missing from the runner's copy the same way.
* `languageAliases.test.ts` is the gate that replaced the "keep these in sync"
* comment; it walks this table and asserts all three normalizers agree.
*/
/**
* Alias -> canonical language id. Values must themselves be canonical: an alias
* that resolves to another alias would need a second pass that no normalizer makes.
*/
var LANGUAGE_ALIASES = {
	golang: "go",
	node: "javascript",
	jsx: "javascript",
	js: "javascript",
	tsx: "typescript",
	ts: "typescript",
	python3: "python",
	py: "python"
};
// src/lib/run/runnerTypes.ts
/**
* Canonical lowercase language id, resolving common aliases (py → python, ts → typescript…).
*
* Open by design: the accept-set lives in `runEngineFor`, so an unknown id passes
* through unchanged and simply has no engine. That is why this can share
* LANGUAGE_ALIASES with the closed enum in `@/lib/programmingLanguage` without
* widening it.
*/
function normalizeRunLang(lang) {
	const lowered = (lang ?? "").trim().toLowerCase();
	return LANGUAGE_ALIASES[lowered] ?? lowered;
}
// src/lib/run/runnerHarness.ts
/**
* Public entry point for building a runnable program from learner code.
*
* The per-language builders live in ./harness; this module owns only the input
* parsing/formatting helpers and the language dispatch.
*/
/**
* Build ONE program that executes every suite case (inputs baked in as
* literals, stdin unused), printing marker lines around each case's stdout so
* output can be re-attributed per case. Callers must fall back to per-case
* builds when this returns ok: false or when the markers do not parse.
*/
function buildRunnableSuiteProgram(code, lang, inputs, slug) {
	if (inputs.length === 0) return {
		ok: false,
		error: "The suite has no runnable cases."
	};
	const normalized = normalizeRunLang(lang);
	if (normalized === "go") return buildGoSuiteProgram(code, inputs, slug);
	if (normalized === "python") return buildPythonSuiteProgram(code, inputs, slug);
	if (normalized === "java") return buildJavaSuiteProgram(code, inputs, slug);
	if (normalized === "javascript" || normalized === "typescript") return buildScriptSuiteProgram(code, inputs, normalized, slug);
	return {
		ok: false,
		error: `Automatic test harnesses are not available for ${normalized || lang}.`
	};
}
// src/lib/run/runnerOutputMatch.ts
function runnerValueKey(value) {
	if (Array.isArray(value)) return `[${value.map(runnerValueKey).join(",")}]`;
	if (value !== null && typeof value === "object") return `{${Object.entries(value).sort(([left], [right]) => ordinalCompare(left, right)).map(([key, entry]) => `${JSON.stringify(key)}:${runnerValueKey(entry)}`).join(",")}}`;
	return JSON.stringify(value);
}
/**
* `normalize: 'sort-inner'` canonicalization: sort each top-level array element
* that is itself an array (one level deep, canonical-key order). Exported for the
* runner-case generator so the embedded `expected` is stored pre-normalized.
*/
function sortInnerArrays(value) {
	if (!Array.isArray(value)) return value;
	return value.map(sortIfArray);
}
function sortIfArray(element) {
	if (!Array.isArray(element)) return element;
	return element.map((value) => ({
		value,
		key: runnerValueKey(value)
	})).sort((left, right) => ordinalCompare(left.key, right.key)).map(({ value }) => value);
}
/**
* Code-unit comparison, NOT localeCompare: ICU collation treats some characters
* as ignorable, so two distinct keys can compare equal and a correct answer
* would canonicalize order-dependently — i.e. get marked wrong.
*/
function ordinalCompare(left, right) {
	return left < right ? -1 : left > right ? 1 : 0;
}
function parseRunnerOutput(actual) {
	const trimmed = actual.replace(/\r\n/g, "\n").trim();
	try {
		return {
			parsed: true,
			value: JSON.parse(trimmed)
		};
	} catch {
		const lines = trimmed.split("\n");
		for (let index = lines.length - 1; index >= 0; index -= 1) {
			const line = lines[index]?.trim() ?? "";
			if (!line) continue;
			try {
				return {
					parsed: true,
					value: JSON.parse(line)
				};
			} catch {
				continue;
			}
		}
		return {
			parsed: false,
			value: trimmed
		};
	}
}
var expectedCanonicalForms = /* @__PURE__ */ new WeakMap();
function expectedCanonicalForm(comparator, build) {
	const cached = expectedCanonicalForms.get(comparator);
	if (cached && cached.expected === comparator.expected && cached.normalize === comparator.normalize) return cached.form;
	const form = build();
	expectedCanonicalForms.set(comparator, {
		expected: comparator.expected,
		normalize: comparator.normalize,
		form
	});
	return form;
}
function exactRunnerOutputMatches(actual, expected) {
	const parsed = parseRunnerOutput(actual);
	return parsed.parsed ? runnerValueKey(parsed.value) === runnerValueKey(expected) : typeof expected === "string" && parsed.value === expected;
}
function topologicalRunnerOutputMatches(actual, nodeCount, edges) {
	const parsed = parseRunnerOutput(actual);
	if (!parsed.parsed || !Array.isArray(parsed.value) || !Number.isSafeInteger(nodeCount) || nodeCount < 0 || parsed.value.length !== nodeCount) return false;
	const positions = /* @__PURE__ */ new Map();
	for (const [index, value] of parsed.value.entries()) {
		if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value >= nodeCount || positions.has(value)) return false;
		positions.set(value, index);
	}
	return edges.every(([before, after]) => Number.isSafeInteger(before) && Number.isSafeInteger(after) && before >= 0 && after >= 0 && before < nodeCount && after < nodeCount && positions.get(before) < positions.get(after));
}
/** Evaluate output only against an authored, build-validated comparator policy. */
function runnerCaseOutputMatches(actual, runnerCase) {
	const comparator = runnerCase.comparator;
	switch (comparator.kind) {
		case "exact": {
			if (comparator.normalize !== "sort-inner") return exactRunnerOutputMatches(actual, comparator.expected);
			const parsed = parseRunnerOutput(actual);
			if (!parsed.parsed) return false;
			return runnerValueKey(sortInnerArrays(parsed.value)) === expectedCanonicalForm(comparator, () => runnerValueKey(sortInnerArrays(comparator.expected)));
		}
		case "unordered": {
			const parsed = parseRunnerOutput(actual);
			if (!parsed.parsed || !Array.isArray(parsed.value)) return false;
			const canonical = comparator.normalize === "sort-inner" ? (element) => runnerValueKey(sortIfArray(element)) : runnerValueKey;
			const actualItems = parsed.value.map(canonical).sort();
			const expectedItems = expectedCanonicalForm(comparator, () => comparator.expected.map(canonical).sort());
			return actualItems.length === expectedItems.length && actualItems.every((value, index) => value === expectedItems[index]);
		}
		case "one-of": return comparator.options.some((option) => exactRunnerOutputMatches(actual, option));
		case "topological": return topologicalRunnerOutputMatches(actual, comparator.nodeCount, comparator.edges);
		case "predicate": {
			const parsed = parseRunnerOutput(actual);
			if (comparator.predicate === "truthy") return parsed.parsed && parsed.value === true;
			if (comparator.predicate === "falsy") return parsed.parsed && parsed.value === false;
			if (comparator.predicate === "any-json") return parsed.parsed;
			if (!parsed.parsed) return parsed.value.length > 0;
			if (typeof parsed.value === "string" || Array.isArray(parsed.value)) return parsed.value.length > 0;
			return parsed.value !== null && typeof parsed.value === "object" && Object.keys(parsed.value).length > 0;
		}
	}
}
export { buildRunnableSuiteProgram, runnerCaseOutputMatches, splitSuiteOutcomes, splitSuiteStdout };
