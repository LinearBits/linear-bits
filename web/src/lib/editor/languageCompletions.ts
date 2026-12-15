import {
  acceptCompletion,
  autocompletion,
  completeAnyWord,
  completeFromList,
  completionStatus,
  snippetCompletion,
  startCompletion,
  type Completion,
  type CompletionContext,
  type CompletionSource,
} from '@codemirror/autocomplete';
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import type { SyntaxNode } from '@lezer/common';
import { EditorState, Prec, type Extension } from '@codemirror/state';
import { EditorView, keymap, tooltips } from '@codemirror/view';
import { normalizeEditorLanguage } from './languageAliases';
import { solutionAutocompleteExtensions } from './solutionAutocomplete';

/** Syntax nodes where an empty caret should still offer completions. */
const LIST_COMPLETION_NODES = new Set([
  'Parameters',
  'Parameter',
  'Arguments',
  'TypeArgs',
  'TypeParams',
  'SpecList',
]);

/** Syntax nodes where automatic typing completions should stay quiet. */
const COMMENT_OR_STRING_NODES = new Set([
  'String',
  'RawString',
  'InterpretedString',
  'FormatString',
  'ContinuedString',
  'StringLiteral',
  'TextBlock',
  'CharacterLiteral',
  'RuneLiteral',
  'Rune',
  'LineComment',
  'BlockComment',
  'Comment',
]);

const JAVA_KEYWORDS = [
  'abstract',
  'assert',
  'boolean',
  'break',
  'byte',
  'case',
  'catch',
  'char',
  'class',
  'const',
  'continue',
  'default',
  'do',
  'double',
  'else',
  'enum',
  'extends',
  'final',
  'finally',
  'float',
  'for',
  'if',
  'implements',
  'import',
  'instanceof',
  'int',
  'interface',
  'long',
  'new',
  'private',
  'protected',
  'public',
  'return',
  'short',
  'static',
  'super',
  'switch',
  'this',
  'throw',
  'throws',
  'try',
  'void',
  'while',
] as const;

const JAVA_TYPES = [
  'String',
  'StringBuilder',
  'Integer',
  'Long',
  'Double',
  'Boolean',
  'Character',
  'Object',
  'Math',
  'Arrays',
  'Collections',
  'System',
  'List',
  'ArrayList',
  'LinkedList',
  'Map',
  'HashMap',
  'TreeMap',
  'LinkedHashMap',
  'Set',
  'HashSet',
  'TreeSet',
  'Queue',
  'Deque',
  'ArrayDeque',
  'PriorityQueue',
  'Stack',
  'Comparator',
] as const;

