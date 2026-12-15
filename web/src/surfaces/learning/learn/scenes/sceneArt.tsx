import { useId, type CSSProperties } from 'react';
import { ACCENT_WASH, Caption, H, PAPER, W } from './sceneArtPrimitives';
import { renderArchetype } from './sceneArtArchetypes';
import type { SceneArtSpec } from './sceneArtTypes';

export type { SceneArtSpec, SceneArchetypeId, SceneCursor, SceneCursorTone } from './sceneArtTypes';
export { SCENE_ARCHETYPES, SCENE_ARCHETYPE_FIELDS } from './sceneArtTypes';

export function SceneArt({
  spec,
  title,
  className = '',
  decorative = true,
}: {
  spec: SceneArtSpec;
  title: string;
  className?: string;
  decorative?: boolean;
}) {
  const instanceId = useId().replaceAll(':', '');
  const markerId = `scene-arrow-${instanceId}`;
  const titleId = `scene-art-title-${instanceId}`;
  const style: CSSProperties = { display: 'block', width: '100%', height: '100%' };

  return (
    <svg
      aria-hidden={decorative || undefined}
      aria-labelledby={decorative ? undefined : titleId}
      className={className}
      data-scene-archetype={spec.archetype}
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
      role={decorative ? undefined : 'img'}
      style={style}
      viewBox={`0 0 ${W} ${H}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      {decorative ? null : <title id={titleId}>{title}</title>}
      <defs>
        <marker
          id={markerId}
          markerHeight="7"
          markerWidth="7"
          orient="auto"
          refX="5.5"
          refY="3"
          viewBox="0 0 7 6"
        >
          <path d="M0 0 L7 3 L0 6 Z" fill="context-stroke" />
        </marker>
      </defs>
      <rect x="0" y="0" width={W} height={H} fill={PAPER} />
      <rect x="0" y="0" width={W} height={H} fill={ACCENT_WASH} />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {renderArchetype(spec, markerId)}
      </g>
      <Caption text={spec.caption} note={spec.note} />
    </svg>
  );
}
