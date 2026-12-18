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

export type Json = RunnerJsonValue;
export type JsonRecord = { [key: string]: Json };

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

export function isRecord(value: Json | undefined): value is JsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function typeOf(value: Json): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'int' : 'float';
  return typeof value;
}

export function jsonKey(value: Json): string {
  return JSON.stringify(value);
}

export function isOrdered(items: readonly Json[], order: Order): boolean {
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

export function isBalanced(text: string): boolean {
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

export function levelOrderNodes(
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

export function serializeTree(
  nodes: Array<{ value: number; left: number; right: number }>,
): Json[] {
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

export function inorder(nodes: Array<{ value: number; left: number; right: number }>): number[] {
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

export function directedAcyclic(
  n: number,
  edges: ReadonlyArray<readonly [number, number]>,
): boolean {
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

export function flatInts(value: Json | undefined): number[] {
  if (typeof value === 'number' && Number.isInteger(value)) return [value];
  if (Array.isArray(value)) return value.flatMap((entry) => flatInts(entry));
  if (isRecord(value)) return Object.values(value).flatMap((entry) => flatInts(entry));
  return [];
}

export function treeSlots(value: Json | undefined): number[] {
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

export function lengthOf(value: Json | undefined): number | null {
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
