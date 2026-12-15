/**
 * Random hidden-case inputs for the trusted judge, generated inside the constraints
 * every published sample of a problem satisfies.
 *
 * Nothing here is derived from a sample value: a sample only teaches the generator
 * what a legal input looks like (types, ranges, lengths, order, distinctness,
 * alphabets, tree and graph structure, and relations between fields). Mined
 * constraints are deliberately conservative — a property every sample happens to
 * share is enforced even if the statement does not promise it, because
 * over-constraining only narrows the space while under-constraining makes the judge
 * fail correct code. Length is the one dimension widened on purpose, and only for
 * the complexity family and only where the samples show it is free.
 *
 * The secret is the seed, not this code: the corpus generator keeps the seed in the
 * private checkout, so the inputs cannot be recomputed from the public tree.
 */
import { createHmac } from 'node:crypto';
import type { RunnerJsonValue } from '@/core/types';

type Json = RunnerJsonValue;
type JsonRecord = { [key: string]: Json };

export interface Rng {
  next(): number;
  int(lo: number, hi: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: T[]): T[];
  chance(p: number): boolean;
}

/** sfc32 keyed by HMAC-SHA256(seed, label): reproducible per problem, unpredictable without the seed. */
export function seededRng(seed: string, label: string): Rng {
  const digest = createHmac('sha256', seed).update(label).digest();
  let a = digest.readUInt32LE(0);
  let b = digest.readUInt32LE(4);
  let c = digest.readUInt32LE(8);
  let d = digest.readUInt32LE(12);
  const next = () => {
    a >>>= 0;
    b >>>= 0;
    c >>>= 0;
    d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let index = 0; index < 12; index += 1) next();
  const rng: Rng = {
    next,
    int(lo, hi) {
      if (hi < lo) return lo;
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    pick(items) {
      return items[Math.floor(next() * items.length)]!;
    },
    shuffle(items) {
      for (let index = items.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(next() * (index + 1));
        [items[index], items[swap]] = [items[swap]!, items[index]!];
      }
      return items;
    },
    chance(p) {
      return next() < p;
    },
  };
  return rng;
}

/* ------------------------------------------------------------------ schema */

export type Order = 'none' | 'asc' | 'desc' | 'strict-asc' | 'strict-desc';

export interface IntSchema {
  kind: 'int';
  min: number;
  max: number;
}
export interface FloatSchema {
  kind: 'float';
  min: number;
  max: number;
  decimals: number;
}
export interface StringSchema {
  kind: 'string';
  alphabet: string[];
  minLen: number;
  maxLen: number;
  lengthVaries: boolean;
  /** Small closed vocabulary (operation names, enum labels): pick, never invent. */
  values: string[] | null;
  /** Shared character-class template ("12:30" → digit-run ':' digit-run). */
  template: TemplateRun[] | null;
  balanced: boolean;
  noLeadingZero: boolean;
  /** Space-separated words with no leading, trailing or doubled spaces. */
  words: boolean;
  distinctChars: boolean;
}
export interface TemplateRun {
  cls: 'lower' | 'upper' | 'digit' | 'literal';
  literal?: string;
  min: number;
  max: number;
  /** Numeric range of a digit run, so "23:59" stays a time. */
  valueMin?: number;
  valueMax?: number;
}
export interface TreeSchema {
  minNodes: number;
  maxNodes: number;
  valueMin: number;
  valueMax: number;
  distinct: boolean;
  bst: boolean;
  complete: boolean;
}
export interface GraphSchema {
  minNodes: number;
  maxNodes: number;
  symmetric: boolean;
  acyclic: boolean;
  connected: boolean;
  sortedNeighbors: boolean;
  /** Mean neighbours per node across the samples. */
  density: number;
  isolatedAllowed: boolean;
}
export interface EdgeListSchema {
  /** Top-level int field holding the node count. */
  nodeField: string;
  base: 0 | 1;
  tuple: number;
  weight: IntSchema | null;
  tree: boolean;
  connected: boolean;
  acyclic: boolean;
  directedAcyclic: boolean;
  noSelfLoops: boolean;
  noDuplicateEdges: boolean;
}
export interface ArraySchema {
  kind: 'array';
  element: Schema | null;
  minLen: number;
  maxLen: number;
  lengthVaries: boolean;
  order: Order;
  distinct: boolean;
  /** len − distinct values, when it is the same in every sample (e.g. "exactly one duplicate"). */
  duplicateExcess: number | null;
  /** Integer elements stay within [lo, len + hiOverLen] (permutation-like domains). */
  span: { lo: number; hiOverLen: number } | null;
  rectangular: boolean;
  square: boolean;
  tree: TreeSchema | null;
  graph: GraphSchema | null;
  /** Element objects whose listed field is unique across the array (row ids). */
  uniqueFields: string[];
}
export interface ObjectSchema {
  kind: 'object';
  keys: string[];
  fields: Record<string, Schema>;
  relations: Relation[];
  edgeLists: Record<string, EdgeListSchema>;
}
export type Schema =
  | { kind: 'null' }
  | { kind: 'bool' }
  | { kind: 'const'; value: Json }
  | IntSchema
  | FloatSchema
  | StringSchema
  | ArraySchema
  | ObjectSchema;

export type Relation =
  | { kind: 'same-length'; keys: [string, string] }
  | { kind: 'length-of'; scalar: string; target: string; delta: number }
  | { kind: 'index-into'; scalar: string; target: string; lo: number; hiDelta: number }
  | { kind: 'member-of'; scalar: string; target: string }
  /** A serialized-tree slot index whose entry is non-null (harness selector-by-index). */
  | { kind: 'tree-slot'; scalar: string; target: string }
  | { kind: 'ordered'; lo: string; hi: string; strict: boolean }
  | { kind: 'distinct'; keys: [string, string] }
  | { kind: 'field-member'; array: string; field: string; target: string; targetField: string };

export class UnsupportedInput extends Error {}

function isRecord(value: Json | undefined): value is JsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function typeOf(value: Json): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'int' : 'float';
  return typeof value;
}

function jsonKey(value: Json): string {
  return JSON.stringify(value);
}

function isOrdered(items: readonly Json[], order: Order): boolean {
  for (let index = 1; index < items.length; index += 1) {
    const left = items[index - 1] as number | string;
    const right = items[index] as number | string;
    if (order === 'asc' && !(left <= right)) return false;
    if (order === 'desc' && !(left >= right)) return false;
    if (order === 'strict-asc' && !(left < right)) return false;
    if (order === 'strict-desc' && !(left > right)) return false;
  }
  return true;
}

function decimalsOf(value: number): number {
  const text = String(value);
  const dot = text.indexOf('.');
  return dot < 0 ? 0 : text.length - dot - 1;
}

const TREE_KEY = /^(?:tree|root|root[12]|t[12]|bst|subroot|tree[12])$/i;

/* ---------------------------------------------------------------- strings */

function charClass(char: string): TemplateRun['cls'] {
  if (char >= 'a' && char <= 'z') return 'lower';
  if (char >= 'A' && char <= 'Z') return 'upper';
  if (char >= '0' && char <= '9') return 'digit';
  return 'literal';
}

function runsOf(text: string): TemplateRun[] {
  const runs: TemplateRun[] = [];
  for (const char of text) {
    const cls = charClass(char);
    const last = runs[runs.length - 1];
    if (last && last.cls === cls && (cls !== 'literal' || last.literal === char)) {
      last.min += 1;
      last.max += 1;
    } else {
      runs.push({ cls, ...(cls === 'literal' ? { literal: char } : {}), min: 1, max: 1 });
    }
  }
  return runs;
}