const JAVA_DOT_COMPLETIONS: readonly Completion[] = [
  { label: 'length', type: 'property', detail: 'array.length / String.length()' },
  { label: 'size', type: 'method', detail: 'Collection.size() -> int' },
  { label: 'isEmpty', type: 'method', detail: 'Collection.isEmpty() -> boolean' },
  { label: 'get', type: 'method', detail: 'List.get(i) / Map.get(k)' },
  { label: 'set', type: 'method', detail: 'List.set(i, val)' },
  { label: 'getOrDefault', type: 'method', detail: 'Map.getOrDefault(k, default)' },
  { label: 'put', type: 'method', detail: 'Map.put(k, v)' },
  { label: 'putIfAbsent', type: 'method', detail: 'Map.putIfAbsent(k, v)' },
  { label: 'computeIfAbsent', type: 'method', detail: 'Map.computeIfAbsent(k, fn)' },
  { label: 'merge', type: 'method', detail: 'Map.merge(k, v, remappingFn)' },
  { label: 'containsKey', type: 'method', detail: 'Map.containsKey(k) -> boolean' },
  { label: 'containsValue', type: 'method', detail: 'Map.containsValue(v) -> boolean' },
  { label: 'contains', type: 'method', detail: 'Set/List.contains(x) -> boolean' },
  { label: 'add', type: 'method', detail: 'Collection.add(x)' },
  { label: 'addAll', type: 'method', detail: 'Collection.addAll(c)' },
  { label: 'remove', type: 'method', detail: 'Collection.remove(x)' },
  { label: 'clear', type: 'method', detail: 'Collection.clear()' },
  { label: 'keySet', type: 'method', detail: 'Map.keySet() -> Set<K>' },
  { label: 'values', type: 'method', detail: 'Map.values() -> Collection<V>' },
  { label: 'entrySet', type: 'method', detail: 'Map.entrySet() -> Set<Entry<K,V>>' },
  { label: 'getKey', type: 'method', detail: 'Entry.getKey() -> K' },
  { label: 'getValue', type: 'method', detail: 'Entry.getValue() -> V' },
  { label: 'offer', type: 'method', detail: 'Queue.offer(x)' },
  { label: 'poll', type: 'method', detail: 'Queue.poll() -> E' },
  { label: 'peek', type: 'method', detail: 'Queue.peek() -> E' },
  { label: 'push', type: 'method', detail: 'Deque.push(x)' },
  { label: 'pop', type: 'method', detail: 'Deque.pop() -> E' },
  { label: 'addFirst', type: 'method', detail: 'Deque.addFirst(x)' },
  { label: 'addLast', type: 'method', detail: 'Deque.addLast(x)' },
  { label: 'pollFirst', type: 'method', detail: 'Deque.pollFirst() -> E' },
  { label: 'pollLast', type: 'method', detail: 'Deque.pollLast() -> E' },
  { label: 'peekFirst', type: 'method', detail: 'Deque.peekFirst() -> E' },
  { label: 'peekLast', type: 'method', detail: 'Deque.peekLast() -> E' },
  { label: 'charAt', type: 'method', detail: 'String.charAt(i) -> char' },
  { label: 'toCharArray', type: 'method', detail: 'String.toCharArray() -> char[]' },
  { label: 'substring', type: 'method', detail: 'String.substring(start, end)' },
  { label: 'indexOf', type: 'method', detail: 'String/List.indexOf(x) -> int' },
  { label: 'split', type: 'method', detail: 'String.split(regex) -> String[]' },
  { label: 'trim', type: 'method', detail: 'String.trim() -> String' },
  { label: 'toLowerCase', type: 'method', detail: 'String.toLowerCase()' },
  { label: 'toUpperCase', type: 'method', detail: 'String.toUpperCase()' },
  { label: 'startsWith', type: 'method', detail: 'String.startsWith(prefix)' },
  { label: 'endsWith', type: 'method', detail: 'String.endsWith(suffix)' },
  { label: 'valueOf', type: 'method', detail: 'String.valueOf(x)' },
  { label: 'append', type: 'method', detail: 'StringBuilder.append(x)' },
  { label: 'deleteCharAt', type: 'method', detail: 'StringBuilder.deleteCharAt(i)' },
  { label: 'reverse', type: 'method', detail: 'StringBuilder / Collections.reverse' },
  { label: 'toString', type: 'method', detail: 'Object.toString() -> String' },
  { label: 'equals', type: 'method', detail: 'Object.equals(other) -> boolean' },
  { label: 'compare', type: 'method', detail: 'Integer.compare(a, b)' },
  { label: 'sort', type: 'method', detail: 'Arrays.sort / Collections.sort' },
  { label: 'binarySearch', type: 'method', detail: 'Arrays.binarySearch(a, key)' },
  { label: 'fill', type: 'method', detail: 'Arrays.fill(a, val)' },
  { label: 'copyOf', type: 'method', detail: 'Arrays.copyOf(a, len)' },
  { label: 'copyOfRange', type: 'method', detail: 'Arrays.copyOfRange(a, from, to)' },
  { label: 'asList', type: 'method', detail: 'Arrays.asList(...)' },
  { label: 'max', type: 'method', detail: 'Math.max(a, b)' },
  { label: 'min', type: 'method', detail: 'Math.min(a, b)' },
  { label: 'abs', type: 'method', detail: 'Math.abs(x)' },
  { label: 'sqrt', type: 'method', detail: 'Math.sqrt(x)' },
  { label: 'pow', type: 'method', detail: 'Math.pow(a, b)' },
  { label: 'parseInt', type: 'method', detail: 'Integer.parseInt(s)' },
  { label: 'isLetterOrDigit', type: 'method', detail: 'Character.isLetterOrDigit(c)' },
  { label: 'isDigit', type: 'method', detail: 'Character.isDigit(c)' },
  { label: 'MAX_VALUE', type: 'constant', detail: 'Integer.MAX_VALUE' },
  { label: 'MIN_VALUE', type: 'constant', detail: 'Integer.MIN_VALUE' },
];

