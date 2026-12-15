/** Hero art for the puzzle and board games. */
import { fx, twinkles, type SceneFn } from './gameArtKit';

export const PUZZLE_SCENES: Record<string, SceneFn> = {
  // ── Cat Jigsaw — puzzle pieces + a peeking cat on sky blue ────────────────
  jigsaw: (g, a) => (
    <>
      <defs>
        <linearGradient id={g('bg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#0284c7" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${g('bg')})`} />
      <g transform="translate(112 46)">
        <rect width="96" height="96" rx="14" fill="#fef3c7" />
        <path
          d="M48 0v18a8 8 0 0 0 0 16v-16"
          stroke="#f59e0b"
          strokeWidth="2"
          fill="none"
          opacity="0.5"
        />
        {/* cat face */}
        <path d="M26 30l-8-14 18 6zM70 30l8-14-18 6z" fill="#fb923c" />
        <circle cx="48" cy="52" r="30" fill="#fb923c" />
        <circle cx="38" cy="48" r="5" fill="#0f172a" />
        <circle cx="58" cy="48" r="5" fill="#0f172a" />
        <path
          d="M44 60q4 4 8 0"
          stroke="#0f172a"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M30 58h-14M30 64h-12M66 58h14M66 64h12"
          stroke="#fff"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.8"
        />
      </g>
      <g className={fx(a, 'art-float')}>
        <path d="M44 118h30v14a9 9 0 0 1 0 18v14H44v-30a9 9 0 0 0 0-18z" fill="#f472b6" />
      </g>
      <g className={fx(a, 'art-float-slow')}>
        <path d="M236 96h34v34h-14a9 9 0 0 0-18 0h-2z" fill="#34d399" />
      </g>
      {twinkles('#e0f2fe', a, [
        [40, 40, 3],
        [280, 40, 2.5],
        [160, 176, 2.5],
      ])}
    </>
  ),

  // ── Memory Match — flipped matching cards on purple ──────────────────────
  memory: (g, a) => (
    <>
      <defs>
        <linearGradient id={g('bg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c084fc" />
          <stop offset="1" stopColor="#7e22ce" />
        </linearGradient>
        <linearGradient id={g('back')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f0abfc" />
          <stop offset="1" stopColor="#a21caf" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${g('bg')})`} />
      <g>
        {[
          [40, 44],
          [128, 44],
          [216, 116],
        ].map(([x = 0, y = 0], i) => (
          <g key={i}>
            <rect x={x} y={y} width="64" height="80" rx="12" fill={`url(#${g('back')})`} />
            <circle cx={x + 32} cy={y + 40} r="12" fill="#fff" fillOpacity="0.35" />
          </g>
        ))}
      </g>
      <g className={fx(a, 'art-float')}>
        <rect x="128" y="116" width="64" height="80" rx="12" fill="#fff" />
        <path d="M160 132l6 14 15 1-11 10 3 15-13-8-13 8 3-15-11-10 15-1z" fill="#f59e0b" />
      </g>
      <g className={fx(a, 'art-float-slow')}>
        <rect x="40" y="116" width="64" height="80" rx="12" fill="#fff" />
        <path d="M72 132l6 14 15 1-11 10 3 15-13-8-13 8 3-15-11-10 15-1z" fill="#f59e0b" />
      </g>
      {twinkles('#f5d0fe', a, [
        [278, 60, 3],
        [292, 130, 2.5],
        [206, 40, 2.5],
      ])}
    </>
  ),

  // ── Photo Slide — a sunset tile puzzle on warm amber ─────────────────────
  slide: (g, a) => (
    <>
      <defs>
        <linearGradient id={g('bg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fdba74" />
          <stop offset="1" stopColor="#c2410c" />
        </linearGradient>
        <linearGradient id={g('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fef08a" />
          <stop offset="1" stopColor="#fb923c" />
        </linearGradient>
        <clipPath id={g('frame')}>
          <rect x="100" y="40" width="120" height="120" rx="10" />
        </clipPath>
      </defs>
      <rect width="320" height="200" fill={`url(#${g('bg')})`} />
      <g clipPath={`url(#${g('frame')})`}>
        <rect x="100" y="40" width="120" height="120" fill={`url(#${g('sky')})`} />
        <circle cx="150" cy="86" r="20" fill="#fff7ed" />
        <path d="M100 132q30-26 60-6t60-4v38H100z" fill="#16a34a" />
        {/* tile seams + one empty slot */}
        <g stroke="#c2410c" strokeOpacity="0.5" strokeWidth="3">
          <path d="M140 40v120M180 40v120M100 80h120M100 120h120" />
        </g>
        <rect x="180" y="120" width="40" height="40" fill="#7c2d12" fillOpacity="0.55" />
      </g>
      <rect
        x="100"
        y="40"
        width="120"
        height="120"
        rx="10"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeOpacity="0.8"
      />
      <g
        className={fx(a, 'art-float')}
        stroke="#fff"
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
      >
        <path d="M244 100h26M262 92l10 8-10 8" />
      </g>
      {twinkles('#ffedd5', a, [
        [56, 60, 3],
        [60, 150, 2.5],
        [286, 160, 2.5],
      ])}
    </>
  ),

  // ── Connect Four — a disc dropping into a blue frame on red ──────────────
  four: (g, a) => (
    <>
      <defs>
        <linearGradient id={g('bg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f87171" />
          <stop offset="1" stopColor="#b91c1c" />
        </linearGradient>
        <radialGradient id={g('red')} cx="0.35" cy="0.32" r="0.75">
          <stop offset="0" stopColor="#fca5a5" />
          <stop offset="1" stopColor="#dc2626" />
        </radialGradient>
        <radialGradient id={g('yellow')} cx="0.35" cy="0.32" r="0.75">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="1" stopColor="#f59e0b" />
        </radialGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${g('bg')})`} />
      <circle cx="160" cy="30" r="15" fill={`url(#${g('red')})`} className={fx(a, 'art-drop')} />
      <g transform="translate(96 52)">
        <rect width="128" height="112" rx="14" fill="#1d4ed8" />
        {[0, 1, 2, 3].map((c) =>
          [0, 1, 2].map((r) => {
            const filled =
              (c === 0 && r === 2) ||
              (c === 1 && r === 2) ||
              (c === 2 && r === 2) ||
              (c === 1 && r === 1);
            const yellow = (c === 2 && r === 2) || (c === 1 && r === 1);
            return (
              <circle
                key={`${c}-${r}`}
                cx={22 + c * 28}
                cy={22 + r * 34}
                r="13"
                fill={filled ? `url(#${g(yellow ? 'yellow' : 'red')})` : '#bfdbfe'}
              />
            );
          }),
        )}
      </g>
      {twinkles('#fee2e2', a, [
        [44, 60, 3],
        [280, 60, 2.5],
        [46, 150, 2.5],
        [278, 158, 3],
      ])}
    </>
  ),
};