function mineTemplate(texts: readonly string[]): TemplateRun[] | null {
  if (texts.length === 0 || texts.some((text) => text.length === 0)) return null;
  const all = texts.map(runsOf);
  const first = all[0]!;
  // A template needs structure: at least one literal separator between classed runs.
  if (!first.some((run) => run.cls === 'literal') || first.length < 3) return null;
  for (const runs of all) {
    if (runs.length !== first.length) return null;
    for (let index = 0; index < runs.length; index += 1) {
      if (runs[index]!.cls !== first[index]!.cls) return null;
      if (runs[index]!.literal !== first[index]!.literal) return null;
    }
  }
  return first.map((run, index) => {
    const lengths = all.map((runs) => runs[index]!.min);
    const merged: TemplateRun = {
      cls: run.cls,
      ...(run.literal !== undefined ? { literal: run.literal } : {}),
      min: Math.min(...lengths),
      max: Math.max(...lengths),
    };
    if (run.cls === 'digit') {
      let offset = 0;
      const values = all.map((runs, sample) => {
        offset = 0;
        for (let at = 0; at < index; at += 1) offset += runs[at]!.min;
        return Number(texts[sample]!.slice(offset, offset + runs[index]!.min));
      });
      merged.valueMin = Math.min(...values);
      merged.valueMax = Math.max(...values);
    }
    return merged;
  });
}

function isBalanced(text: string): boolean {
  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  const stack: string[] = [];
  for (const char of text) {
    if (char === '(' || char === '[' || char === '{') stack.push(char);
    else if (pairs[char]) {
      if (stack.pop() !== pairs[char]) return false;
    }
  }
  return stack.length === 0;
}

function mineString(texts: readonly string[], closedVocabulary: boolean): StringSchema {
  const alphabet = [...new Set(texts.join(''))].sort();
  const lengths = texts.map((text) => text.length);
  const distinctValues = [...new Set(texts)];
  const hasBrackets = alphabet.some((char) => '()[]{}'.includes(char));
  return {
    kind: 'string',
    alphabet,
    minLen: Math.min(...lengths),
    maxLen: Math.max(...lengths),
    lengthVaries: new Set(lengths).size > 1,
    values:
      closedVocabulary && distinctValues.length <= 12 && texts.length >= distinctValues.length * 2
        ? distinctValues.sort()
        : null,
    template: mineTemplate(texts),
    balanced: hasBrackets && texts.every(isBalanced),
    noLeadingZero:
      alphabet.every((char) => char >= '0' && char <= '9') &&
      texts.every((text) => text.length <= 1 || text[0] !== '0'),
    words:
      alphabet.includes(' ') && texts.every((text) => text === text.trim() && !text.includes('  ')),
    distinctChars: texts.every((text) => new Set(text).size === text.length),
  };
}

/* ------------------------------------------------------------------ trees */

function levelOrderNodes(
  values: readonly Json[],
): Array<{ value: number; left: number; right: number }> | null {
  if (values.length === 0) return [];
  if (values[0] === null) return null;
  const nodes: Array<{ value: number; left: number; right: number }> = [];
  const queue: number[] = [];
  const push = (value: Json): number => {
    if (value === null) return -1;
    if (typeof value !== 'number' || !Number.isInteger(value))
      throw new UnsupportedInput('tree value');
    nodes.push({ value, left: -1, right: -1 });
    queue.push(nodes.length - 1);
    return nodes.length - 1;
  };
  push(values[0]!);
  let index = 1;
  while (queue.length > 0 && index < values.length) {
    const parent = queue.shift()!;
    nodes[parent]!.left = push(values[index++] ?? null);
    if (index < values.length) nodes[parent]!.right = push(values[index++] ?? null);
  }
  return nodes;
}

function serializeTree(nodes: Array<{ value: number; left: number; right: number }>): Json[] {
  if (nodes.length === 0) return [];
  const out: Json[] = [];
  const queue: number[] = [0];
  while (queue.length > 0) {
    const at = queue.shift()!;
    if (at < 0) {
      out.push(null);
      continue;
    }
    out.push(nodes[at]!.value);
    queue.push(nodes[at]!.left, nodes[at]!.right);
  }
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out;
}

function inorder(nodes: Array<{ value: number; left: number; right: number }>): number[] {
  const out: number[] = [];
  const walk = (at: number) => {
    if (at < 0) return;
    walk(nodes[at]!.left);
    out.push(nodes[at]!.value);
    walk(nodes[at]!.right);
  };
  if (nodes.length) walk(0);
  return out;
}

function mineTree(arrays: readonly Json[][]): TreeSchema | null {
  const parsed = arrays.map((values) => levelOrderNodes(values));
  if (parsed.some((nodes) => nodes === null)) return null;
  // Only adopt the tree reading when it round-trips: the harness uses the same
  // conventional level order, and a different convention would mean a different tree.
  for (let index = 0; index < arrays.length; index += 1) {
    if (jsonKey(serializeTree(parsed[index]!)) !== jsonKey(arrays[index]!)) return null;
  }
  const trees = parsed as Array<Array<{ value: number; left: number; right: number }>>;
  const values = trees.flatMap((nodes) => nodes.map((node) => node.value));
  const counts = trees.map((nodes) => nodes.length);
  return {
    minNodes: Math.min(...counts),
    maxNodes: Math.max(...counts),
    valueMin: values.length ? Math.min(...values) : 0,
    valueMax: values.length ? Math.max(...values) : 9,
    distinct: trees.every(
      (nodes) => new Set(nodes.map((node) => node.value)).size === nodes.length,
    ),
    bst: trees.every((nodes) => isOrdered(inorder(nodes), 'strict-asc')),
    complete: arrays.every((values) => !values.includes(null)),
  };
}

/* ----------------------------------------------------------------- graphs */

function components(n: number, edges: ReadonlyArray<readonly [number, number]>): number {
  const parent = Array.from({ length: n }, (_, index) => index);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x]!)));
  let count = n;
  for (const [u, v] of edges) {
    const a = find(u);
    const b = find(v);
    if (a !== b) {
      parent[a] = b;
      count -= 1;
    }
  }
  return count;
}

function directedAcyclic(n: number, edges: ReadonlyArray<readonly [number, number]>): boolean {
  const indegree = new Array<number>(n).fill(0);
  const out: number[][] = Array.from({ length: n }, () => []);
  for (const [u, v] of edges) {
    out[u]!.push(v);
    indegree[v]! += 1;
  }
  const queue = indegree.flatMap((degree, node) => (degree === 0 ? [node] : []));
  let seen = 0;
  while (queue.length) {
    const node = queue.pop()!;
    seen += 1;
    for (const next of out[node]!) {
      indegree[next]! -= 1;
      if (indegree[next] === 0) queue.push(next);
    }
  }
  return seen === n;
}

function undirectedEdges(adj: readonly number[][]): Array<[number, number]> {
  const edges: Array<[number, number]> = [];
  adj.forEach((neighbours, u) => neighbours.forEach((v) => edges.push([u, v])));
  return edges;
}

