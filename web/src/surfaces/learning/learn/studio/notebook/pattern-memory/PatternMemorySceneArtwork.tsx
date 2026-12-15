import { useId } from 'react';
import { Tableau } from './PatternMemoryTableaus';
import type { PatternMemoryScene } from './patternMemoryScenes';

type SceneArtworkProps = {
  scene: PatternMemoryScene;
};

export function PatternMemorySceneArtwork({ scene }: SceneArtworkProps) {
  const reactId = useId().replace(/:/g, '');
  const ids = {
    arrow: `${reactId}-arrow`,
    brass: `${reactId}-brass`,
    desc: `${reactId}-desc`,
    floor: `${reactId}-floor`,
    glow: `${reactId}-glow`,
    grid: `${reactId}-grid`,
    halo: `${reactId}-halo`,
    room: `${reactId}-room`,
    shadow: `${reactId}-shadow`,
    title: `${reactId}-title`,
    vignette: `${reactId}-vignette`,
  };

  return (
    <svg
      aria-labelledby={`${ids.title} ${ids.desc}`}
      className="pms-art"
      data-pattern-scene-art={scene.id}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      viewBox="0 0 1200 720"
      xmlns="http://www.w3.org/2000/svg"
    >
      <title id={ids.title}>{scene.title} memory scene</title>
      <desc id={ids.desc}>{`${scene.room}. ${scene.anchor}. ${scene.mechanism}.`}</desc>
      <defs>
        <linearGradient id={ids.room} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#101d31" />
          <stop offset="0.52" stopColor="#091421" />
          <stop offset="1" stopColor="#050b13" />
        </linearGradient>
        <linearGradient id={ids.floor} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#17293b" />
          <stop offset="1" stopColor="#050a10" />
        </linearGradient>
        <linearGradient id={ids.brass} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#7d552d" />
          <stop offset="0.48" stopColor="#e1b663" />
          <stop offset="1" stopColor="#60401f" />
        </linearGradient>
        <radialGradient id={ids.halo} cx="50%" cy="46%" r="58%">
          <stop offset="0" stopColor="#467d9e" stopOpacity="0.24" />
          <stop offset="0.58" stopColor="#183047" stopOpacity="0.12" />
          <stop offset="1" stopColor="#03070d" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={ids.vignette} cx="50%" cy="48%" r="72%">
          <stop offset="0.52" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.7" />
        </radialGradient>
        <pattern id={ids.grid} width="42" height="42" patternUnits="userSpaceOnUse">
          <path d="M42 0H0v42" fill="none" stroke="#8eb6ca" strokeOpacity="0.045" strokeWidth="1" />
          <circle cx="2" cy="2" r="1.5" fill="#d9c184" fillOpacity="0.12" />
        </pattern>
        <filter id={ids.shadow} x="-25%" y="-25%" width="150%" height="165%">
          <feDropShadow dx="0" dy="18" floodColor="#00040a" floodOpacity="0.68" stdDeviation="13" />
        </filter>
        <filter id={ids.glow} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur in="SourceGraphic" result="blur" stdDeviation="5" />
          <feColorMatrix
            in="blur"
            result="colored"
            values="1 0 0 0 .12  0 1 0 0 .34  0 0 1 0 .5  0 0 0 1 0"
          />
          <feMerge>
            <feMergeNode in="colored" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <marker
          id={ids.arrow}
          markerHeight="10"
          markerWidth="10"
          orient="auto"
          refX="8"
          refY="5"
          viewBox="0 0 10 10"
        >
          <path d="M0 0 10 5 0 10 3 5Z" fill="context-stroke" />
        </marker>
      </defs>

      <rect width="1200" height="720" fill={`url(#${ids.room})`} />
      <path
        d="M94 646V208Q94 94 208 94h784q114 0 114 114v438Z"
        fill="#0b1625"
        stroke={`url(#${ids.brass})`}
        strokeWidth="12"
      />
      <path
        d="M126 629V218q0-92 92-92h764q92 0 92 92v411Z"
        fill={`url(#${ids.room})`}
        stroke="#385068"
        strokeWidth="4"
      />
      <path d="M126 629V218q0-92 92-92h764q92 0 92 92v411Z" fill={`url(#${ids.grid})`} />
      <ellipse cx="600" cy="381" rx="466" ry="338" fill={`url(#${ids.halo})`} />

      <path d="M125 588H1075L1160 720H40Z" fill={`url(#${ids.floor})`} />
      <g fill="none" stroke="#7894a6" strokeOpacity="0.14" strokeWidth="2">
        <path d="M600 589V720M450 589 382 720M750 589l68 131M300 589 163 720M900 589l137 131" />
        <path d="M104 622H1096M77 663H1123" />
      </g>
      <ellipse cx="600" cy="607" rx="383" ry="58" fill="#07101a" opacity="0.75" />
      <ellipse
        cx="600"
        cy="596"
        rx="342"
        ry="42"
        fill="#17283a"
        stroke="#a77c43"
        strokeOpacity="0.38"
        strokeWidth="4"
      />

      <g fill="#101d2b" stroke={`url(#${ids.brass})`} strokeWidth="6">
        <path d="M130 221h68v404h-68Z" />
        <path d="M1002 221h68v404h-68Z" />
      </g>
      <g fill="#c7954b">
        <path d="M113 204h102l-13 30h-76Z" />
        <path d="M985 204h102l-13 30h-76Z" />
        <path d="M113 625h102l-13-30h-76Z" />
        <path d="M985 625h102l-13-30h-76Z" />
      </g>
      <g opacity="0.82">
        <path d="M145 276q20-42 40 0v48h-40Z" fill="#345069" stroke="#b78b4e" strokeWidth="4" />
        <circle cx="165" cy="292" r="11" fill="#ffd86a" filter={`url(#${ids.glow})`} />
        <path d="M1015 276q20-42 40 0v48h-40Z" fill="#345069" stroke="#b78b4e" strokeWidth="4" />
        <circle cx="1035" cy="292" r="11" fill="#ffd86a" filter={`url(#${ids.glow})`} />
      </g>

      <g filter={`url(#${ids.shadow})`}>
        <Tableau arrowId={ids.arrow} glowId={ids.glow} sceneId={scene.id} />
      </g>

      <path d="M204 154H996" stroke="#8fb7c8" strokeOpacity="0.16" strokeWidth="3" />
      <path d="M275 154h650" stroke={`url(#${ids.brass})`} strokeWidth="6" />
      <circle cx="260" cy="154" r="7" fill="#dbb967" />
      <circle cx="940" cy="154" r="7" fill="#dbb967" />
      <rect width="1200" height="720" fill={`url(#${ids.vignette})`} pointerEvents="none" />
    </svg>
  );
}
