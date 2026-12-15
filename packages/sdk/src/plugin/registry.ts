import type { LanguageAdapterSpec, LinearPadPluginPack } from './types.js';
import { validatePluginPack } from './validators.js';

export interface PluginPackEntry {
  source: string;
  pack: LinearPadPluginPack;
}

/**
 * A module built into the host app, such as Linear Pad's `jobs` or `billing`.
 * Packs may name it in `requires`, no pack may take its ID, and it is active
 * while its host `flag` is on.
 */
export interface HostModuleSpec {
  id: string;
  /** Host flag key that switches the module, read with `isFlagEnabled`. */
  flag: string;
}

export interface ModuleRegistryOptions {
  /** Language IDs the host editor already owns. */
  reservedLanguages?: readonly string[];
  /** Host modules packs may require; `isPackActive` also answers for them. */
  hostModules?: readonly HostModuleSpec[];
}

export function buildPluginRegistry(
  entries: readonly PluginPackEntry[],
  reservedLanguages: readonly string[] = [],
) {
  return buildModuleRegistry(entries, { reservedLanguages });
}

/**
 * `buildPluginRegistry` for a host with built-in modules: packs may name a host
 * module in `requires`, and `isPackActive(id)` reports a host module as active
 * while its flag is on.
 */
export function buildModuleRegistry(
  entries: readonly PluginPackEntry[],
  { reservedLanguages = [], hostModules = [] }: ModuleRegistryOptions = {},
) {
  const packs = new Map<string, LinearPadPluginPack>();
  const languages = new Map<string, LanguageAdapterSpec>();
  const owners = new Map<string, string>();
  const host = new Map<string, HostModuleSpec>();
  for (const module of hostModules) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(module.id) || !module.flag.trim())
      throw new Error(`host module "${module.id}" needs a kebab-case ID and a flag`);
    if (host.has(module.id)) throw new Error(`host module "${module.id}" is declared twice`);
    host.set(module.id, Object.freeze({ ...module }));
  }

  function claim(kind: string, id: string, source: string) {
    const key = `${kind}:${id}`;
    const owner = owners.get(key);
    if (owner !== undefined)
      throw new Error(`${source}: duplicate ${kind} "${id}" (already declared by ${owner})`);
    owners.set(key, source);
  }

  for (const id of new Set(reservedLanguages)) claim('language', id, 'the built-in editor');
  for (const { source, pack } of [...entries].sort((a, b) =>
    a.source.localeCompare(b.source, 'en'),
  )) {
    const validation = validatePluginPack(pack);
    if (!validation.ok) throw new Error(`${source}: ${validation.errors.join('; ')}`);
    if (host.has(pack.id))
      throw new Error(
        `${source}: pack ID "${pack.id}" is reserved by the host's "${pack.id}" module`,
      );
    registerPackClaims(pack, source, claim, languages);
    packs.set(
      pack.id,
      Object.freeze({
        ...pack,
        ...(pack.requires === undefined ? {} : { requires: Object.freeze([...pack.requires]) }),
      }),
    );
  }

  const packIDs = [...packs.keys()].sort();
  const sourceOf = (id: string) => owners.get(`pack:${id}`) ?? id;
  // Namespaces with the shorter ID followed by a hyphen sort together.
  for (let i = 1; i < packIDs.length; i += 1) {
    const other = packIDs[i - 1]!;
    const id = packIDs[i]!;
    if (id.startsWith(`${other}-`)) {
      throw new Error(
        `${sourceOf(id)}: pack "${id}" overlaps pack "${other}" from ${sourceOf(other)}; one pack ID must not start with the other's ID and a hyphen`,
      );
    }
  }
  const languageList = Object.freeze([
    ...new Map([...languages.values()].map((adapter) => [adapter.id, adapter])).values(),
  ]);
  const ordered = orderByRequires(packs, host, sourceOf);

  return {
    /** Every pack, each listed after the packs it `requires`. */
    packs: Object.freeze(ordered),
    languages: languageList,
    getLanguageAdapter(id: string): LanguageAdapterSpec | undefined {
      return languages.get(id.trim().toLowerCase());
    },
    /**
     * True when the pack is installed and every module it requires is active; a
     * host module is active while its flag is on.
     */
    isPackActive(id: string, isFlagEnabled: (key: string) => boolean): boolean {
      return packIsActive(id, packs, host, isFlagEnabled);
    },
  };
}