function mineGraph(arrays: readonly Json[][]): GraphSchema | null {
  if (arrays.length === 0) return null;
  const adjs: number[][][] = [];
  for (const outer of arrays) {
    if (!outer.every((row) => Array.isArray(row))) return null;
    const adj = outer as Json[][];
    if (
      !adj.every((row) =>
        row.every((v) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < adj.length),
      )
    ) {
      return null;
    }
    adjs.push(adj as number[][]);
  }
  if (!adjs.some((adj) => adj.length >= 2 && adj.some((row) => row.length > 0))) return null;
  const symmetric = adjs.every((adj) =>
    adj.every((row, u) => row.every((v) => adj[v]!.includes(u))),
  );
  const edgesPer = adjs.map(undirectedEdges);
  return {
    minNodes: Math.min(...adjs.map((adj) => adj.length)),
    maxNodes: Math.max(...adjs.map((adj) => adj.length)),
    symmetric,
    acyclic:
      !symmetric && adjs.every((adj, index) => directedAcyclic(adj.length, edgesPer[index]!)),
    connected: adjs.every((adj, index) => components(adj.length, edgesPer[index]!) === 1),
    sortedNeighbors: adjs.every((adj) => adj.every((row) => isOrdered(row, 'strict-asc'))),
    density:
      edgesPer.reduce((sum, edges) => sum + edges.length, 0) /
      Math.max(
        1,
        adjs.reduce((sum, adj) => sum + adj.length, 0),
      ),
    isolatedAllowed: adjs.some((adj) =>
      adj.some((row, u) => row.length === 0 && !adj.some((other) => other.includes(u))),
    ),
  };
}

/* ----------------------------------------------------------------- mining */

export function mineSchema(values: readonly Json[], key = '', closedVocabulary = false): Schema {
  if (values.length === 0) throw new UnsupportedInput('no values');
  const types = new Set(values.map(typeOf));
  if (types.size === 2 && types.has('int') && types.has('float')) {
    types.delete('int');
  }
  if (types.size !== 1) {
    if (
      types.has('null') &&
      types.size === 2 &&
      values.every((value) => value === null || typeOf(value) === 'int')
    ) {
      throw new UnsupportedInput(`nullable scalar ${key}`);
    }
    throw new UnsupportedInput(`mixed types at ${key || 'root'}`);
  }
  const [type] = [...types];
  if (type === 'null') return { kind: 'null' };
  if (type === 'bool') {
    const distinct = new Set(values);
    return distinct.size === 1 ? { kind: 'const', value: values[0]! } : { kind: 'bool' };
  }
  if (type === 'int') {
    const numbers = values as number[];
    return { kind: 'int', min: Math.min(...numbers), max: Math.max(...numbers) };
  }
  if (type === 'float') {
    const numbers = values as number[];
    return {
      kind: 'float',
      min: Math.min(...numbers),
      max: Math.max(...numbers),
      decimals: Math.max(1, ...numbers.map(decimalsOf)),
    };
  }
  if (type === 'string') return mineString(values as string[], closedVocabulary);
  if (type === 'object') return mineObject(values as JsonRecord[]);
  return mineArray(values as Json[][], key);
}

function mineArray(arrays: readonly Json[][], key: string): ArraySchema {
  const lengths = arrays.map((items) => items.length);
  const elements = arrays.flat();
  const hasNull = elements.some((value) => value === null);
  const base: ArraySchema = {
    kind: 'array',
    element: null,
    minLen: Math.min(...lengths),
    maxLen: Math.max(...lengths),
    lengthVaries: new Set(lengths).size > 1,
    order: 'none',
    distinct: false,
    duplicateExcess: null,
    span: null,
    rectangular: false,
    square: false,
    tree: null,
    graph: null,
    uniqueFields: [],
  };
  if (hasNull || TREE_KEY.test(key)) {
    const scalarOrNull = elements.every(
      (value) => value === null || (typeof value === 'number' && Number.isInteger(value)),
    );
    if (scalarOrNull) {
      const tree = mineTree(arrays);
      if (tree) return { ...base, tree };
    }
    if (hasNull) throw new UnsupportedInput(`array with nulls at ${key}`);
  }
  if (elements.length === 0) return base;
  const graph = mineGraph(arrays);
  if (graph) return { ...base, graph };
  const element = mineSchema(elements, `${key}[]`, true);
  const comparable =
    element.kind === 'int' || element.kind === 'float' || element.kind === 'string';
  const informative = arrays.filter((items) => items.length >= 2);
  let order: Order = 'none';
  if (comparable && informative.length > 0) {
    for (const candidate of ['strict-asc', 'strict-desc', 'asc', 'desc'] as const) {
      if (informative.every((items) => isOrdered(items, candidate))) {
        order = candidate;
        break;
      }
    }
  }
  const distinct = arrays.every((items) => new Set(items.map(jsonKey)).size === items.length);
  const excesses = arrays.map((items) => items.length - new Set(items.map(jsonKey)).size);
  const duplicateExcess = !distinct && new Set(excesses).size === 1 ? excesses[0]! : null;
  let span: ArraySchema['span'] = null;
  if (element.kind === 'int' && arrays.every((items) => items.length > 0)) {
    const hiOverLen = Math.max(
      ...arrays.map((items) => Math.max(...(items as number[])) - items.length),
    );
    const lo = element.min;
    // Only a real relation: every element bounded by the array's own length.
    if (hiOverLen <= 1 && lo >= -1) span = { lo, hiOverLen };
  }
  let rectangular = false;
  let square = false;
  let uniqueFields: string[] = [];
  if (element.kind === 'array') {
    rectangular = arrays.every(
      (rows) => new Set((rows as Json[][]).map((row) => row.length)).size <= 1,
    );
    square =
      rectangular &&
      arrays.every((rows) => rows.every((row) => (row as Json[]).length === rows.length));
  }
  if (element.kind === 'object') {
    uniqueFields = element.keys.filter((field) =>
      arrays.every((rows) => {
        const seen = (rows as JsonRecord[]).map((row) => jsonKey(row[field] ?? null));
        return new Set(seen).size === seen.length && seen.length > 1;
      }),
    );
  }
  return {
    ...base,
    element,
    order,
    distinct,
    duplicateExcess,
    span,
    rectangular,
    square,
    uniqueFields,
  };
}

function flatInts(value: Json | undefined): number[] {
  if (typeof value === 'number' && Number.isInteger(value)) return [value];
  if (Array.isArray(value)) return value.flatMap((entry) => flatInts(entry));
  if (isRecord(value)) return Object.values(value).flatMap((entry) => flatInts(entry));
  return [];
}

function treeSlots(value: Json | undefined): number[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry, index) => (entry === null ? [] : [index]));
}

/**
 * For problems whose harness resolves tree selectors by serialized index, rebind
 * every scalar anchored to a tree field to a non-null slot of that tree.
 */
export function withTreeSlotSelectors(schema: Schema): Schema {
  if (schema.kind !== 'object') return schema;
  const treeFields = schema.keys.filter((key) => {
    const field = schema.fields[key]!;
    return field.kind === 'array' && field.tree !== null;
  });
  if (treeFields.length !== 1) return schema;
  const target = treeFields[0]!;
  const selectors = schema.keys.filter(
    (key) =>
      schema.fields[key]!.kind === 'int' &&
      schema.relations.some(
        (relation) =>
          (relation.kind === 'member-of' || relation.kind === 'index-into') &&
          relation.scalar === key &&
          relation.target === target,
      ),
  );
  const relations: Relation[] = schema.relations.filter(
    (relation) =>
      !(
        (relation.kind === 'member-of' || relation.kind === 'index-into') &&
        selectors.includes(relation.scalar)
      ) && relation.kind !== 'ordered',
  );
  for (const scalar of selectors) relations.push({ kind: 'tree-slot', scalar, target });
  return { ...schema, relations };
}

