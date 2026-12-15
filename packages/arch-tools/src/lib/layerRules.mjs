// Generic layer-rule algorithms shared by every app gate. They take the app's
// layer data as arguments; each app (e.g. linear-bits/web/scripts/lib/layers.mjs)
// owns its own LAYER_ALLOW, slice edges and debt tables and binds its defaults.

/**
 * Inverse of a sub-layer allow map.
 * @param {Record<string, string[]>} allowMap
 * @param {string[]} universal
 * @returns {Record<string, string[]>}
 */
export function buildSubLayerForbiddenMap(allowMap, universal = []) {
  const allLayers = Object.keys(allowMap);
  const forbidden = {};
  for (const [layer, allowed] of Object.entries(allowMap)) {
    const permitted = new Set([layer, ...allowed, ...universal]);
    forbidden[layer] = allLayers.filter((target) => !permitted.has(target));
  }
  return forbidden;
}

/**
 * Inverse of a layer allow-map: the layers each layer must not import.
 * @param {Record<string, string[]>} allow
 * @param {string[]} [universal] Directories every layer may import.
 * @returns {Record<string, string[]>}
 */
export function forbiddenMapOf(allow, universal = []) {
  const layers = Object.keys(allow);
  const forbidden = {};
  for (const [layer, allowed] of Object.entries(allow)) {
    const permitted = new Set([layer, ...allowed, ...universal]);
    forbidden[layer] = layers.filter((target) => !permitted.has(target));
  }
  return forbidden;
}

/**
 * The cycle groups of a layer allow-map: every set of two or more layers that
 * can reach each other (plus any layer allowed to import itself), once the
 * excepted `from -> to` edges are removed. An order has none.
 *
 * @param {Record<string, string[]>} allow
 * @param {string[]} exceptedEdges
 * @returns {{ layers: string[], edges: string[] }[]}
 */
export function layerCycleGroups(allow, exceptedEdges = []) {
  const excepted = new Set(exceptedEdges);
  const nodes = Object.keys(allow);
  const next = (node) =>
    (allow[node] ?? []).filter((to) => to in allow && !excepted.has(`${node} -> ${to}`));

  // Tarjan's strongly connected components.
  const index = new Map();
  const low = new Map();
  const stack = [];
  const onStack = new Set();
  const groups = [];
  const visit = (node) => {
    index.set(node, index.size);
    low.set(node, index.get(node));
    stack.push(node);
    onStack.add(node);
    for (const to of next(node)) {
      if (!index.has(to)) {
        visit(to);
        low.set(node, Math.min(low.get(node), low.get(to)));
      } else if (onStack.has(to)) {
        low.set(node, Math.min(low.get(node), index.get(to)));
      }
    }
    if (low.get(node) !== index.get(node)) return;
    const members = [];
    let member;
    do {
      member = stack.pop();
      onStack.delete(member);
      members.push(member);
    } while (member !== node);
    if (members.length > 1 || next(node).includes(node)) groups.push(members);
  };
  for (const node of nodes) if (!index.has(node)) visit(node);

  return groups.map((members) => {
    const inGroup = new Set(members);
    const layers = nodes.filter((node) => inGroup.has(node));
    return {
      layers,
      edges: layers.flatMap((from) =>
        next(from)
          .filter((to) => inGroup.has(to))
          .map((to) => `${from} -> ${to}`),
      ),
    };
  });
}

/**
 * Judges a layer allow-map as an order, given its named upward exceptions and
 * the measured number of importing files per `from -> to` edge.
 *
 * `cycles` are the groups no exception covers. `exceptionProblems` are entries
 * that no longer describe the tree: `unknown` (the allow-map dropped the edge),
 * `not-cyclic` (the edge closes no cycle), `stale` (no importing file left),
 * `grew` and `shrank` (the count moved off the recorded one).
 *
 * @param {{
 *   allow?: Record<string, string[]>,
 *   exceptions?: { edge: string, files: number, why?: string }[],
 *   importingFiles?: Record<string, number>,
 * }} [input]
 */
