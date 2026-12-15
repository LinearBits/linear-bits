import type { ComponentType } from 'react';
import {
  definePlugin,
  type Frame,
  type InspectorProps,
  type PluginMeta,
  type PluginViewProps,
  type ProblemPlugin,
  type SampleInput,
} from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizStage } from '@linear-anim/runtime';
import type { PublicAnimationMeta } from './publicMeta';

export type { PublicAnimationMeta } from './publicMeta';

type PublicConceptState = { meta: PublicAnimationMeta };

function publicMeta(meta: PublicAnimationMeta): PluginMeta {
  return {
    id: meta.id,
    title: meta.title,
    difficulty: (meta.difficulty || 'Medium') as PluginMeta['difficulty'],
    tags: meta.tags,
    summary: meta.summary,
  };
}

function conceptRecord(meta: PublicAnimationMeta): Frame<PublicConceptState>[] {
  return [
    {
      move: { type: 'OVERVIEW', note: meta.title, caption: meta.summary },
      state: { meta },
    },
  ];
}

function ConceptView({ frame }: PluginViewProps<PublicConceptState>) {
  return (
    <VizStage>
      <section className="flex h-full flex-col justify-center gap-3 p-5">
        <p className="text-sm font-semibold">{frame.state.meta.title}</p>
        <p className="text-sm text-ink2">{frame.state.meta.summary}</p>
      </section>
    </VizStage>
  );
}

function ConceptInspector({ frame }: InspectorProps<PublicConceptState>) {
  if (!frame) return <VizInspector />;
  return (
    <VizInspector>
      <VizInspector>
        <VizStatRow k="difficulty" v={frame.state.meta.difficulty} />
        <VizStatRow k="category" v={frame.state.meta.category ?? '—'} />
      </VizInspector>
    </VizInspector>
  );
}

export function genericPlugin(meta: PublicAnimationMeta): ProblemPlugin<any, any> {
  const inputs: SampleInput<PublicAnimationMeta>[] = [
    { id: 'overview', label: 'Overview', value: meta },
  ];
  return definePlugin({
    meta: publicMeta(meta),
    inputs,
    record: conceptRecord,
    View: ConceptView,
    Inspector: ConceptInspector,
    verdict: () => ({ ok: true, label: meta.difficulty.toLowerCase() }),
  });
}
export function simulatorPlugin(
  meta: PublicAnimationMeta,
  simulator?:
    | {
        inputs: SampleInput<any>[];
        record: (input: any) => Frame<any>[];
        View: ComponentType<PluginViewProps<any>>;
        Inspector?: ComponentType<InspectorProps<any>>;
        verdict?: (frames: Frame<any>[]) => { ok: boolean; label: string };
      }
    | undefined,
): ProblemPlugin<any, any> {
  if (!simulator) return genericPlugin(meta);
  return definePlugin({
    meta: publicMeta(meta),
    inputs: simulator.inputs,
    record: simulator.record,
    View: simulator.View,
    ...(simulator.Inspector ? { Inspector: simulator.Inspector } : {}),
    verdict: simulator.verdict ?? (() => ({ ok: true, label: meta.difficulty.toLowerCase() })),
  });
}
