import { memo, useId } from 'react';
import type { DataStructureMemorySceneModel } from './dataStructureMemoryVisualRegistry';
import { SceneArrowMarker } from './sceneSvgMarks';
import './data-structure-memory-scene.css';
import {
  CardIdentityRail,
  GuidedFocus,
  SCENE_DESCRIPTIONS,
  type DataStructureMemorySceneKind,
  type DataStructureMemorySceneProps,
  type SceneStyle,
} from './dataStructureSceneShared';
import {
  HashMapsScene,
  LinkedListsScene,
  StacksQueuesScene,
  StringsScene,
} from './dataStructureLinearScenes';
import { HeapsScene, MatricesScene, TreesScene, TriesScene } from './dataStructureHierarchyScenes';
import { DatabaseScene } from './dataStructureDatabaseScenes';
import { DesignScene, GraphsScene } from './dataStructureSystemScenes';

export type { DataStructureMemorySceneProps };

function Visual({
  kind,
  markerId,
  model,
}: {
  kind: DataStructureMemorySceneKind;
  markerId: string;
  model: DataStructureMemorySceneModel | undefined;
}) {
  switch (kind) {
    case 'strings':
      return <StringsScene markerId={markerId} model={model} />;
    case 'hash-maps':
      return <HashMapsScene markerId={markerId} model={model} />;
    case 'linked-lists':
      return <LinkedListsScene markerId={markerId} model={model} />;
    case 'stacks-queues':
      return <StacksQueuesScene markerId={markerId} model={model} />;
    case 'trees':
      return <TreesScene model={model} />;
    case 'tries':
      return <TriesScene model={model} />;
    case 'heaps':
      return <HeapsScene model={model} />;
    case 'matrices':
      return <MatricesScene markerId={markerId} model={model} />;
    case 'database':
      return <DatabaseScene markerId={markerId} model={model} />;
    case 'graphs':
      return <GraphsScene markerId={markerId} model={model} />;
    case 'design':
      return <DesignScene markerId={markerId} model={model} />;
  }
}

function DataStructureMemorySceneBody({
  kind,
  title,
  accent = 'var(--accent, #62dfad)',
  decorative = false,
  className,
  model,
  guided = false,
}: DataStructureMemorySceneProps) {
  if (model && model.kind !== kind) {
    throw new Error(`Memory scene model ${model.cardId} belongs to ${model.kind}, not ${kind}.`);
  }
  const instanceId = useId().replaceAll(':', '');
  const titleId = `data-structure-memory-scene-title-${instanceId}`;
  const descriptionId = `data-structure-memory-scene-description-${instanceId}`;
  const markerId = `data-structure-memory-scene-arrow-${instanceId}`;
  const gridId = `data-structure-memory-scene-grid-${instanceId}`;
  const style: SceneStyle = {
    '--data-structure-memory-accent': accent,
  };

  return (
    <svg
      aria-hidden={decorative || undefined}
      aria-labelledby={decorative ? undefined : `${titleId} ${descriptionId}`}
      className={['data-structure-memory-scene', className].filter(Boolean).join(' ')}
      data-data-structure-memory-card={model?.cardId}
      data-data-structure-memory-family={model?.familyId}
      data-data-structure-memory-scene={kind}
      data-data-structure-memory-variant={model?.variant}
      data-visual-language="dp-technical"
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
      role={decorative ? undefined : 'img'}
      style={style}
      viewBox={model ? '0 0 320 242' : '0 0 320 200'}
      xmlns="http://www.w3.org/2000/svg"
    >
      {decorative ? null : (
        <>
          <title id={titleId}>{title}</title>
          <desc id={descriptionId}>{model?.description ?? SCENE_DESCRIPTIONS[kind]}</desc>
        </>
      )}
      <defs>
        <pattern id={gridId} width="16" height="16" patternUnits="userSpaceOnUse">
          <path d="M16 0 H0 V16" className="ds-memory-scene__grid" />
        </pattern>
        <SceneArrowMarker id={markerId} fill="var(--data-structure-memory-accent)" />
      </defs>
      <rect
        x="2"
        y="2"
        width="316"
        height={model ? 238 : 196}
        rx="20"
        className="ds-memory-scene__backdrop"
      />
      <rect x="10" y="10" width="300" height={model ? 222 : 180} rx="13" fill={`url(#${gridId})`} />
      <path
        d={
          model
            ? 'M18 34 V18 H34 M286 18 H302 V34 M18 208 V224 H34 M286 224 H302 V208'
            : 'M18 34 V18 H34 M286 18 H302 V34 M18 166 V182 H34 M286 182 H302 V166'
        }
        className="ds-memory-scene__frame-tick"
      />
      <path
        d="M18 169 C80 145 116 179 171 160 C224 142 268 159 303 135 V185 H18 Z"
        className="ds-memory-scene__wash"
      />
      <Visual kind={kind} markerId={markerId} model={model} />
      {model && guided ? <GuidedFocus model={model} /> : null}
      {model ? <CardIdentityRail model={model} /> : null}
    </svg>
  );
}

/** Memoized: the hub's note composer re-renders its page on every keystroke. */
export const DataStructureMemoryScene = memo(DataStructureMemorySceneBody);
