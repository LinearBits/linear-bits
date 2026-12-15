/**
 * Cycle detection over the *emitted chunk* graph, not the source module graph.
 *
 * `check:circular` reads sources and is blind to this: chunk splitting can take
 * two acyclic modules and put them in chunks that import each other. ESM then
 * runs one chunk's body while the other is still initialising, and every
 * top-level read across that edge sees `undefined` — a blank page for every
 * visitor, from a build where nothing else looks wrong.
 *
 * Only STATIC edges count. `import("./x.js")` is fetched later, on its own tick,
 * and cannot starve an initialiser, so treating dynamic edges as cycles would
 * flag most of the build.
 */

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** `import … from "./x.js"`, `import "./x.js"` — but never `import("./x.js")`. */
const STATIC_IMPORT = /\bimport\s*(?:[\w*{}\s,$]*?\s*from\s*)?["']([^"']+\.js)["']/g;
/** `export * from "./x.js"` / `export { a } from "./x.js"` — also an eager edge. */
const STATIC_EXPORT_FROM =
  /\bexport\s*(?:\*(?:\s*as\s+[\w$]+)?|\{[^}]*\})\s*from\s*["']([^"']+\.js)["']/g;

export function readChunkGraph(assetsDir) {
  const graph = new Map();
  for (const entry of readdirSync(assetsDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
    const code = readFileSync(path.join(assetsDir, entry.name), 'utf8');
    const dependencies = new Set();
    for (const pattern of [STATIC_IMPORT, STATIC_EXPORT_FROM]) {
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(code))) {
        const specifier = match[1];
        if (!specifier.startsWith('./') && !specifier.startsWith('../')) continue;
        dependencies.add(path.basename(specifier));
      }
    }
    graph.set(entry.name, dependencies);
  }
  return graph;
}

/** Tarjan; returns every strongly connected component larger than one chunk. */
export function findChunkCycles(graph) {
  const index = new Map();
  const lowlink = new Map();
  const onStack = new Set();
  const stack = [];
  const cycles = [];
  let counter = 0;

  // Iterative: the chunk graph is ~1100 nodes deep enough to blow the stack.
  for (const start of graph.keys()) {
    if (index.has(start)) continue;
    const work = [{ node: start, children: [...(graph.get(start) ?? [])], at: 0 }];
    index.set(start, counter);
    lowlink.set(start, counter);
    counter += 1;
    stack.push(start);
    onStack.add(start);

    while (work.length > 0) {
      const frame = work[work.length - 1];
      if (frame.at < frame.children.length) {
        const child = frame.children[frame.at];
        frame.at += 1;
        if (!graph.has(child)) continue;
        if (!index.has(child)) {
          index.set(child, counter);
          lowlink.set(child, counter);
          counter += 1;
          stack.push(child);
          onStack.add(child);
          work.push({ node: child, children: [...(graph.get(child) ?? [])], at: 0 });
        } else if (onStack.has(child)) {
          lowlink.set(frame.node, Math.min(lowlink.get(frame.node), index.get(child)));
        }
        continue;
      }
      work.pop();
      const parent = work[work.length - 1];
      if (parent) {
        lowlink.set(parent.node, Math.min(lowlink.get(parent.node), lowlink.get(frame.node)));
      }
      if (lowlink.get(frame.node) === index.get(frame.node)) {
        const component = [];
        let popped;
        do {
          popped = stack.pop();
          onStack.delete(popped);
          component.push(popped);
        } while (popped !== frame.node);
        if (component.length > 1) cycles.push(component.sort());
      }
    }
  }
  return cycles;
}

export function appChunkCycles(assetsDir) {
  return findChunkCycles(readChunkGraph(assetsDir));
}