const JAVA_SNIPPETS: Completion[] = [
  snippetCompletion('public class ${Name} {\n\t${}\n}', {
    label: 'class',
    detail: 'public class',
    type: 'keyword',
  }),
  snippetCompletion('public static void main(String[] args) {\n\t${}\n}', {
    label: 'main',
    detail: 'main method',
    type: 'keyword',
  }),
  snippetCompletion('for (int ${i} = 0; ${i} < ${n}; ${i}++) {\n\t${}\n}', {
    label: 'for',
    detail: 'for loop',
    type: 'keyword',
  }),
  snippetCompletion('for (${Type} ${item} : ${items}) {\n\t${}\n}', {
    label: 'for-each',
    detail: 'enhanced for',
    type: 'keyword',
  }),
  snippetCompletion('if (${condition}) {\n\t${}\n}', {
    label: 'if',
    detail: 'if block',
    type: 'keyword',
  }),
  snippetCompletion('while (${condition}) {\n\t${}\n}', {
    label: 'while',
    detail: 'while loop',
    type: 'keyword',
  }),
  snippetCompletion('try {\n\t${}\n} catch (${Exception} ${e}) {\n\t${}\n}', {
    label: 'try',
    detail: 'try/catch',
    type: 'keyword',
  }),
];

const PYTHON_KEYWORDS = [
  'and',
  'as',
  'assert',
  'break',
  'class',
  'continue',
  'def',
  'del',
  'elif',
  'else',
  'except',
  'False',
  'finally',
  'for',
  'from',
  'global',
  'if',
  'import',
  'in',
  'is',
  'lambda',
  'None',
  'nonlocal',
  'not',
  'or',
  'pass',
  'raise',
  'return',
  'True',
  'try',
  'while',
  'with',
  'yield',
] as const;

const PYTHON_BUILTINS: readonly Completion[] = [
  { label: 'len', type: 'function', detail: 'len(s) -> int' },
  { label: 'range', type: 'function', detail: 'range(start, stop, step)' },
  { label: 'enumerate', type: 'function', detail: 'enumerate(iterable, start=0)' },
  { label: 'zip', type: 'function', detail: 'zip(*iterables)' },
  { label: 'min', type: 'function', detail: 'min(iterable, ...)' },
  { label: 'max', type: 'function', detail: 'max(iterable, ...)' },
  { label: 'sum', type: 'function', detail: 'sum(iterable, start=0)' },
  { label: 'abs', type: 'function', detail: 'abs(x)' },
  { label: 'sorted', type: 'function', detail: 'sorted(iterable, key=...)' },
  { label: 'reversed', type: 'function', detail: 'reversed(seq)' },
  { label: 'list', type: 'type', detail: 'list(iterable)' },
  { label: 'dict', type: 'type', detail: 'dict(**kwargs)' },
  { label: 'set', type: 'type', detail: 'set(iterable)' },
  { label: 'tuple', type: 'type', detail: 'tuple(iterable)' },
  { label: 'int', type: 'type', detail: 'int(x)' },
  { label: 'str', type: 'type', detail: 'str(x)' },
  { label: 'float', type: 'type', detail: 'float(x)' },
  { label: 'bool', type: 'type', detail: 'bool(x)' },
  { label: 'all', type: 'function', detail: 'all(iterable) -> bool' },
  { label: 'any', type: 'function', detail: 'any(iterable) -> bool' },
  { label: 'ord', type: 'function', detail: 'ord(c) -> int' },
  { label: 'chr', type: 'function', detail: 'chr(i) -> str' },
  { label: 'divmod', type: 'function', detail: 'divmod(a, b) -> (q, r)' },
  { label: 'pow', type: 'function', detail: 'pow(base, exp, mod=None)' },
  { label: 'map', type: 'function', detail: 'map(fn, iterable)' },
  { label: 'filter', type: 'function', detail: 'filter(fn, iterable)' },
  { label: 'print', type: 'function', detail: 'print(*values)' },
  { label: 'isinstance', type: 'function', detail: 'isinstance(obj, cls)' },
  { label: 'defaultdict', type: 'class', detail: 'collections.defaultdict' },
  { label: 'Counter', type: 'class', detail: 'collections.Counter' },
  { label: 'deque', type: 'class', detail: 'collections.deque' },
  { label: 'heappush', type: 'function', detail: 'heapq.heappush(heap, item)' },
  { label: 'heappop', type: 'function', detail: 'heapq.heappop(heap)' },
  { label: 'heapify', type: 'function', detail: 'heapq.heapify(x)' },
  { label: 'bisect_left', type: 'function', detail: 'bisect.bisect_left(a, x)' },
  { label: 'bisect_right', type: 'function', detail: 'bisect.bisect_right(a, x)' },
  { label: 'cache', type: 'function', detail: 'functools.cache' },
  { label: 'lru_cache', type: 'function', detail: 'functools.lru_cache' },
  { label: 'inf', type: 'constant', detail: 'math.inf / float("inf")' },
];