function lengthOf(value: Json | undefined): number | null {
  if (Array.isArray(value)) return value.length;
  if (typeof value === 'string') return value.length;
  return null;
}

function mineEdgeList(
  records: readonly JsonRecord[],
  field: string,
  nodeField: string,
): EdgeListSchema | null {
  const tuples = records.map((record) => record[field] as Json[]);
  if (!tuples.every((rows) => rows.every((row) => Array.isArray(row)))) return null;
  const widths = new Set(tuples.flatMap((rows) => (rows as Json[][]).map((row) => row.length)));
  if (widths.size !== 1) return null;
  const tuple = [...widths][0]!;
  if (tuple !== 2 && tuple !== 3) return null;
  let base: 0 | 1 | null = null;
  for (const candidate of [0, 1] as const) {
    const fits = records.every((record, index) => {
      const n = record[nodeField] as number;
      return (tuples[index] as number[][]).every(
        (row) =>
          row[0]! >= candidate &&
          row[0]! < n + candidate &&
          row[1]! >= candidate &&
          row[1]! < n + candidate,
      );
    });
    if (fits) {
      base = candidate;
      break;
    }
  }
  if (base === null) return null;
  const graphs = records.map((record, index) => ({
    n: record[nodeField] as number,
    edges: (tuples[index] as number[][]).map(
      (row) => [row[0]! - base!, row[1]! - base!] as [number, number],
    ),
  }));
  const weights =
    tuple === 3 ? tuples.flatMap((rows) => (rows as number[][]).map((row) => row[2]!)) : [];
  return {
    nodeField,
    base,
    tuple,
    weight:
      tuple === 3 ? { kind: 'int', min: Math.min(...weights), max: Math.max(...weights) } : null,
    tree: graphs.every(
      (graph) => graph.edges.length === graph.n - 1 && components(graph.n, graph.edges) === 1,
    ),
    connected: graphs.every((graph) => components(graph.n, graph.edges) === 1),
    acyclic: graphs.every(
      (graph) => components(graph.n, graph.edges) === graph.n - graph.edges.length,
    ),
    directedAcyclic: graphs.every((graph) => directedAcyclic(graph.n, graph.edges)),
    noSelfLoops: graphs.every((graph) => graph.edges.every(([u, v]) => u !== v)),
    noDuplicateEdges: graphs.every((graph) => {
      const keys = graph.edges.map(([u, v]) => (u < v ? `${u},${v}` : `${v},${u}`));
      return new Set(keys).size === keys.length;
    }),
  };
}

function mineObject(records: readonly JsonRecord[]): ObjectSchema {
  const keySets = new Set(records.map((record) => Object.keys(record).sort().join('\0')));
  if (keySets.size !== 1) throw new UnsupportedInput('objects with differing keys');
  const keys = Object.keys(records[0]!);
  const fields: Record<string, Schema> = {};
  for (const key of keys)
    fields[key] = mineSchema(
      records.map((record) => record[key]!),
      key,
    );
  const relations: Relation[] = [];
  const edgeLists: Record<string, EdgeListSchema> = {};
  const scalars = keys.filter((key) => fields[key]!.kind === 'int');
  const sized = keys.filter((key) => {
    const kind = fields[key]!.kind;
    return kind === 'array' || kind === 'string';
  });
  for (let i = 0; i < sized.length; i += 1) {
    for (let j = i + 1; j < sized.length; j += 1) {
      const [a, b] = [sized[i]!, sized[j]!];
      if (records.every((record) => lengthOf(record[a]) === lengthOf(record[b]))) {
        relations.push({ kind: 'same-length', keys: [a, b] });
      }
    }
  }
  for (const scalar of scalars) {
    let anchored = false;
    for (const target of sized) {
      const deltas = records.map(
        (record) => (record[scalar] as number) - lengthOf(record[target])!,
      );
      if (new Set(deltas).size === 1 && Math.abs(deltas[0]!) <= 1) {
        relations.push({ kind: 'length-of', scalar, target, delta: deltas[0]! });
        anchored = true;
        break;
      }
    }
    if (anchored) continue;
    for (const target of sized) {
      const schema = fields[target]!;
      const values = records.map((record) => record[scalar] as number);
      if (schema.kind === 'array' && (schema.element?.kind === 'int' || schema.tree)) {
        if (
          records.every((record) => flatInts(record[target]).includes(record[scalar] as number)) &&
          records.length > 0
        ) {
          relations.push({ kind: 'member-of', scalar, target });
          anchored = true;
          break;
        }
      }
      const hiDelta = Math.max(
        ...records.map((record) => (record[scalar] as number) - lengthOf(record[target])!),
      );
      const lo = Math.min(...values);
      if (hiDelta <= 1 && lo >= -1 && schema.kind !== 'string') {
        relations.push({ kind: 'index-into', scalar, target, lo, hiDelta });
        anchored = true;
        break;
      }
    }
  }
  for (let i = 0; i < scalars.length; i += 1) {
    for (let j = 0; j < scalars.length; j += 1) {
      if (i === j) continue;
      const [lo, hi] = [scalars[i]!, scalars[j]!];
      if (records.every((record) => (record[lo] as number) < (record[hi] as number))) {
        relations.push({ kind: 'ordered', lo, hi, strict: true });
      } else if (
        i < j &&
        records.every((record) => (record[lo] as number) <= (record[hi] as number))
      ) {
        relations.push({ kind: 'ordered', lo, hi, strict: false });
      }
    }
  }
  for (let i = 0; i < scalars.length; i += 1) {
    for (let j = i + 1; j < scalars.length; j += 1) {
      const [a, b] = [scalars[i]!, scalars[j]!];
      if (records.every((record) => record[a] !== record[b]))
        relations.push({ kind: 'distinct', keys: [a, b] });
    }
  }
  // Edge lists bounded by a node-count field: [[u, v]] or [[u, v, w]] with u, v < n.
  for (const field of sized) {
    const schema = fields[field]!;
    if (schema.kind !== 'array' || schema.element?.kind !== 'array') continue;
    for (const nodeField of scalars) {
      const edgeList = mineEdgeList(records, field, nodeField);
      if (edgeList) {
        edgeLists[field] = edgeList;
        break;
      }
    }
  }
  // Foreign keys between arrays of rows (orders.customerId ∈ customers.id).
  for (const array of sized) {
    const schema = fields[array]!;
    if (schema.kind !== 'array' || schema.element?.kind !== 'object') continue;
    for (const field of schema.element.keys) {
      if (schema.element.fields[field]!.kind !== 'int') continue;
      for (const target of sized) {
        if (target === array) continue;
        const other = fields[target]!;
        if (other.kind !== 'array' || other.element?.kind !== 'object') continue;
        for (const targetField of other.uniqueFields) {
          const member = records.every((record) => {
            const pool = new Set((record[target] as JsonRecord[]).map((row) => row[targetField]));
            return (record[array] as JsonRecord[]).every((row) => pool.has(row[field]!));
          });
          if (member) relations.push({ kind: 'field-member', array, field, target, targetField });
        }
      }
    }
  }
  return { kind: 'object', keys, fields, relations, edgeLists };
}

/* ------------------------------------------------------------- generation */

export type GenerationMode =
  'random' | 'edge-small' | 'edge-duplicates' | 'edge-extremes' | 'large';

export interface GenerationOptions {
  mode: GenerationMode;
  /** Target length of the primary collection in `large` mode. */
  largeLength: number;
}

