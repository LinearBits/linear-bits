import { useEffect, useRef, useState } from 'react';
import type { ProblemSolutionsView } from '@/platform/api/contentApi';
import { solutionViewQuery } from '@/platform/api/queries/solutionViewQueries';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { problemContentIdForItem } from '@/lib/content/itemAliases';
import { SolutionViewConsent } from '@/surfaces/learning/learn/premium/SolutionViewConsent';
import { useSolutionViewGate } from '@/surfaces/learning/learn/premium/solutionViewGate';
import {
  ScribbleStepLayout,
  type ScribbleExplainer,
  type ScribbleStep,
} from '../ScribbleStepLayout';
import {
  ArraySceneView,
  CardsSceneView,
  GridSceneView,
  GrowthSceneView,
  StorySceneView,
} from './SpecScenes';
import { CodeSceneView, GraphSceneView, richText } from './SpecGraphAndCodeScenes';
import { PlotSceneView } from './PlotSceneView';
import type { CodeScene, ScribbleSpec, SpecScene, SpecStep } from './scribbleSpec';

function isFramed(
  scene: SpecScene,
): scene is Extract<SpecScene, { kind: 'array' | 'grid' | 'graph' | 'plot' }> {
  return (
    scene.kind === 'array' ||
    scene.kind === 'grid' ||
    scene.kind === 'graph' ||
    scene.kind === 'plot'
  );
}

export function frameCount(scene: SpecScene): number {
  return isFramed(scene) ? scene.frames.length : 1;
}

function frameHint(scene: SpecScene, frame: number): string | undefined {
  return isFramed(scene) ? scene.frames[frame]?.hint : undefined;
}

const PLAY_MS = 1900;

function resolveScribbleCode(
  view: ProblemSolutionsView | null,
  approachId: string | undefined,
): string {
  if (!view || view.locked || !view.solutions.length) return '';
  const isGo = (lang: string) => {
    const clean = lang.trim().toLowerCase();
    return clean === 'go' || clean === 'golang';
  };
  if (approachId) {
    const matchingApproach = view.solutions.filter((s) => s.approachId === approachId);
    const goMatch = matchingApproach.find((s) => isGo(s.language));
    if (goMatch?.code) return goMatch.code;
    if (matchingApproach[0]?.code) return matchingApproach[0].code;
  }
  const primaryGo = view.solutions.find((s) => s.isPrimary && isGo(s.language));
  if (primaryGo?.code) return primaryGo.code;
  const anyGo = view.solutions.find((s) => isGo(s.language));
  if (anyGo?.code) return anyGo.code;
  return view.solutions.find((s) => s.isPrimary)?.code ?? view.solutions[0]?.code ?? '';
}

function RedactedCodeSceneView({
  scene,
  itemId,
  approachId,
}: {
  scene: CodeScene;
  itemId: string;
  approachId?: string | undefined;
}) {
  const gate = useSolutionViewGate({ id: itemId });
  const guestQuery = useAccountQuery(
    gate.signedIn ? null : solutionViewQuery(problemContentIdForItem({ id: itemId }), itemId),
  );

  if (gate.signedIn && gate.needsConsent) {
    return <SolutionViewConsent gate={gate} title="Reference solution" />;
  }
  const view = gate.signedIn ? gate.data : (guestQuery.data ?? null);
  const code = resolveScribbleCode(view, approachId);
  if (!code) {
    return (
      <figure className="sx-code" aria-label="Reference code loading">
        <p className="text-[length:var(--fs-sm)] text-ink3">Loading reference solution…</p>
      </figure>
    );
  }
  return <CodeSceneView scene={{ ...scene, code }} />;
}