const PYTHON_DOT_COMPLETIONS: readonly Completion[] = [
  { label: 'append', type: 'method', detail: 'list/deque.append(x)' },
  { label: 'pop', type: 'method', detail: 'list/dict/set.pop()' },
  { label: 'popleft', type: 'method', detail: 'deque.popleft()' },
  { label: 'appendleft', type: 'method', detail: 'deque.appendleft(x)' },
  { label: 'extend', type: 'method', detail: 'list/deque.extend(iterable)' },
  { label: 'insert', type: 'method', detail: 'list.insert(i, x)' },
  { label: 'remove', type: 'method', detail: 'list/set.remove(x)' },
  { label: 'discard', type: 'method', detail: 'set.discard(x)' },
  { label: 'add', type: 'method', detail: 'set.add(x)' },
  { label: 'clear', type: 'method', detail: 'collection.clear()' },
  { label: 'copy', type: 'method', detail: 'collection.copy()' },
  { label: 'sort', type: 'method', detail: 'list.sort(key=..., reverse=...)' },
  { label: 'reverse', type: 'method', detail: 'list.reverse()' },
  { label: 'get', type: 'method', detail: 'dict.get(key, default=None)' },
  { label: 'setdefault', type: 'method', detail: 'dict.setdefault(key, default)' },
  { label: 'items', type: 'method', detail: 'dict.items()' },
  { label: 'keys', type: 'method', detail: 'dict.keys()' },
  { label: 'values', type: 'method', detail: 'dict.values()' },
  { label: 'update', type: 'method', detail: 'dict/set.update(...)' },
  { label: 'most_common', type: 'method', detail: 'Counter.most_common(n)' },
  { label: 'split', type: 'method', detail: 'str.split(sep=None)' },
  { label: 'join', type: 'method', detail: 'str.join(iterable)' },
  { label: 'strip', type: 'method', detail: 'str.strip()' },
  { label: 'lower', type: 'method', detail: 'str.lower()' },
  { label: 'upper', type: 'method', detail: 'str.upper()' },
  { label: 'startswith', type: 'method', detail: 'str.startswith(prefix)' },
  { label: 'endswith', type: 'method', detail: 'str.endswith(suffix)' },
  { label: 'isalnum', type: 'method', detail: 'str.isalnum()' },
  { label: 'isalpha', type: 'method', detail: 'str.isalpha()' },
  { label: 'isdigit', type: 'method', detail: 'str.isdigit()' },
];

const PYTHON_SNIPPETS: readonly Completion[] = [
  snippetCompletion('def ${name}(${params}):\n\t${}', {
    label: 'def',
    detail: 'function definition',
    type: 'keyword',
  }),
  snippetCompletion('for ${x} in ${iterable}:\n\t${}', {
    label: 'for',
    detail: 'for loop',
    type: 'keyword',
  }),
  snippetCompletion('for ${i}, ${x} in enumerate(${iterable}):\n\t${}', {
    label: 'for-enumerate',
    detail: 'enumerate loop',
    type: 'keyword',
  }),
  snippetCompletion('if ${condition}:\n\t${}', {
    label: 'if',
    detail: 'if block',
    type: 'keyword',
  }),
  snippetCompletion('while ${condition}:\n\t${}', {
    label: 'while',
    detail: 'while loop',
    type: 'keyword',
  }),
];

/** Builtin types missing from @codemirror/lang-go's keyword list. */
const GO_BUILTIN_TYPES = [
  'any',
  'bool',
  'byte',
  'comparable',
  'complex64',
  'complex128',
  'error',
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
] as const;

const GO_BUILTIN_FUNCS: readonly Completion[] = [
  { label: 'append', type: 'function', detail: 'append(slice, elems...)' },
  { label: 'len', type: 'function', detail: 'len(v) int' },
  { label: 'cap', type: 'function', detail: 'cap(v) int' },
  { label: 'make', type: 'function', detail: 'make(t, size...)' },
  { label: 'new', type: 'function', detail: 'new(Type) *Type' },
  { label: 'copy', type: 'function', detail: 'copy(dst, src) int' },
  { label: 'delete', type: 'function', detail: 'delete(m, key)' },
  { label: 'clear', type: 'function', detail: 'clear(m_or_s)' },
  { label: 'min', type: 'function', detail: 'min(x, y...)' },
  { label: 'max', type: 'function', detail: 'max(x, y...)' },
  { label: 'close', type: 'function', detail: 'close(ch)' },
  { label: 'panic', type: 'function', detail: 'panic(v)' },
  { label: 'recover', type: 'function', detail: 'recover() any' },
  { label: 'fmt', type: 'namespace', detail: 'package fmt' },
  { label: 'sort', type: 'namespace', detail: 'package sort' },
  { label: 'math', type: 'namespace', detail: 'package math' },
  { label: 'strings', type: 'namespace', detail: 'package strings' },
  { label: 'strconv', type: 'namespace', detail: 'package strconv' },
  { label: 'bytes', type: 'namespace', detail: 'package bytes' },
  { label: 'slices', type: 'namespace', detail: 'package slices' },
  { label: 'heap', type: 'namespace', detail: 'container/heap' },
];