function registerPackClaims(
  pack: LinearPadPluginPack,
  source: string,
  claim: (kind: string, id: string, source: string) => void,
  languages: Map<string, LanguageAdapterSpec>,
): void {
  claim('pack', pack.id, source);
  const animationIds = new Set((pack.problems ?? []).map(({ meta }) => meta.id));
  for (const problem of pack.problems ?? []) claim('animation', problem.meta.id, source);
  for (const variant of pack.variants ?? []) {
    claim('variant group', variant.problemId, source);
    for (const id of variant.animations) {
      if (!animationIds.has(id))
        throw new Error(
          `${source}: variant "${variant.problemId}" references undeclared animation "${id}"`,
        );
      claim('variant animation', id, source);
    }
  }
  for (const language of pack.languages ?? []) {
    for (const id of [language.id, ...(language.aliases ?? [])]) {
      claim('language', id, source);
      languages.set(id, language);
    }
  }
}

function packIsActive(
  id: string,
  packs: ReadonlyMap<string, LinearPadPluginPack>,
  host: ReadonlyMap<string, HostModuleSpec>,
  isFlagEnabled: (key: string) => boolean,
): boolean {
  const memo = new Map<string, boolean>();
  const stack: { id: string; requires: readonly string[]; next: number }[] = [];
  let current = id;
  for (;;) {
    let active = memo.get(current);
    if (active === undefined) {
      const hostModule = host.get(current);
      const pack = packs.get(current);
      active = hostModule
        ? isFlagEnabled(hostModule.flag)
        : Boolean(pack);
      const requires = pack?.requires;
      if (active && requires?.length) {
        stack.push({ id: current, requires, next: 1 });
        current = requires[0]!;
        continue;
      }
      memo.set(current, active);
    }

    const parent = stack[stack.length - 1];
    if (!parent) return active;
    if (active && parent.next < parent.requires.length) {
      current = parent.requires[parent.next++]!;
      continue;
    }
    stack.pop();
    memo.set(parent.id, active);
    current = parent.id;
  }
}

/**
 * Depth-first topological order; ties keep the existing (source) order. Host
 * modules are always loaded, so a requirement on one needs no place in it.
 */
function orderByRequires(
  packs: ReadonlyMap<string, LinearPadPluginPack>,
  host: ReadonlyMap<string, HostModuleSpec>,
  sourceOf: (id: string) => string,
): LinearPadPluginPack[] {
  const out: LinearPadPluginPack[] = [];
  const state = new Map<string, 'visiting' | 'done'>();
  const stack: { pack: LinearPadPluginPack; next: number }[] = [];
  const visit = (pack: LinearPadPluginPack) => {
    state.set(pack.id, 'visiting');
    stack.push({ pack, next: 0 });
  };
  for (const root of packs.values()) {
    if (state.has(root.id)) continue;
    visit(root);
    while (stack.length > 0) {
      const frame = stack[stack.length - 1]!;
      const pack = frame.pack;
      const required = pack.requires?.[frame.next++];
      if (required === undefined) {
        stack.pop();
        state.set(pack.id, 'done');
        out.push(pack);
        continue;
      }
      if (host.has(required)) continue;
      const seen = state.get(required);
      if (seen === 'done') continue;
      if (seen === 'visiting') {
        const start = stack.findIndex(({ pack }) => pack.id === required);
        const cycle = [...stack.slice(start).map(({ pack }) => pack.id), required].join(' → ');
        throw new Error(`${sourceOf(required)}: pack requires form a cycle (${cycle})`);
      }
      const dependency = packs.get(required);
      if (!dependency)
        throw new Error(
          `${sourceOf(pack.id)}: pack "${pack.id}" requires "${required}", which is not installed`,
        );
      visit(dependency);
    }
  }
  return out;
}