function generateInt(schema: IntSchema, rng: Rng, mode: GenerationMode): number {
  if (mode === 'edge-extremes' && rng.chance(0.5)) return rng.chance(0.5) ? schema.min : schema.max;
  return rng.int(schema.min, schema.max);
}

function generateFloat(schema: FloatSchema, rng: Rng): number {
  const scale = 10 ** schema.decimals;
  const value = schema.min + rng.next() * (schema.max - schema.min);
  return Math.round(value * scale) / scale;
}

function chooseLength(
  min: number,
  max: number,
  rng: Rng,
  options: GenerationOptions,
  free: boolean,
  override?: number,
): number {
  if (override !== undefined) return override;
  if (options.mode === 'large' && free) return Math.max(max, options.largeLength);
  if (options.mode === 'edge-small') return min;
  return rng.int(min, max);
}

function generateString(
  schema: StringSchema,
  rng: Rng,
  options: GenerationOptions,
  length?: number,
): string {
  if (schema.values) return rng.pick(schema.values);
  if (schema.template) {
    return schema.template
      .map((run) => {
        if (run.cls === 'literal') return run.literal!.repeat(rng.int(run.min, run.max));
        const len = rng.int(run.min, run.max);
        if (run.cls === 'digit') {
          const value = rng.int(run.valueMin ?? 0, Math.min(run.valueMax ?? 9, 10 ** len - 1));
          return String(value).padStart(len, '0');
        }
        const letters =
          run.cls === 'lower' ? 'abcdefghijklmnopqrstuvwxyz' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        return Array.from({ length: len }, () => rng.pick([...letters])).join('');
      })
      .join('');
  }
  const free = schema.lengthVaries || schema.maxLen >= 4;
  let len = chooseLength(schema.minLen, schema.maxLen, rng, options, free, length);
  if (schema.distinctChars) len = Math.min(len, schema.alphabet.length);
  if (schema.alphabet.length === 0) return '';
  if (schema.balanced && schema.alphabet.every((char) => '()[]{}'.includes(char))) {
    const kinds = ['()', '[]', '{}'].filter((pair) => schema.alphabet.includes(pair[0]!));
    const pairs = Math.floor(len / 2);
    const out: string[] = [];
    const stack: string[] = [];
    let opened = 0;
    while (out.length < pairs * 2) {
      const canOpen = opened < pairs;
      if (canOpen && (stack.length === 0 || rng.chance(0.5))) {
        const pair = rng.pick(kinds);
        out.push(pair[0]!);
        stack.push(pair[1]!);
        opened += 1;
      } else {
        out.push(stack.pop()!);
      }
    }
    return out.join('');
  }
  const letters = schema.alphabet.filter((char) => char !== ' ');
  if (schema.distinctChars)
    return rng
      .shuffle([...schema.alphabet])
      .slice(0, len)
      .join('');
  const chars: string[] = [];
  for (let index = 0; index < len; index += 1) {
    if (
      schema.words &&
      schema.alphabet.includes(' ') &&
      index > 0 &&
      index < len - 1 &&
      chars[index - 1] !== ' ' &&
      rng.chance(0.18)
    ) {
      chars.push(' ');
      continue;
    }
    if (schema.noLeadingZero && index === 0 && len > 1) {
      chars.push(rng.pick(letters.filter((char) => char !== '0')));
      continue;
    }
    chars.push(rng.pick(schema.words ? letters : schema.alphabet));
  }
  return chars.join('');
}

function randomTree(
  schema: TreeSchema,
  rng: Rng,
  options: GenerationOptions,
  nodeCount?: number,
): Json[] {
  const n =
    nodeCount ??
    (options.mode === 'large'
      ? Math.max(schema.maxNodes, Math.floor(options.largeLength / 2))
      : options.mode === 'edge-small'
        ? schema.minNodes
        : rng.int(schema.minNodes, schema.maxNodes));
  if (n === 0) return [];
  const nodes: Array<{ value: number; left: number; right: number }> = [
    { value: 0, left: -1, right: -1 },
  ];
  if (schema.complete) {
    for (let index = 1; index < n; index += 1) {
      nodes.push({ value: 0, left: -1, right: -1 });
      const parent = Math.floor((index - 1) / 2);
      if (index % 2 === 1) nodes[parent]!.left = index;
      else nodes[parent]!.right = index;
    }
  } else {
    const open: Array<[number, 'left' | 'right']> = [
      [0, 'left'],
      [0, 'right'],
    ];
    while (nodes.length < n) {
      const at = rng.int(0, open.length - 1);
      const [parent, side] = open[at]!;
      open.splice(at, 1);
      nodes.push({ value: 0, left: -1, right: -1 });
      const child = nodes.length - 1;
      nodes[parent]![side] = child;
      open.push([child, 'left'], [child, 'right']);
    }
  }
  const span = schema.valueMax - schema.valueMin + 1;
  const lo = schema.valueMin;
  let hi = schema.valueMax;
  if ((schema.distinct || schema.bst) && span < n) {
    if (options.mode !== 'large') throw new UnsupportedInput('tree value range too small');
    hi = lo + n * 3;
  }
  let values: number[];
  if (schema.distinct || schema.bst) {
    const pool = new Set<number>();
    while (pool.size < n) pool.add(rng.int(lo, hi));
    values = [...pool];
  } else {
    values = Array.from({ length: n }, () => rng.int(lo, hi));
  }
  if (schema.bst) {
    values.sort((a, b) => a - b);
    const order: number[] = [];
    const walk = (at: number) => {
      if (at < 0) return;
      walk(nodes[at]!.left);
      order.push(at);
      walk(nodes[at]!.right);
    };
    walk(0);
    order.forEach((at, index) => {
      nodes[at]!.value = values[index]!;
    });
  } else {
    nodes.forEach((node, index) => {
      node.value = values[index]!;
    });
  }
  return serializeTree(nodes);
}

function randomGraphEdges(
  n: number,
  rng: Rng,
  options: {
    connected: boolean;
    acyclicUndirected: boolean;
    directedAcyclic: boolean;
    density: number;
    noDuplicate: boolean;
  },
): Array<[number, number]> {
  const edges: Array<[number, number]> = [];
  const keys = new Set<string>();
  const add = (u: number, v: number) => {
    const key = options.directedAcyclic ? `${u},${v}` : u < v ? `${u},${v}` : `${v},${u}`;
    if (u === v || keys.has(key)) return false;
    keys.add(key);
    edges.push([u, v]);
    return true;
  };
  const rank = rng.shuffle(Array.from({ length: n }, (_, index) => index));
  const position = new Map(rank.map((node, index) => [node, index]));
  const orient = (u: number, v: number): [number, number] =>
    options.directedAcyclic && position.get(u)! > position.get(v)! ? [v, u] : [u, v];
  if (options.connected || options.acyclicUndirected) {
    for (let index = 1; index < n; index += 1) {
      const parent = rank[rng.int(0, index - 1)]!;
      const [u, v] = orient(parent, rank[index]!);
      add(u, v);
    }
  }
  if (!options.acyclicUndirected) {
    const target = Math.max(edges.length, Math.round(options.density * n));
    let attempts = 0;
    while (edges.length < target && attempts < target * 20) {
      attempts += 1;
      const [u, v] = orient(rng.int(0, n - 1), rng.int(0, n - 1));
      add(u, v);
    }
  }
  return edges;
}