const GO_EXTRA_SNIPPETS: readonly Completion[] = [
  snippetCompletion('for ${i} := 0; ${i} < ${n}; ${i}++ {\n\t${}\n}', {
    label: 'fori',
    detail: 'index loop',
    type: 'keyword',
  }),
  snippetCompletion('for ${i}, ${v} := range ${items} {\n\t${}\n}', {
    label: 'forr',
    detail: 'range key/value',
    type: 'keyword',
  }),
  snippetCompletion('if err != nil {\n\treturn ${err}\n}', {
    label: 'iferr',
    detail: 'error check',
    type: 'keyword',
  }),
  snippetCompletion('make([]${int}, ${n})', {
    label: 'makeSlice',
    detail: 'allocate slice',
    type: 'function',
  }),
  snippetCompletion('make(map[${int}]${int})', {
    label: 'makeMap',
    detail: 'allocate map',
    type: 'function',
  }),
  snippetCompletion(
    'sort.Slice(${slice}, func(i, j int) bool {\n\treturn ${slice}[i] < ${slice}[j]\n})',
    {
      label: 'sortSlice',
      detail: 'custom comparator sort',
      type: 'function',
    },
  ),
];

const GO_DOT_COMPLETIONS: readonly Completion[] = [
  { label: 'Ints', type: 'function', detail: 'sort.Ints(x []int)' },
  { label: 'Strings', type: 'function', detail: 'sort.Strings(x []string)' },
  { label: 'Float64s', type: 'function', detail: 'sort.Float64s(x []float64)' },
  { label: 'Slice', type: 'function', detail: 'sort.Slice(x, less)' },
  { label: 'SliceStable', type: 'function', detail: 'sort.SliceStable(x, less)' },
  { label: 'SearchInts', type: 'function', detail: 'sort.SearchInts(a, x)' },
  { label: 'Search', type: 'function', detail: 'sort.Search(n, f)' },
  { label: 'Sort', type: 'function', detail: 'slices.Sort(x)' },
  { label: 'SortFunc', type: 'function', detail: 'slices.SortFunc(x, cmp)' },
  { label: 'BinarySearch', type: 'function', detail: 'slices.BinarySearch(x, target)' },
  { label: 'Reverse', type: 'function', detail: 'slices.Reverse(x)' },
  { label: 'MaxInt', type: 'constant', detail: 'math.MaxInt' },
  { label: 'MinInt', type: 'constant', detail: 'math.MinInt' },
  { label: 'MaxInt32', type: 'constant', detail: 'math.MaxInt32' },
  { label: 'MinInt32', type: 'constant', detail: 'math.MinInt32' },
  { label: 'MaxFloat64', type: 'constant', detail: 'math.MaxFloat64' },
  { label: 'Abs', type: 'function', detail: 'math.Abs(x)' },
  { label: 'Max', type: 'function', detail: 'math.Max(x, y)' },
  { label: 'Min', type: 'function', detail: 'math.Min(x, y)' },
  { label: 'Sqrt', type: 'function', detail: 'math.Sqrt(x)' },
  { label: 'Pow', type: 'function', detail: 'math.Pow(x, y)' },
  { label: 'Builder', type: 'type', detail: 'strings.Builder' },
  { label: 'Split', type: 'function', detail: 'strings.Split(s, sep)' },
  { label: 'Fields', type: 'function', detail: 'strings.Fields(s)' },
  { label: 'Join', type: 'function', detail: 'strings.Join(elems, sep)' },
  { label: 'TrimSpace', type: 'function', detail: 'strings.TrimSpace(s)' },
  { label: 'Contains', type: 'function', detail: 'strings.Contains(s, substr)' },
  { label: 'HasPrefix', type: 'function', detail: 'strings.HasPrefix(s, prefix)' },
  { label: 'HasSuffix', type: 'function', detail: 'strings.HasSuffix(s, suffix)' },
  { label: 'ToLower', type: 'function', detail: 'strings.ToLower(s)' },
  { label: 'ToUpper', type: 'function', detail: 'strings.ToUpper(s)' },
  { label: 'Repeat', type: 'function', detail: 'strings.Repeat(s, count)' },
  { label: 'WriteString', type: 'method', detail: 'Builder.WriteString(s)' },
  { label: 'WriteByte', type: 'method', detail: 'Builder.WriteByte(c)' },
  { label: 'WriteRune', type: 'method', detail: 'Builder.WriteRune(r)' },
  { label: 'String', type: 'method', detail: 'Builder.String() string' },
  { label: 'Len', type: 'method', detail: 'Len() int' },
  { label: 'Reset', type: 'method', detail: 'Builder.Reset()' },
  { label: 'Atoi', type: 'function', detail: 'strconv.Atoi(s)' },
  { label: 'Itoa', type: 'function', detail: 'strconv.Itoa(i)' },
  { label: 'ParseInt', type: 'function', detail: 'strconv.ParseInt(s, base, bits)' },
  { label: 'Println', type: 'function', detail: 'fmt.Println(...)' },
  { label: 'Printf', type: 'function', detail: 'fmt.Printf(format, ...)' },
  { label: 'Sprintf', type: 'function', detail: 'fmt.Sprintf(format, ...)' },
  { label: 'Init', type: 'function', detail: 'heap.Init(h)' },
  { label: 'Push', type: 'function', detail: 'heap.Push(h, x)' },
  { label: 'Pop', type: 'function', detail: 'heap.Pop(h) any' },
];

