import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { readChunkGraph } from './chunk-cycles.mjs';

const SHELL_ENTRY = /^ErpShellEntry-[\w-]+\.js$/;
const LAZY_IMPORT = /\bimport\(\s*["'`](\.\/[^"'`]+\.js)["'`]\s*\)/g;
/** Chunks holding ERP module definitions and screens (`viteErpSuites.mts`). */
const ERP_DEFINITIONS = /^erp-(?:core|suite-[a-z-]+)-[\w-]+\.js$/;

/**
 * Import chains from the ERP shell (`ErpShellEntry` and the chunks it loads
 * lazily: sidebar, app launcher, `⌘K` sync) to a chunk of ERP definitions.
 * The shell is on every Learn and Jobs page and reads the generated ERP menu;
 * one static import that reaches `erp-core` or an `erp-suite-*` chunk sends
 * every module definition to every visitor. Empty when the build has no ERP.
 */
export function erpShellChunkLeaks(assetsDir) {
  const entry = readdirSync(assetsDir).find((name) => SHELL_ENTRY.test(name));
  if (!entry) return [];
  const graph = readChunkGraph(assetsDir);
  const lazy = Array.from(
    readFileSync(path.join(assetsDir, entry), 'utf8').matchAll(LAZY_IMPORT),
    (match) => path.basename(match[1]),
  );
  const parent = new Map([[entry, null]]);
  for (const chunk of lazy) if (!parent.has(chunk)) parent.set(chunk, entry);
  const queue = [...parent.keys()];
  const leaks = [];
  while (queue.length > 0) {
    const chunk = queue.shift();
    if (ERP_DEFINITIONS.test(chunk)) {
      const chain = [];
      for (let at = chunk; at; at = parent.get(at)) chain.unshift(at);
      leaks.push(chain);
      continue;
    }
    for (const dependency of graph.get(chunk) ?? []) {
      if (parent.has(dependency)) continue;
      parent.set(dependency, chunk);
      queue.push(dependency);
    }
  }
  return leaks;
}