export function checkLayerOrder({ allow, exceptions = [], importingFiles }) {
  const edges = exceptions.map((entry) => entry.edge);
  const cycles = layerCycleGroups(allow, edges);
  const fullGroups = layerCycleGroups(allow);
  const exceptionProblems = [];
  const seen = new Set();
  for (const { edge, files } of exceptions) {
    const [from, to] = edge.split(' -> ');
    const measured = importingFiles?.[edge] ?? 0;
    if (seen.has(edge)) {
      exceptionProblems.push({ edge, kind: 'duplicate', recorded: files, measured });
      continue;
    }
    seen.add(edge);
    if (!to || !allow[from]?.includes(to)) {
      exceptionProblems.push({ edge, kind: 'unknown', recorded: files, measured });
    } else if (!fullGroups.some((group) => group.edges.includes(edge))) {
      exceptionProblems.push({ edge, kind: 'not-cyclic', recorded: files, measured });
    } else if (importingFiles && measured === 0) {
      exceptionProblems.push({ edge, kind: 'stale', recorded: files, measured });
    } else if (importingFiles && measured > files) {
      exceptionProblems.push({ edge, kind: 'grew', recorded: files, measured });
    } else if (importingFiles && measured < files) {
      exceptionProblems.push({ edge, kind: 'shrank', recorded: files, measured });
    }
  }
  return { cycles, exceptionProblems };
}

/**
 * Judges an app's relocated modules against the tree. `importers` maps each old path to
 * the non-test files importing it (`{ file, layer, spec }`); `exists` answers
 * whether a src-relative, extensionless module is on disk.
 *
 * @param {{
 *   relocated?: { from: string, to: string, legacyImporters: string[] }[],
 *   importers: Record<string, { file: string, layer: string, spec: string }[]>,
 *   exists: (module: string) => boolean,
 * }} input
 */
export function checkRelocatedModules({ relocated = [], importers, exists }) {
  const violations = [];
  const problems = [];
  for (const { from, to, legacyImporters } of relocated) {
    if (!exists(to)) {
      problems.push({ from, kind: 'missing-target', detail: to });
      continue;
    }
    if (!exists(from)) {
      problems.push({ from, kind: 'gone', detail: from });
      continue;
    }
    const uses = importers[from] ?? [];
    const legacy = new Set(legacyImporters);
    for (const use of uses) if (!legacy.has(use.layer)) violations.push({ ...use, from, to });
    const live = new Set(uses.map((use) => use.layer));
    for (const layer of legacyImporters) {
      if (!live.has(layer)) problems.push({ from, kind: 'stale-importer', detail: layer });
    }
  }
  return { violations, problems };
}

/**
 * Judges bidirectional pairs in a slice edge list against recorded debt
 * and optional measured `edgeFileCounts` (`{ [edge]: count }`).
 *
 * @param {{
 *   edges?: string[],
 *   debt?: Record<string, { aToB: number, bToA: number }>,
 *   edgeFileCounts?: Record<string, number>,
 * }} [input]
 */
export function checkBidirectionalSliceEdges({ edges = [], debt = {}, edgeFileCounts } = {}) {
  const edgeSet = new Set(edges);
  const livePairs = new Map();
  for (const edge of edgeSet) {
    const [a, b] = edge.split(' -> ');
    if (!a || !b) continue;
    if (a < b && edgeSet.has(`${b} -> ${a}`)) {
      livePairs.set(`${a} <-> ${b}`, { a, b });
    }
  }

  const newPairs = [];
  const problems = [];

  for (const pairKey of [...livePairs.keys()].sort()) {
    if (!Object.hasOwn(debt, pairKey)) {
      const { a, b } = livePairs.get(pairKey);
      newPairs.push({
        pair: pairKey,
        aToB: edgeFileCounts?.[`${a} -> ${b}`] ?? null,
        bToA: edgeFileCounts?.[`${b} -> ${a}`] ?? null,
      });
    }
  }

  for (const [pairKey, recorded] of Object.entries(debt)) {
    const live = livePairs.get(pairKey);
    if (!live) {
      problems.push({ pair: pairKey, kind: 'stale', recorded, measured: null });
      continue;
    }
    if (!edgeFileCounts) continue;
    const measured = {
      aToB: edgeFileCounts[`${live.a} -> ${live.b}`] ?? 0,
      bToA: edgeFileCounts[`${live.b} -> ${live.a}`] ?? 0,
    };
    if (measured.aToB > recorded.aToB || measured.bToA > recorded.bToA) {
      problems.push({ pair: pairKey, kind: 'grew', recorded, measured });
    } else if (measured.aToB < recorded.aToB || measured.bToA < recorded.bToA) {
      problems.push({ pair: pairKey, kind: 'shrank', recorded, measured });
    }
  }

  return { newPairs, problems };
}