const GO_KEYWORDS = [
  'interface',
  'struct',
  'chan',
  'map',
  'package',
  'go',
  'return',
  'break',
  'continue',
  'goto',
  'fallthrough',
  'else',
  'defer',
  'range',
  'true',
  'false',
  'nil',
  'func',
  'var',
  'type',
  'const',
  'import',
  'if',
  'for',
  'switch',
  'select',
  'case',
  'default',
] as const;

function javaCompletionList(): Completion[] {
  return [
    ...JAVA_KEYWORDS.map((label): Completion => ({
      label,
      type: 'keyword',
    })),
    ...JAVA_TYPES.map((label): Completion => ({
      label,
      type: 'type',
    })),
    ...JAVA_SNIPPETS,
  ];
}

function pythonCompletionList(): Completion[] {
  return [
    ...PYTHON_KEYWORDS.map((label): Completion => ({
      label,
      type: 'keyword',
    })),
    ...PYTHON_BUILTINS,
    ...PYTHON_SNIPPETS,
  ];
}

/**
 * Go snippets, copied from @codemirror/lang-go 6.0.1 so this module does not import
 * the grammar pack: a static import pinned the Go parser onto every editor chunk and
 * defeated languageExtension.ts's per-language loading. A test keeps the copy in
 * step with the package: languageCompletions.test.ts parses both sources.
 */
const GO_SNIPPETS: readonly Completion[] = [
  snippetCompletion('func ${name}(${params}) ${type} {\n\t${}\n}', {
    label: 'func',
    detail: 'declaration',
    type: 'keyword',
  }),
  snippetCompletion('func (${receiver}) ${name}(${params}) ${type} {\n\t${}\n}', {
    label: 'func',
    detail: 'method declaration',
    type: 'keyword',
  }),
  snippetCompletion('var ${name} = ${value}', {
    label: 'var',
    detail: 'declaration',
    type: 'keyword',
  }),
  snippetCompletion('type ${name} ${type}', {
    label: 'type',
    detail: 'declaration',
    type: 'keyword',
  }),
  snippetCompletion('const ${name} = ${value}', {
    label: 'const',
    detail: 'declaration',
    type: 'keyword',
  }),
  snippetCompletion('type ${name} = ${type}', {
    label: 'type',
    detail: 'alias declaration',
    type: 'keyword',
  }),
  snippetCompletion('for ${init}; ${test}; ${update} {\n\t${}\n}', {
    label: 'for',
    detail: 'loop',
    type: 'keyword',
  }),
  snippetCompletion('for ${i} := range ${value} {\n\t${}\n}', {
    label: 'for',
    detail: 'range',
    type: 'keyword',
  }),
  snippetCompletion('select {\n\t${}\n}', {
    label: 'select',
    detail: 'statement',
    type: 'keyword',
  }),
  snippetCompletion('case ${}:\n${}', { label: 'case', type: 'keyword' }),
  snippetCompletion('switch ${} {\n\t${}\n}', {
    label: 'switch',
    detail: 'statement',
    type: 'keyword',
  }),
  snippetCompletion('switch ${}.(${type}) {\n\t${}\n}', {
    label: 'switch',
    detail: 'type statement',
    type: 'keyword',
  }),
  snippetCompletion('if ${} {\n\t${}\n}', { label: 'if', detail: 'block', type: 'keyword' }),
  snippetCompletion('if ${} {\n\t${}\n} else {\n\t${}\n}', {
    label: 'if',
    detail: '/ else block',
    type: 'keyword',
  }),
  snippetCompletion('import ${name} "${module}"\n${}', {
    label: 'import',
    detail: 'declaration',
    type: 'keyword',
  }),
];

