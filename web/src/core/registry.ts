/**
 * Plugin registry — loads animations by ID from the in-repo
 * `@linear-anim/animations` package.
 *
 * The 1:1 fallback reads the boot-loaded plugin-meta summary, never the full
 * `_generated/pluginMeta` table (callers only need id and title).
 */
import type { ProblemPlugin } from './types';
import type { PluginGroup } from '@linear-anim/animations';
import problemVariants from '@linear-anim/animations/problemVariants.json';
import { PACK_VARIANTS } from '@/lib/_generated/catalogBoot';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { once } from '@/lib/utils/pureMemo';
import { getPackProblemSummary, PLUGIN_META_SUMMARY } from './pluginMetaSummary';

export type { PluginMetaEntry } from './pluginMetaLookup';
export type { PluginGroup };

function normalizePluginId(id: string): string {
  return id.trim().toLowerCase();
}

type AnimationSummary = { id: string; title: string; variant?: string };
type VariantEntry = { animations: readonly string[]; labels?: Readonly<Record<string, string>> };
const variants: Readonly<Record<string, VariantEntry>> = problemVariants.variants;
const packVariants = new Map(PACK_VARIANTS.map((variant) => [variant.problemId, variant]));
const problemIdByAnimation = new Map(
  Object.entries(variants).flatMap(([problemId, entry]) =>
    entry.animations.map((animationId) => [animationId, problemId] as const),
  ),
);
for (const [problemId, entry] of packVariants) {
  for (const animationId of entry.animations) problemIdByAnimation.set(animationId, problemId);
}

/** Ordered animations for a problem — >1 means it has variants. Falls back to
 *  the single self-referencing animation for 1:1 problems / unknown ids. */
export function getProblemAnimations(problemId: string): AnimationSummary[] {
  const id = normalizePluginId(problemId);
  // Own keys only: board cards and URLs supply the id, and a plain lookup
  // answers `constructor` with a prototype member that reads as an animation.
  const packEntry = packVariants.get(id);
  const entry = packEntry ?? (hasOwn(variants, id) ? variants[id] : undefined);
  const preferred = packEntry ? (packEntry.default ?? id) : undefined;
  const animationIds =
    preferred && entry
      ? [preferred, ...entry.animations.filter((animationId) => animationId !== preferred)]
      : (entry?.animations ?? [id]);
  return animationIds
    .map((animationId): AnimationSummary | undefined => {
      const summary =
        getPackProblemSummary(animationId) ??
        (hasOwn(PLUGIN_META_SUMMARY, animationId) ? PLUGIN_META_SUMMARY[animationId] : undefined);
      if (!summary) return undefined;
      const variant = entry?.labels?.[animationId];
      return { id: animationId, title: summary.t, ...(variant ? { variant } : {}) };
    })
    .filter((animation): animation is AnimationSummary => animation !== undefined);
}

/** The problem an animation belongs to (its own id when 1:1). */
export function problemIdFor(animationId: string): string {
  const id = normalizePluginId(animationId);
  return problemIdByAnimation.get(id) ?? id;
}

const MAX_LOADED_PLUGINS = 8;
const pluginLoaderState = once(() => ({
  loaded: new Map<string, ProblemPlugin<any, any>>(),
  pending: new Map<string, Promise<ProblemPlugin<any, any> | undefined>>(),
}));

/** The full plugin implementation, loaded by animation ID. */
export function loadPlugin(id: string): Promise<ProblemPlugin<any, any> | undefined> {
  const { loaded, pending } = pluginLoaderState();
  const pluginId = normalizePluginId(id);
  const cached = loaded.get(pluginId);
  if (cached) {
    loaded.delete(pluginId);
    loaded.set(pluginId, cached);
    return Promise.resolve(cached);
  }
  const inFlight = pending.get(pluginId);
  if (inFlight) return inFlight;

  // Pack problems list their summary at boot; the packs themselves load here, on first open.
  const request = (
    getPackProblemSummary(pluginId)
      ? import('./packAnimations')
          .then(({ loadPackAnimation }) => loadPackAnimation(pluginId))
          .then((plugin) => {
            if (plugin.meta.id !== pluginId)
              throw new Error(`Pack animation ${pluginId} loaded ${plugin.meta.id}`);
            return plugin;
          })
      : import('@linear-anim/animations').then(({ loadAnimation }) => loadAnimation(pluginId))
  )
    .then((plugin) => {
      if (plugin) {
        loaded.set(pluginId, plugin);
        if (loaded.size > MAX_LOADED_PLUGINS) loaded.delete(loaded.keys().next().value!);
      }
      return plugin;
    })
    .finally(() => {
      if (pending.get(pluginId) === request) pending.delete(pluginId);
    });
  pending.set(pluginId, request);
  return request;
}

/** A plugin only if already loaded (sync, no fetch). */
export function getLoadedPlugin(id: string): ProblemPlugin<any, any> | undefined {
  const { loaded } = pluginLoaderState();
  const pluginId = normalizePluginId(id);
  const plugin = loaded.get(pluginId);
  // A sync hit is a use too (the studio reads its plugin here on every
  // render); without the bump the plugin on screen was the first evicted.
  if (plugin) {
    loaded.delete(pluginId);
    loaded.set(pluginId, plugin);
  }
  return plugin;
}
