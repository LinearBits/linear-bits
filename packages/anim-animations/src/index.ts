import type { ProblemPlugin } from '@linear-anim/runtime';
import { curatedPluginModules } from './curated.generated';
import { ALTERNATIVE_APPROACHES } from './imported/alternativeApproaches';
import { CORE_COMPLETION_PORTS } from './imported/ports/coreCompletion';
import { completeJavaSource } from './imported/javaSource';
import { GENERATED_RUNNER_CASES } from './imported/runnerCases.generated';

/**
 * Plugin groups & lazy loading (#code-split).
 *
 * Catalog metadata is served from packages/animations/manifest.json (built by
 * `npm run build:manifest`). The learning app regenerates its pluginMeta from
 * that file via `npm run build-plugin-meta` in linear-bits.
 *
 * `curated` problems are hand-authored under src/<id>/ and kept in the entry
 * bundle via `curated.generated.ts`. The large groups — `imported` (reference
 * library) and `prep` — each live behind a dynamic import() so Rollup emits a
 * separate chunk.
 *
 * To add a curated problem: create src/<id>/index.tsx exporting a `*Plugin`
 * constant, then run `npm run build:manifest` (no edits to this file needed).
 */
export type PluginGroup = 'curated' | 'imported' | 'prep';

export const PLUGIN_GROUPS: PluginGroup[] = ['curated', 'imported', 'prep'];

/** Hand-authored problems, statically linked into the entry bundle. */
const withCoreLanguagePorts = (plugin: ProblemPlugin<any, any>): ProblemPlugin<any, any> => {
  const ports = CORE_COMPLETION_PORTS[plugin.meta.id];
  const primaryApproachLabel = plugin.code?.approachLabel ?? 'Primary approach';
  const code = plugin.code
    ? {
        ...plugin.code,
        approachId: plugin.code.approachId ?? 'primary',
        approachLabel: primaryApproachLabel,
        role: plugin.code.role ?? 'primary',
      }
    : undefined;
  const languages = new Set([code?.lang, ...(plugin.extraCode ?? []).map((file) => file.lang)]);
  const extraCode = (plugin.extraCode ?? []).map((file) => {
    const support = /(?:^|[._-])test(?:[._-]|$)|_test\.go$/i.test(file.file ?? '');
    return {
      ...file,
      ...(support
        ? { role: file.role ?? 'support' }
        : {
            approachId: file.approachId ?? 'primary',
            approachLabel: file.approachLabel ?? primaryApproachLabel,
            role: file.role ?? 'primary',
          }),
    };
  });
  if (ports?.python && !languages.has('python')) {
    extraCode.push({
      text: ports.python,
      lang: 'python',
      file: 'solution.py',
      approachId: 'primary',
      approachLabel: primaryApproachLabel,
      role: 'primary',
    });
  }
  if (ports?.java && !languages.has('java')) {
    extraCode.push({
      text: ports.java,
      lang: 'java',
      file: 'Solution.java',
      approachId: 'primary',
      approachLabel: primaryApproachLabel,
      role: 'primary',
    });
  }
  for (const alternative of ALTERNATIVE_APPROACHES[plugin.meta.id] ?? []) {
    if (alternative.go) {
      extraCode.push({
        text: alternative.go,
        lang: 'go',
        file: `variants/${alternative.goFile}`,
        approachId: alternative.id,
        approachLabel: alternative.label,
        role: 'alternative',
      });
    }
    extraCode.push({
      text: alternative.python,
      lang: 'python',
      file: `variants/${alternative.id}.py`,
      approachId: alternative.id,
      approachLabel: alternative.label,
      role: 'alternative',
    });
    extraCode.push({
      text: completeJavaSource(alternative.java),
      lang: 'java',
      file: `variants/${alternative.id}.java`,
      approachId: alternative.id,
      approachLabel: alternative.label,
      role: 'alternative',
    });
  }
  return {
    ...plugin,
    ...(code ? { code } : {}),
    extraCode,
    runnerCases: plugin.runnerCases ?? GENERATED_RUNNER_CASES[plugin.meta.id],
  };
};

export const curatedPlugins: ProblemPlugin<any, any>[] =
  curatedPluginModules.map(withCoreLanguagePorts);

/**
 * Per-group loaders. `curated` resolves synchronously; the generated groups are
 * dynamic import()s so their manifests + factories land in their own chunk.
 * Prep tier is exposed via `./prep` (canonical) which re-exports `./imported/prep`.
 */
export const GROUP_LOADERS: Record<PluginGroup, () => Promise<ProblemPlugin<any, any>[]>> = {
  curated: async () => curatedPlugins,
  imported: () => import('./imported').then((m) => m.loadImportedPlugins()),
  prep: async () => {
    const runtime = await import('./imported/runtimePrep');
    const { PREP_DATA } = await import('./imported/prepManifest');
    const plugins = await Promise.all(
      PREP_DATA.map((problem) => runtime.loadPrepAnimation(problem.id)),
    );
    return plugins.filter((plugin): plugin is ProblemPlugin<any, any> => plugin !== undefined);
  },
};

/**
 * Insight jigsaw for design problems — consumed directly by the linear-learn
 * studio canvas as its own node. Deliberately a static export: the component
 * plus its registry are a few KB and independent of the plugin group chunks.
 */
export {
  DesignJigsaw,
  hasDesignJigsaw,
} from './imported/prepSimulators/designDiagrams/DesignJigsaw';

/** React Flow algorithm canvas helpers — learn studio uses the fit detector. */
export { isAlgorithmCanvasView, markAlgorithmCanvasView } from './canvas';

/**
 * Mermaid design blueprints — pure data (mermaid sources per problem). The
 * renderer node lives in the learn app, which owns the `mermaid` dependency.
 */
export {
  getDesignMermaid,
  hasDesignMermaid,
  type DesignMermaidPage,
  type DesignMermaidSpec,
} from './imported/prepSimulators/designDiagrams/mermaidRegistry';