function goBuiltinCompletions(): Completion[] {
  return [
    ...GO_BUILTIN_TYPES.map((label): Completion => ({
      label,
      type: 'type',
    })),
    ...GO_BUILTIN_FUNCS,
    ...GO_EXTRA_SNIPPETS,
  ];
}

function goCompletionList(): Completion[] {
  return [
    ...goBuiltinCompletions(),
    ...GO_KEYWORDS.map((label): Completion => ({
      label,
      type: 'keyword',
    })),
    ...GO_SNIPPETS,
  ];
}

function isInsideCommentOrString(context: CompletionContext): boolean {
  const tree = syntaxTree(context.state);
  for (let node: SyntaxNode | null = tree.resolveInner(context.pos, -1); node; node = node.parent) {
    if (COMMENT_OR_STRING_NODES.has(node.name)) return true;
    if (node.type.isTop) break;
  }
  return false;
}

/**
 * True when the cursor sits right after `(`, `[`, `{`, or `,` (with only
 * whitespace in between). closeBrackets leaves the caret here inside `()`.
 */
export function isAfterBracketOrComma(context: CompletionContext): boolean {
  const { state, pos } = context;
  let i = pos - 1;
  while (i >= 0) {
    const ch = state.sliceDoc(i, i + 1);
    if (ch === ' ' || ch === '\t') {
      i -= 1;
      continue;
    }
    return ch === '(' || ch === '[' || ch === '{' || ch === ',';
  }
  return false;
}

/** True when the syntax tree says the caret is inside a param/arg/type list. */
export function isInsideListCompletionNode(context: CompletionContext): boolean {
  // Wait for the Go/Java tree under load — syntaxTree() can still be partial
  // when the language worker is busy, which made empty-paren detection flake.
  const tree = ensureSyntaxTree(context.state, context.pos + 1, 200) ?? syntaxTree(context.state);
  for (let node: SyntaxNode | null = tree.resolveInner(context.pos, -1); node; node = node.parent) {
    if (LIST_COMPLETION_NODES.has(node.name)) return true;
    if (node.type.isTop) break;
  }
  return false;
}

/** Empty-prefix completions are allowed in bracket/list positions (or explicit). */
export function shouldOfferEmptyBracketCompletions(context: CompletionContext): boolean {
  return context.explicit || isAfterBracketOrComma(context) || isInsideListCompletionNode(context);
}

/**
 * Fills the empty-prefix gap inside closed brackets. Word-prefix typing is left
 * to lang-pack / other sources so labels don't duplicate.
 */
export function emptyBracketCompletionSource(list: Completion[]): CompletionSource {
  return (context) => {
    if (!context.explicit && isInsideCommentOrString(context)) return null;
    if (context.matchBefore(/\w+$/)) return null;
    if (!shouldOfferEmptyBracketCompletions(context)) return null;
    return {
      from: context.pos,
      options: list,
      validFor: /\w*$/,
    };
  };
}

/** Word-aware list that also opens inside empty brackets / after commas. */
export function bracketAwareCompletionSource(list: Completion[]): CompletionSource {
  return (context) => {
    if (!context.explicit && isInsideCommentOrString(context)) return null;
    // Yield to dot-method completion when preceded by `.`.
    if (context.matchBefore(/\.\w*$/)) return null;
    const word = context.matchBefore(/\w*$/);
    if (!word) return null;
    if (word.text.length === 0 && !shouldOfferEmptyBracketCompletions(context)) {
      return null;
    }
    return {
      from: word.from,
      options: list,
      validFor: /\w*$/,
    };
  };
}

function detailMatchesReceiver(detail: string | undefined, receiverLower: string): boolean {
  if (!detail || !receiverLower) return false;
  const head = detail.split('(')[0]?.toLowerCase() ?? '';
  const tokens = head.split(/[\s/]+/);
  return tokens.some((token) => token === receiverLower || token.startsWith(`${receiverLower}.`));
}