function randomAdjacency(
  schema: GraphSchema,
  rng: Rng,
  options: GenerationOptions,
  nodes?: number,
): number[][] {
  const n =
    nodes ??
    (options.mode === 'large'
      ? Math.max(schema.maxNodes, Math.min(400, Math.floor(options.largeLength / 5)))
      : options.mode === 'edge-small'
        ? schema.minNodes
        : rng.int(schema.minNodes, schema.maxNodes));
  const density = schema.symmetric ? schema.density / 2 : schema.density;
  const edges = randomGraphEdges(n, rng, {
    connected: schema.connected,
    acyclicUndirected: false,
    directedAcyclic: schema.acyclic,
    density,
    noDuplicate: true,
  });
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [u, v] of edges) {
    adj[u]!.push(v);
    if (schema.symmetric) adj[v]!.push(u);
  }
  for (const row of adj) {
    if (schema.sortedNeighbors) row.sort((a, b) => a - b);
    else rng.shuffle(row);
  }
  return adj;
}

function distinctInts(count: number, lo: number, hi: number, rng: Rng): number[] {
  const span = hi - lo + 1;
  if (span < count) throw new UnsupportedInput('distinct range too small');
  if (span <= count * 3)
    return rng.shuffle(Array.from({ length: span }, (_, index) => lo + index)).slice(0, count);
  const pool = new Set<number>();
  while (pool.size < count) pool.add(rng.int(lo, hi));
  return [...pool];
}

function sortByOrder(items: Json[], order: Order): Json[] {
  if (order === 'none') return items;
  const ascending = order === 'asc' || order === 'strict-asc';
  return items.sort((a, b) => {
    const left = a as number | string;
    const right = b as number | string;
    const cmp = left < right ? -1 : left > right ? 1 : 0;
    return ascending ? cmp : -cmp;
  });
}

interface ArrayContext {
  length?: number;
  /** Upper bound for every int element (edge-list endpoints). */
  intBound?: { lo: number; hi: number };
}

function generateArray(
  schema: ArraySchema,
  rng: Rng,
  options: GenerationOptions,
  context: ArrayContext = {},
): Json[] {
  if (schema.tree) return randomTree(schema.tree, rng, options, context.length);
  if (schema.graph) return randomAdjacency(schema.graph, rng, options, context.length);
  const free = schema.lengthVaries || schema.maxLen >= 4;
  let len = chooseLength(schema.minLen, schema.maxLen, rng, options, free, context.length);
  if (!schema.element) {
    if (len !== 0) throw new UnsupportedInput('only empty samples');
    return [];
  }
  const element = schema.element;
  if (element.kind === 'int') {
    let lo = context.intBound?.lo ?? element.min;
    let hi = context.intBound?.hi ?? element.max;
    if (schema.span) {
      lo = Math.max(lo, schema.span.lo);
      hi = Math.min(options.mode === 'large' ? Infinity : hi, len + schema.span.hiOverLen);
      if (options.mode === 'large') lo = schema.span.lo;
    }
    const strict =
      schema.distinct || schema.order === 'strict-asc' || schema.order === 'strict-desc';
    if (strict && hi - lo + 1 < len) {
      if (options.mode !== 'large' || schema.span)
        throw new UnsupportedInput('distinct range too small');
      hi = lo + len * 4;
    }
    let values: number[];
    if (strict) {
      values = distinctInts(len, lo, hi, rng);
    } else if (schema.duplicateExcess !== null) {
      const unique = len - schema.duplicateExcess;
      if (unique < 1 || hi - lo + 1 < unique) throw new UnsupportedInput('duplicate excess range');
      const base = distinctInts(unique, lo, hi, rng);
      values = rng.shuffle([
        ...base,
        ...Array.from({ length: schema.duplicateExcess }, () => rng.pick(base)),
      ]);
    } else if (options.mode === 'edge-duplicates') {
      const pool = Array.from({ length: Math.max(1, Math.min(3, hi - lo + 1)) }, () =>
        rng.int(lo, hi),
      );
      values = Array.from({ length: len }, () => rng.pick(pool));
    } else {
      values = Array.from({ length: len }, () =>
        options.mode === 'edge-extremes' && rng.chance(0.4) ? rng.pick([lo, hi]) : rng.int(lo, hi),
      );
    }
    return sortByOrder(values, schema.order);
  }
  if (
    element.kind === 'array' &&
    schema.rectangular &&
    element.element &&
    !element.graph &&
    !element.tree
  ) {
    let width: number;
    if (schema.square) width = len;
    else if (options.mode === 'large' && (element.lengthVaries || element.maxLen >= 4) && free) {
      len = Math.max(schema.maxLen, Math.floor(Math.sqrt(options.largeLength)));
      width = Math.max(element.maxLen, Math.floor(Math.sqrt(options.largeLength)));
    } else
      width = chooseLength(
        element.minLen,
        element.maxLen,
        rng,
        { ...options, mode: options.mode === 'large' ? 'random' : options.mode },
        false,
      );
    if (schema.square && options.mode === 'large' && free) {
      len = Math.max(schema.maxLen, Math.floor(Math.sqrt(options.largeLength)));
      width = len;
    }
    const rows: Json[] = [];
    const rowKeys = new Set<string>();
    for (let index = 0; index < len; index += 1) {
      let row: Json[] = [];
      for (let attempt = 0; attempt < 20; attempt += 1) {
        row = generateArray(
          element,
          rng,
          { ...options, mode: options.mode === 'large' ? 'random' : options.mode },
          { ...context, length: width },
        );
        if (!schema.distinct || !rowKeys.has(jsonKey(row))) break;
      }
      rowKeys.add(jsonKey(row));
      rows.push(row);
    }
    return sortByOrder(rows, 'none');
  }
  const items: Json[] = [];
  const seen = new Set<string>();
  const uniqueSeen = new Map<string, Set<string>>();
  let attempts = 0;
  while (items.length < len) {
    attempts += 1;
    if (attempts > len * 50 + 200) throw new UnsupportedInput('could not fill array');
    const inner: GenerationOptions = {
      ...options,
      mode: options.mode === 'large' ? 'random' : options.mode,
    };
    const value = generateValue(element, rng, inner, context);
    if (schema.distinct || schema.order.startsWith('strict')) {
      if (seen.has(jsonKey(value))) continue;
    }
    if (schema.uniqueFields.length && isRecord(value)) {
      const clash = schema.uniqueFields.some((field) =>
        uniqueSeen.get(field)?.has(jsonKey(value[field] ?? null)),
      );
      if (clash) continue;
      for (const field of schema.uniqueFields) {
        if (!uniqueSeen.has(field)) uniqueSeen.set(field, new Set());
        uniqueSeen.get(field)!.add(jsonKey(value[field] ?? null));
      }
    }
    seen.add(jsonKey(value));
    items.push(value);
  }
  if (element.kind === 'string' || element.kind === 'float')
    return sortByOrder(items, schema.order);
  return items;
}

