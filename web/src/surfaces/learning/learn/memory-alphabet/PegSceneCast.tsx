import { useId } from 'react';
import tya from './assets/tya.webp';
import leo from './assets/leo.webp';
import ness from './assets/ness.webp';
import link from './assets/link.webp';
import bruno from './assets/bruno.webp';
import buffer from './assets/buffer.webp';
import art from './pegSceneCastArt.json';
import clips from './pegSceneCharacterClips.json';

// The original Big O City sheets, clipped to a full figure without repainting it.
export const PEG_SCENE_CAST = {
  tya: { url: tya, ...art.tya, silhouette: clips.tya },
  leo: { url: leo, ...art.leo, silhouette: clips.leo },
  ness: { url: ness, ...art.ness, silhouette: clips.ness },
  link: { url: link, ...art.link, silhouette: clips.link },
  bruno: { url: bruno, ...art.bruno, silhouette: clips.bruno },
  buffer: { url: buffer, ...art.buffer, silhouette: clips.buffer },
} as const;

export type PegSceneCharacter = keyof typeof PEG_SCENE_CAST;
const CAST = Object.keys(PEG_SCENE_CAST) as PegSceneCharacter[];
const FEATURED: Record<string, PegSceneCharacter> = {
  zap: 'link',
  anchor: 'link',
  ring: 'bruno',
  candle: 'tya',
  moon: 'tya',
  'tya-twins': 'leo',
  tree: 'ness',
  leaf: 'buffer',
  hourglass: 'leo',
};

export function pegSceneCharacter(glyph: string): PegSceneCharacter {
  return (
    FEATURED[glyph] ??
    CAST[Array.from(glyph).reduce((sum, c) => sum + c.charCodeAt(0), 0) % CAST.length]!
  );
}

export function PegSceneCast({
  character,
  x,
  y,
  height = 90,
}: {
  character: PegSceneCharacter;
  x: number;
  y: number;
  height?: number;
}) {
  const clipId = `peg-cast-${useId().replace(/:/g, '')}`;
  const art = PEG_SCENE_CAST[character];
  const width =
    character === 'buffer' ? height * 1.32 : character === 'bruno' ? height * 0.76 : height * 0.51;
  return (
    <g data-city-character={character} data-character={character}>
      <ellipse
        cx={x + width / 2}
        cy={y + height - 2}
        rx={width * 0.44}
        ry="3.5"
        fill="#223b47"
        opacity="0.18"
      />
      <svg x={x} y={y} width={width} height={height} viewBox={art.viewBox} overflow="visible">
        <defs>
          <clipPath id={clipId}>
            <path d={art.silhouette} clipRule="evenodd" />
          </clipPath>
        </defs>
        <image
          data-character-crop={art.viewBox}
          href={art.url}
          width="1440"
          height={art.height}
          clipPath={`url(#${clipId})`}
          preserveAspectRatio="none"
        />
      </svg>
    </g>
  );
}
