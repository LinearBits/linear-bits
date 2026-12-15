import {
  definePlugin,
  type PluginCode,
  type PluginMeta,
  type ProblemPlugin,
} from '@linear-anim/runtime';
import { isAlgorithmCanvasView } from '../canvas';
import type { AlternativeApproach } from './alternativeApproaches';
import { completeJavaSource } from './javaSource';
import { alternativeAnimationId } from './prepAlternativeIds';
import { SceneInspector } from './prepScene';
import type { AlternativeSimulator, ProblemSimulator } from './simulators/types';

/** What an alternate replay borrows from the problem it belongs to. */
export type AlternativeOwner = Pick<
  PluginMeta,
  'id' | 'title' | 'difficulty' | 'tags' | 'summary'
> & {
  number?: string | undefined;
  /** Imported Go variants: an approach without its own `go` falls back to its file here. */
  variants?: readonly { file: string; text: string }[];
};

/**
 * The replay of one alternate solution. It shares the problem's example inputs
 * (unless the alternate brings its own) and carries only that method's code, in
 * every port it ships, so the code column walks the same source the board does.
 */
export function makeAlternativePlugin(
  owner: AlternativeOwner,
  approach: AlternativeApproach,
  alt: AlternativeSimulator,
  sim?: {
    inputs?: ProblemSimulator['inputs'] | undefined;
    verdict?: ProblemSimulator['verdict'] | undefined;
  },
): ProblemPlugin<any, any> {
  const goText = approach.go ?? owner.variants?.find((v) => v.file === approach.goFile)?.text;
  const port = (text: string, lang: string, file: string): PluginCode => ({
    text,
    lang,
    file,
    approachId: approach.id,
    approachLabel: approach.label,
    role: 'primary',
  });
  const ports: PluginCode[] = [
    ...(goText ? [port(goText, 'go', `variants/${approach.goFile}`)] : []),
    ...(approach.python ? [port(approach.python, 'python', `variants/${approach.id}.py`)] : []),
    ...(approach.java
      ? [port(completeJavaSource(approach.java), 'java', `variants/${approach.id}.java`)]
      : []),
  ];
  const View = alt.View;
  return definePlugin<any, any>({
    meta: {
      id: alternativeAnimationId(owner.id, approach.id),
      title: owner.title,
      ...(owner.number ? { number: owner.number } : {}),
      difficulty: owner.difficulty,
      tags: owner.tags,
      summary: owner.summary,
      timeComplexity: alt.time,
      spaceComplexity: alt.space,
      ...(alt.deltaInCanvas ? { deltaInCanvas: true } : {}),
      ...(isAlgorithmCanvasView(View) ? { selfFitCanvas: true } : {}),
    },
    inputs: alt.inputs ?? sim?.inputs ?? [],
    record: alt.record,
    View,
    Inspector: alt.Inspector ?? SceneInspector,
    verdict: alt.verdict ?? sim?.verdict ?? (() => ({ ok: true, label: approach.label })),
    ...(ports[0] ? { code: ports[0] } : {}),
    extraCode: ports.slice(1),
  });
}