function generateObject(schema: ObjectSchema, rng: Rng, options: GenerationOptions): JsonRecord {
  const out: JsonRecord = {};
  const lengths = new Map<string, number>();
  const pending = new Set(schema.keys);
  const relations = schema.relations;
  const lengthOfField = (key: string) => lengthOf(out[key]);

  // Node-count fields that bound an edge list come first.
  for (const [field, edgeList] of Object.entries(schema.edgeLists)) {
    const nodeSchema = schema.fields[edgeList.nodeField] as IntSchema;
    const large = options.mode === 'large';
    const n = large
      ? Math.max(nodeSchema.max, Math.min(600, Math.floor(options.largeLength / 3)))
      : options.mode === 'edge-small'
        ? nodeSchema.min
        : rng.int(Math.max(1, nodeSchema.min), nodeSchema.max);
    const edges = randomGraphEdges(n, rng, {
      connected: edgeList.connected || edgeList.tree,
      acyclicUndirected: edgeList.tree || edgeList.acyclic,
      directedAcyclic: edgeList.directedAcyclic && !edgeList.tree,
      density: (() => {
        const arraySchema = schema.fields[field] as ArraySchema;
        return (
          (arraySchema.minLen + arraySchema.maxLen) /
          2 /
          Math.max(1, (nodeSchema.min + nodeSchema.max) / 2)
        );
      })(),
      noDuplicate: edgeList.noDuplicateEdges,
    });
    if (!edgeList.directedAcyclic) {
      for (const edge of edges) if (rng.chance(0.5)) edge.reverse();
    }
    out[edgeList.nodeField] = n;
    out[field] = rng
      .shuffle(edges)
      .map(([u, v]) => [
        u + edgeList.base,
        v + edgeList.base,
        ...(edgeList.weight ? [generateInt(edgeList.weight, rng, options.mode)] : []),
      ]);
    pending.delete(edgeList.nodeField);
    pending.delete(field);
  }

  // Collections, sharing one length where the samples always do.
  const groups: string[][] = [];
  for (const relation of relations) {
    if (relation.kind !== 'same-length') continue;
    const [a, b] = relation.keys;
    const group = groups.find((members) => members.includes(a) || members.includes(b));
    if (group) {
      if (!group.includes(a)) group.push(a);
      if (!group.includes(b)) group.push(b);
    } else groups.push([a, b]);
  }
  const memberFirst = (key: string) =>
    relations.some((relation) => relation.kind === 'field-member' && relation.array === key)
      ? 1
      : 0;
  const collections = schema.keys
    .filter((key) => pending.has(key))
    .filter((key) => ['array', 'string'].includes(schema.fields[key]!.kind))
    .sort((a, b) => memberFirst(a) - memberFirst(b));
  for (const key of collections) {
    const fieldSchema = schema.fields[key]!;
    const group = groups.find((members) => members.includes(key));
    const shared = group?.map((member) => lengths.get(member)).find((value) => value !== undefined);
    let value: Json;
    if (fieldSchema.kind === 'string') value = generateString(fieldSchema, rng, options, shared);
    else {
      value = generateArray(
        fieldSchema as ArraySchema,
        rng,
        options,
        shared === undefined ? {} : { length: shared },
      );
    }
    out[key] = value;
    const len = lengthOf(value);
    if (len !== null) lengths.set(key, len);
    pending.delete(key);
  }
  // Foreign keys: rewrite referencing fields from the referenced rows.
  for (const relation of relations) {
    if (relation.kind !== 'field-member') continue;
    const pool = (out[relation.target] as JsonRecord[]).map((row) => row[relation.targetField]!);
    if (pool.length === 0) throw new UnsupportedInput('empty foreign key pool');
    for (const row of out[relation.array] as JsonRecord[]) row[relation.field] = rng.pick(pool);
  }

  // Scalars, then their relations.
  for (const key of schema.keys) {
    if (!pending.has(key)) continue;
    const fieldSchema = schema.fields[key]!;
    let value: Json = generateValue(fieldSchema, rng, {
      ...options,
      mode: options.mode === 'large' ? 'random' : options.mode,
    });
    const anchor = relations.find(
      (relation) =>
        (relation.kind === 'length-of' ||
          relation.kind === 'index-into' ||
          relation.kind === 'member-of' ||
          relation.kind === 'tree-slot') &&
        relation.scalar === key,
    );
    if (anchor?.kind === 'length-of') value = lengthOfField(anchor.target)! + anchor.delta;
    else if (anchor?.kind === 'index-into') {
      const len = lengthOfField(anchor.target)!;
      const int = fieldSchema as IntSchema;
      const hi = Math.min(
        len + anchor.hiDelta,
        options.mode === 'large' ? Infinity : Math.max(int.max, 0) + len,
      );
      const lo = Math.max(anchor.lo, Math.min(int.min, hi));
      value = rng.int(lo, Math.max(lo, hi));
    } else if (anchor?.kind === 'tree-slot') {
      const slots = treeSlots(out[anchor.target]);
      if (slots.length === 0) throw new UnsupportedInput('empty tree');
      value = rng.pick(slots);
    } else if (anchor?.kind === 'member-of') {
      const pool = flatInts(out[anchor.target]);
      if (pool.length === 0) throw new UnsupportedInput('empty member pool');
      value = rng.pick(pool);
    }
    out[key] = value;
    pending.delete(key);
  }
  for (let pass = 0; pass < 20; pass += 1) {
    let changed = false;
    for (const relation of relations) {
      if (relation.kind === 'ordered') {
        const lo = out[relation.lo] as number;
        const hi = out[relation.hi] as number;
        if (relation.strict ? lo >= hi : lo > hi) {
          if (lo === hi && relation.strict) {
            const loAnchored = relations.some(
              (other) => 'scalar' in other && other.scalar === relation.lo,
            );
            if (loAnchored) out[relation.hi] = hi + 1;
            else out[relation.lo] = lo - 1;
          } else {
            out[relation.lo] = hi;
            out[relation.hi] = lo;
          }
          changed = true;
        }
      } else if (relation.kind === 'distinct') {
        const [a, b] = relation.keys;
        if (out[a] === out[b]) {
          const anchor = relations.find(
            (other) =>
              (other.kind === 'member-of' || other.kind === 'tree-slot') && other.scalar === b,
          );
          const pool =
            anchor?.kind === 'member-of'
              ? flatInts(out[anchor.target]).filter((v) => v !== out[a])
              : anchor?.kind === 'tree-slot'
                ? treeSlots(out[anchor.target]).filter((v) => v !== out[a])
                : [];
          if (anchor && pool.length === 0) throw new UnsupportedInput('distinct member pool');
          out[b] = pool.length ? rng.pick(pool) : (out[b] as number) + 1;
          changed = true;
        }
      }
    }
    if (!changed) return out;
  }
  throw new UnsupportedInput('scalar relations did not settle');
}

function generateValue(
  schema: Schema,
  rng: Rng,
  options: GenerationOptions,
  context: ArrayContext = {},
): Json {
  switch (schema.kind) {
    case 'null':
      return null;
    case 'const':
      return schema.value;
    case 'bool':
      return rng.chance(0.5);
    case 'int':
      return generateInt(schema, rng, options.mode);
    case 'float':
      return generateFloat(schema, rng);
    case 'string':
      return generateString(schema, rng, options);
    case 'array':
      return generateArray(schema, rng, options, context);
    case 'object':
      return generateObject(schema, rng, options);
  }
}

export function generateInput(schema: Schema, rng: Rng, options: GenerationOptions): Json {
  return generateValue(schema, rng, options);
}

/* --------------------------------------------------------------- checking */

/**
 * Re-check a generated input against the mined constraints (small modes only:
 * the complexity family widens lengths on purpose). A generator bug must surface
 * as a dropped case, never as an illegal input.
 */