/** Member / method completion source triggered immediately after `.` or `.<prefix>`. */
export function dotMethodCompletionSource(list: readonly Completion[]): CompletionSource {
  return (context) => {
    if (!context.explicit && isInsideCommentOrString(context)) return null;
    const match = context.matchBefore(/(?:[A-Za-z_$][\w$]*|[)\]"'])\.\w*$/);
    if (!match) return null;
    const dotIndex = match.text.lastIndexOf('.');
    const receiver = match.text.slice(0, dotIndex).trim();
    const receiverLower = receiver.toLowerCase();
    const hasReceiverMatch =
      receiverLower.length > 0 &&
      list.some((item) => detailMatchesReceiver(item.detail, receiverLower));
    const options = hasReceiverMatch
      ? list.map((item) =>
          detailMatchesReceiver(item.detail, receiverLower)
            ? { ...item, boost: (item.boost ?? 0) + 25 }
            : item,
        )
      : list;
    return {
      from: match.from + dotIndex + 1,
      options,
      validFor: /^\w*$/,
    };
  };
}

function nonDotWordCompletionSource(list?: Completion[]): CompletionSource {
  const inner = list ? completeFromList(list) : completeAnyWord;
  return (context) => {
    if (!context.explicit && isInsideCommentOrString(context)) return null;
    if (context.matchBefore(/\.\w*$/)) return null;
    return inner(context);
  };
}

function sourcesForLanguage(lang?: string): CompletionSource[] {
  const normalized = normalizeEditorLanguage(lang);

  if (normalized === 'java') {
    return [
      bracketAwareCompletionSource(javaCompletionList()),
      dotMethodCompletionSource(JAVA_DOT_COMPLETIONS),
      nonDotWordCompletionSource(),
    ];
  }

  if (normalized === 'go') {
    return [
      bracketAwareCompletionSource(goCompletionList()),
      dotMethodCompletionSource(GO_DOT_COMPLETIONS),
      nonDotWordCompletionSource(),
    ];
  }

  if (normalized === 'python') {
    return [
      bracketAwareCompletionSource(pythonCompletionList()),
      dotMethodCompletionSource(PYTHON_DOT_COMPLETIONS),
      nonDotWordCompletionSource(),
    ];
  }

  return [];
}

/** Extra language completion sources beyond what each lang pack registers. */
export function languageAutocompleteExtensions(lang?: string): Extension[] {
  // Built once per editor, not inside the languageData callback: CodeMirror
  // calls that on every completion query, and a fresh source closure each time
  // both rebuilt the lists and defeated the autocompleter's result reuse.
  const sources = sourcesForLanguage(lang);
  if (sources.length === 0) return [];
  const data = sources.map((autocomplete) => ({ autocomplete }));
  return [EditorState.languageData.of(() => data)];
}

const triggerOnDotUpdate = EditorView.updateListener.of((update) => {
  if (!update.docChanged || update.state.readOnly) return;
  if (completionStatus(update.state) !== null) return;
  const pos = update.state.selection.main.head;
  if (!update.changes.touchesRange(pos, pos)) return;
  const line = update.state.doc.lineAt(pos);
  const before = line.text.slice(Math.max(0, pos - line.from - 64), pos - line.from);
  if (/(?:[A-Za-z_$][\w$]*|[)\]"'])\.$/.test(before)) {
    startCompletion(update.view);
  }
});

function languageCompletionUi(lang?: string): Extension {
  const sources = sourcesForLanguage(lang);
  return [
    ...(typeof document !== 'undefined' && document.body
      ? [tooltips({ parent: document.body })]
      : []),
    autocompletion({
      activateOnTyping: true,
      activateOnTypingDelay: 25,
      interactionDelay: 15,
      selectOnOpen: true,
      maxRenderedOptions: 40,
      icons: true,
      activateOnCompletion: (completion) => completion.label.endsWith('.'),
      tooltipClass: () => 'cm-tooltip-autocomplete--studio',
      ...(sources.length > 0 ? { override: sources } : {}),
    }),
    triggerOnDotUpdate,
    Prec.highest(keymap.of([{ key: 'Tab', run: acceptCompletion }])),
  ];
}

/** Compose Run-editor language and/or solution-ghost stacks independently. */
export function runAutocompleteExtensions(opts: {
  lang?: string;
  solutionCode?: string;
  language?: boolean;
  ghost?: boolean;
}): Extension[] {
  const language = opts.language ?? false;
  const ghost = opts.ghost ?? false;
  const extensions: Extension[] = [];

  if (language) {
    extensions.push(languageCompletionUi(opts.lang), ...languageAutocompleteExtensions(opts.lang));
  }

  if (ghost && opts.solutionCode) {
    extensions.push(...solutionAutocompleteExtensions(opts.solutionCode));
  }

  return extensions;
}