function SceneView({
  step,
  frame,
  intro,
  itemId,
  approachId,
}: {
  step: SpecStep;
  frame: number;
  intro: boolean;
  itemId: string;
  approachId?: string | undefined;
}) {
  const { scene, tone } = step;
  const hint = frameHint(scene, frame);
  const label = hint ? `${step.title}. ${hint}` : step.title;
  switch (scene.kind) {
    case 'story':
      return <StorySceneView scene={scene} tone={tone} label={label} />;
    case 'cards':
      return <CardsSceneView scene={scene} tone={tone} label={label} />;
    case 'growth':
      return <GrowthSceneView scene={scene} tone={tone} label={label} />;
    case 'array':
      return <ArraySceneView scene={scene} frame={frame} tone={tone} intro={intro} label={label} />;
    case 'grid':
      return <GridSceneView scene={scene} frame={frame} tone={tone} intro={intro} label={label} />;
    case 'graph':
      return <GraphSceneView scene={scene} frame={frame} tone={tone} intro={intro} label={label} />;
    case 'plot':
      return <PlotSceneView scene={scene} frame={frame} tone={tone} intro={intro} label={label} />;
    case 'code':
      if (!scene.code.trim()) {
        return <RedactedCodeSceneView scene={scene} itemId={itemId} approachId={approachId} />;
      }
      return <CodeSceneView scene={scene} />;
  }
}

/**
 * One spec step: the scene, its caption, and — when the scene has several
 * frames — a little player that steps through the algorithm's moves.
 */
function SpecStepView({
  step,
  autoPlay = false,
  itemId,
  approachId,
}: {
  step: SpecStep;
  autoPlay?: boolean;
  itemId: string;
  approachId?: string | undefined;
}) {
  const total = frameCount(step.scene);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(autoPlay && total > 1);
  const intro = useRef(true);
  if (frame !== 0) intro.current = false;

  useEffect(() => {
    if (!playing) return;
    if (frame >= total - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setFrame((value) => value + 1), PLAY_MS);
    return () => window.clearTimeout(timer);
  }, [frame, playing, total]);

  const go = (next: number) => {
    setPlaying(false);
    setFrame(Math.max(0, Math.min(total - 1, next)));
  };
  const hint = frameHint(step.scene, frame);

  const controls =
    total > 1 ? (
      <>
        <div className="sx-frames" role="group" aria-label="Moves">
          <button
            type="button"
            className="sx-frames__btn"
            onClick={() => go(frame - 1)}
            disabled={frame === 0}
            aria-label="Previous move"
          >
            ◀
          </button>
          <span className="sx-frames__count">
            move {frame + 1} / {total}
          </span>
          <button
            type="button"
            className="sx-frames__btn"
            onClick={() => go(frame + 1)}
            disabled={frame === total - 1}
            aria-label="Next move"
          >
            ▶
          </button>
        </div>
        <button
          type="button"
          className="sx-chip"
          data-tone={step.tone}
          aria-pressed={playing}
          onClick={() => {
            if (playing) {
              setPlaying(false);
              return;
            }
            if (frame >= total - 1) setFrame(0);
            setPlaying(true);
          }}
        >
          <span aria-hidden="true">{playing ? '■' : '▶'}</span>
          {playing ? 'Stop' : 'Play the moves'}
        </button>
        {hint ? (
          <p className="sx-caption__hint" aria-live="polite">
            {hint}
          </p>
        ) : null}
      </>
    ) : hint ? (
      <p className="sx-caption__hint">{hint}</p>
    ) : undefined;

  return (
    <ScribbleStepLayout
      title={step.title}
      scene={
        <SceneView
          step={step}
          frame={frame}
          intro={intro.current}
          itemId={itemId}
          approachId={approachId}
        />
      }
      note={step.note ? richText(step.note) : undefined}
      controls={controls}
    >
      {step.body.map((paragraph, index) => (
        <p key={index}>{richText(paragraph)}</p>
      ))}
    </ScribbleStepLayout>
  );
}

/**
 * Turn a data spec into the explainer the dialog renders. `autoPlay` starts
 * each framed step playing its moves (a lesson's Animate opens that way).
 */
export function buildSpecExplainer(
  spec: ScribbleSpec,
  { autoPlay = false }: { autoPlay?: boolean } = {},
): ScribbleExplainer {
  const steps: ScribbleStep[] = spec.steps.map((step) => ({
    id: step.id,
    label: step.label,
    tone: step.tone,
    View: () => (
      <SpecStepView
        step={step}
        autoPlay={autoPlay}
        itemId={spec.itemId}
        approachId={spec.solution?.approachId}
      />
    ),
  }));
  return {
    itemId: spec.itemId,
    title: spec.title,
    kicker: spec.kicker,
    steps,
    ...(spec.solution ? { method: spec.solution.approachId } : {}),
    ...(spec.methods && spec.methods.length > 1 ? { methods: spec.methods } : {}),
  };
}