export function satisfiesSchema(schema: Schema, value: Json, allowLonger = false): boolean {
  switch (schema.kind) {
    case 'null':
      return value === null;
    case 'const':
      return jsonKey(value) === jsonKey(schema.value);
    case 'bool':
      return typeof value === 'boolean';
    case 'int':
      return (
        typeof value === 'number' &&
        Number.isInteger(value) &&
        (allowLonger || (value >= schema.min && value <= schema.max))
      );
    case 'float':
      return typeof value === 'number' && value >= schema.min && value <= schema.max;
    case 'string': {
      if (typeof value !== 'string') return false;
      if (schema.values) return schema.values.includes(value);
      if (![...value].every((char) => schema.alphabet.includes(char))) return false;
      if (
        !allowLonger &&
        (value.length < schema.minLen || value.length > schema.maxLen) &&
        !schema.template
      )
        return false;
      if (schema.balanced && !isBalanced(value)) return false;
      if (schema.words && (value !== value.trim() || value.includes('  '))) return false;
      if (schema.noLeadingZero && value.length > 1 && value[0] === '0') return false;
      return true;
    }
    case 'array': {
      if (!Array.isArray(value)) return false;
      if (
        !allowLonger &&
        (value.length < schema.minLen || value.length > schema.maxLen) &&
        !schema.tree &&
        !schema.graph
      ) {
        return false;
      }
      if (schema.tree) {
        const nodes = levelOrderNodes(value);
        if (!nodes) return false;
        if (schema.tree.bst && !isOrdered(inorder(nodes), 'strict-asc')) return false;
        if (schema.tree.distinct && new Set(nodes.map((node) => node.value)).size !== nodes.length)
          return false;
        return true;
      }
      if (schema.graph)
        return value.every(
          (row) =>
            Array.isArray(row) &&
            row.every((v) => typeof v === 'number' && v >= 0 && v < value.length),
        );
      if (schema.order !== 'none' && !isOrdered(value, schema.order)) return false;
      if (schema.distinct && new Set(value.map(jsonKey)).size !== value.length) return false;
      if (
        schema.duplicateExcess !== null &&
        value.length - new Set(value.map(jsonKey)).size !== schema.duplicateExcess
      ) {
        return false;
      }
      if (
        schema.element &&
        !value.every((entry) => satisfiesSchema(schema.element!, entry, allowLonger))
      )
        return false;
      return true;
    }
    case 'object': {
      if (!isRecord(value)) return false;
      const keys = Object.keys(value).sort().join('\0');
      if (keys !== [...schema.keys].sort().join('\0')) return false;
      return schema.keys.every((key) => {
        const field = schema.fields[key]!;
        // Edge-list node counts and anchored scalars are checked by relation, not range.
        if (Object.values(schema.edgeLists).some((edgeList) => edgeList.nodeField === key))
          return true;
        if (key in schema.edgeLists) return Array.isArray(value[key]);
        const slot = schema.relations.find(
          (relation) => relation.kind === 'tree-slot' && relation.scalar === key,
        );
        if (slot?.kind === 'tree-slot') {
          return treeSlots(value[slot.target]).includes(value[key] as number);
        }
        if (schema.relations.some((relation) => 'scalar' in relation && relation.scalar === key)) {
          return typeof value[key] === 'number';
        }
        return satisfiesSchema(field, value[key]!, allowLonger);
      });
    }
  }
}

/* ----------------------------------------------------------------- output */

export interface OutputShape {
  types: string[];
  nonEmpty: boolean;
  nonNegative: boolean;
  int32: boolean;
}

function numbersIn(value: Json): number[] {
  if (typeof value === 'number') return [value];
  if (Array.isArray(value)) return value.flatMap(numbersIn);
  if (isRecord(value)) return Object.values(value).flatMap(numbersIn);
  return [];
}

/**
 * What the samples' answers look like. A random input whose answer falls outside
 * it — a sentinel no sample produces ("no solution" -1, an empty pair) — most
 * likely broke a promise the statement makes, so the case is dropped.
 */
export function mineOutputShape(outputs: readonly Json[]): OutputShape {
  const numbers = outputs.flatMap(numbersIn);
  return {
    types: [
      ...new Set(outputs.map(typeOf).map((type) => (type === 'float' ? 'int' : type))),
    ].sort(),
    nonEmpty: outputs.every((output) =>
      typeof output === 'string' || Array.isArray(output) ? output.length > 0 : true,
    ),
    nonNegative: numbers.length > 0 && numbers.every((value) => value >= 0),
    int32: numbers.every((value) => Math.abs(value) < 2 ** 31),
  };
}

export function outputFitsShape(shape: OutputShape, output: Json): boolean {
  const type = typeOf(output) === 'float' ? 'int' : typeOf(output);
  if (!shape.types.includes(type)) return false;
  if (
    shape.nonEmpty &&
    (typeof output === 'string' || Array.isArray(output)) &&
    output.length === 0
  ) {
    return false;
  }
  const numbers = numbersIn(output);
  if (shape.nonNegative && numbers.some((value) => value < 0)) return false;
  if (shape.int32 && numbers.some((value) => Math.abs(value) >= 2 ** 31)) return false;
  return true;
}

/** Total JSON array elements and string characters: the size a complexity case is measured by. */
export function inputMagnitude(value: Json): number {
  if (Array.isArray(value))
    return value.length + value.reduce<number>((sum, entry) => sum + inputMagnitude(entry), 0);
  if (typeof value === 'string') return value.length;
  if (isRecord(value))
    return Object.values(value).reduce<number>((sum, entry) => sum + inputMagnitude(entry), 0);
  return 0;
}

export function constrainProblemInput(id: string, input: Json, rng: Rng): Json {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return input;
  if (
    id === 'prep-hash-maps-object-as-key' &&
    Array.isArray(input.students) &&
    Array.isArray(input.grades)
  ) {
    const students = rng.shuffle([...input.students]);
    const grades = input.grades.map((grade, index) => {
      if (!grade || typeof grade !== 'object' || Array.isArray(grade)) return grade;
      if (!students[index] || (index > 0 && rng.chance(0.5))) return grade;
      return { ...grade, Student: students[index]! };
    });
    return { ...input, grades };
  }
  if (id === 'prep-hash-maps-sort-pairs' && Array.isArray(input.pairs)) {
    const labels = rng.shuffle([
      ...new Set(input.pairs.flatMap((pair) => (Array.isArray(pair) ? pair : []))),
    ]);
    const pairs = labels.slice(1).map((dest, i) => [labels[i]!, dest]);
    return { pairs: rng.shuffle(pairs) };
  }
  if (id === 'prep-math-find-single-number' && Array.isArray(input.nums)) {
    const values = rng.shuffle([...new Set(input.nums)]);
    const count = Math.min(Math.floor((input.nums.length - 1) / 2), values.length - 1);
    const pairs = values.slice(1, count + 1).flatMap((n) => [n, n]);
    return { nums: rng.shuffle([values[0]!, ...pairs]) };
  }
  if (id === 'prep-math-cinema-seat-allocation' && Array.isArray(input.reservedSeats)) {
    const n = Math.min(1_000_000_000, Math.max(1, Number(input.n)));
    return { n, reservedSeats: input.reservedSeats.map(() => [rng.int(1, n), rng.int(1, 10)]) };
  }
  return input;
}

export function problemScalarLimit(id: string, field: string): number {
  if (id === 'prep-math-next-greater-element-iii' || id === 'prep-math-integer-to-english-words') {
    return 2_147_483_647;
  }
  if (id === 'prep-math-minimum-cost-to-set-cooking-time') {
    if (field === 'startAt') return 9;
    if (field === 'targetSeconds') return 99 * 60 + 99;
    return 100_000;
  }
  return Infinity;
}
