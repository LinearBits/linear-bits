import type { pegGlyphScene } from './pegGlyphs';

type Scene = ReturnType<typeof pegGlyphScene>;

export function PegSceneLighting({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={`${id}-atmosphere`} x2=".7" y2="1">
        <stop stopColor="#fffdf1" stopOpacity=".8" />
        <stop offset=".56" stopColor="#ffffff" stopOpacity=".08" />
        <stop offset="1" stopColor="#364967" stopOpacity=".12" />
      </linearGradient>
      <linearGradient id={`${id}-floor`} x2=".25" y2="1">
        <stop stopColor="#fff6cf" stopOpacity=".66" />
        <stop offset=".5" stopColor="#ffffff" stopOpacity=".06" />
        <stop offset="1" stopColor="#294551" stopOpacity=".24" />
      </linearGradient>
      <linearGradient id={`${id}-beam`} x2="1" y2="1">
        <stop stopColor="#fff9db" stopOpacity=".4" />
        <stop offset="1" stopColor="#fff9db" stopOpacity="0" />
      </linearGradient>
      <radialGradient id={`${id}-shade`}>
        <stop stopColor="#243546" stopOpacity=".38" />
        <stop offset="1" stopColor="#243546" stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${id}-vignette`} r=".74" cx=".46" cy=".4">
        <stop offset=".55" stopColor="#162d43" stopOpacity="0" />
        <stop offset="1" stopColor="#162d43" stopOpacity=".26" />
      </radialGradient>
      <filter
        id={`${id}-subject`}
        x="-20%"
        y="-20%"
        width="145%"
        height="145%"
        colorInterpolationFilters="sRGB"
      >
        <feDropShadow dx="3" dy="5" stdDeviation="2.1" floodColor="#24354b" floodOpacity=".25" />
      </filter>
    </defs>
  );
}

export function PegSceneForeground({ scene, id }: { scene: Scene; id: string }) {
  return (
    <g data-scene-depth="foreground">
      {scene === 'garden' ? (
        <>
          <path
            d="M0 240v-35q13 2 17 13-1-17 10-25 11 20 5 33 16-11 28 5l-8 9Zm240 0v-34q-17-1-23 18-5-10-13-9-8 11-7 25Z"
            fill="#416957"
          />
          <path
            d="m9 230 10-3m7 6-2-17m188 18 10-8"
            stroke="#81a88a"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      ) : scene === 'ocean' ? (
        <>
          <path d="M0 234h240v6H0Z" fill="#7c6757" />
          <path d="M0 234h240" stroke="#ead1a6" strokeWidth="2" />
          <path d="m215 231 9-8 9 8Z" fill="#e6ccb0" stroke="#ab8970" />
        </>
      ) : (
        <>
          <path
            d="M0 0h6v240H0Zm234 0h6v240h-6Z"
            fill={scene === 'space' ? '#2c3454' : '#6e8589'}
            opacity=".3"
          />
          <path d="M0 237h240" stroke="#ffffff" strokeOpacity=".3" strokeWidth="3" />
        </>
      )}
      <path d="M0 0h240v240H0Z" fill={`url(#${id}-vignette)`} />
    </g>
  );
}
