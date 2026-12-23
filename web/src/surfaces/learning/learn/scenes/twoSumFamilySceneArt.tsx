import { useId } from 'react';
import { TwoSumFamilySceneBody } from './twoSumFamilySceneArtBodies';
import {
  ACCENT,
  INK,
  MUTED,
  SceneArrowMarker,
  TWO_SUM_FAMILY_DIAGRAMS,
  type TwoSumFamilySceneId,
} from './twoSumFamilySceneArtParts';

export type { TwoSumFamilySceneId };

export function isTwoSumFamilySceneId(id: string): id is TwoSumFamilySceneId {
  return Object.prototype.hasOwnProperty.call(TWO_SUM_FAMILY_DIAGRAMS, id);
}

export function TwoSumFamilySceneArt({ id }: { id: TwoSumFamilySceneId }) {
  const instance = useId().replaceAll(':', '');
  const arrow = `family-scene-arrow-${instance}`;
  const grid = `family-scene-grid-${instance}`;
  const [heading, footer] = TWO_SUM_FAMILY_DIAGRAMS[id];
  return (
    <svg
      viewBox="0 0 320 168"
      preserveAspectRatio="xMidYMid meet"
      data-scene-family-art={id}
      focusable="false"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <SceneArrowMarker id={arrow} />
        <pattern id={grid} width="16" height="16" patternUnits="userSpaceOnUse">
          <path d="M16 0H0V16" fill="none" stroke={MUTED} strokeOpacity="0.16" strokeWidth="0.7" />
        </pattern>
      </defs>
      <rect width="320" height="168" fill="transparent" />
      <rect width="320" height="168" fill={`url(#${grid})`} />
      <text
        x="160"
        y="22"
        textAnchor="middle"
        fill={ACCENT}
        fontFamily="inherit"
        fontSize="9"
        fontWeight="800"
        letterSpacing="0.07em"
      >
        {heading}
      </text>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <TwoSumFamilySceneBody id={id} arrow={arrow} />
      </g>
      <text
        x="160"
        y="150"
        textAnchor="middle"
        fill={INK}
        fontFamily="inherit"
        fontSize="9"
        fontWeight="750"
      >
        {footer}
      </text>
    </svg>
  );
}
