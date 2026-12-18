import {
  type Json,
  type JsonRecord,
  type Rng,
  type Order,
  type IntSchema,
  type FloatSchema,
  type StringSchema,
  type TreeSchema,
  type GraphSchema,
  type ArraySchema,
  type ObjectSchema,
  type Schema,
  UnsupportedInput,
  isRecord,
  typeOf,
  jsonKey,
  isOrdered,
  isBalanced,
  levelOrderNodes,
  serializeTree,
  inorder,
  flatInts,
  treeSlots,
  lengthOf,
} from './lib/hiddenCaseSchema';

export {
  seededRng,
  mineSchema,
  withTreeSlotSelectors,
  type Rng,
  type Order,
  type IntSchema,
  type FloatSchema,
  type StringSchema,
  type TemplateRun,
  type TreeSchema,
  type GraphSchema,
  type EdgeListSchema,
  type ArraySchema,
  type ObjectSchema,
  type Schema,
  type Relation,
} from './lib/hiddenCaseSchema';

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
