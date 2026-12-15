/** Hero art for the party and duel games. */
import { fx, twinkles, type SceneFn } from './gameArtKit';

export const PARTY_SCENES: Record<string, SceneFn> = {
  // ── Would You Rather — a rose/violet split with two choice paths ──────────
  'would-you-rather': (g, a) => (
    <>
      <defs>
        <linearGradient id={g('l')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fb7185" />
          <stop offset="1" stopColor="#e11d68" />
        </linearGradient>
        <linearGradient id={g('r')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
        <radialGradient id={g('glow')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${g('l')})`} />
      <path d="M320 0H150L120 200H320Z" fill={`url(#${g('r')})`} />
      <path d="M150 0L120 200" stroke="#fff" strokeOpacity="0.55" strokeWidth="3" />
      <g className={fx(a, 'art-float')}>
        <rect x="34" y="66" width="70" height="52" rx="14" fill="#fff" fillOpacity="0.92" />
        <circle cx="69" cy="92" r="12" fill="#e11d68" />
      </g>
      <g className={fx(a, 'art-float-slow')}>
        <rect x="212" y="86" width="70" height="52" rx="14" fill="#fff" fillOpacity="0.92" />
        <path d="M247 100l10 18h-20z" fill="#7c3aed" />
      </g>
      <circle cx="160" cy="100" r="30" fill={`url(#${g('glow')})`} />
      <path
        d="M160 118c-16-10-26-20-26-32a13 13 0 0 1 26-4 13 13 0 0 1 26 4c0 12-10 22-26 32z"
        fill="#fff"
        className={fx(a, 'art-float')}
      />
      {twinkles('#fff', a, [
        [40, 30, 3],
        [286, 44, 2.5],
        [96, 168, 2.5],
        [250, 172, 3],
      ])}
    </>
  ),

  // ── Number Duel — a code-cracking indigo scene of digit tiles ─────────────
  'number-duel': (g, a) => (
    <>
      <defs>
        <linearGradient id={g('bg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6366f1" />
          <stop offset="1" stopColor="#3730a3" />
        </linearGradient>
        <linearGradient id={g('tile')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#e0e7ff" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${g('bg')})`} />
      <g fill="#a5b4fc" fillOpacity="0.5" fontFamily="monospace" fontWeight="900" fontSize="34">
        <text x="26" y="52" className={fx(a, 'art-float')}>
          7
        </text>
        <text x="266" y="60" className={fx(a, 'art-float-slow')}>
          3
        </text>
        <text x="40" y="176" className={fx(a, 'art-float-slow')}>
          9
        </text>
        <text x="270" y="182" className={fx(a, 'art-float')}>
          1
        </text>
      </g>
      <g className={fx(a, 'art-float')}>
        <rect x="96" y="74" width="52" height="60" rx="12" fill={`url(#${g('tile')})`} />
        <rect x="152" y="74" width="52" height="60" rx="12" fill={`url(#${g('tile')})`} />
        <text
          x="122"
          y="116"
          fill="#4338ca"
          fontFamily="monospace"
          fontWeight="900"
          fontSize="40"
          textAnchor="middle"
        >
          4
        </text>
        <text
          x="178"
          y="116"
          fill="#4338ca"
          fontFamily="monospace"
          fontWeight="900"
          fontSize="40"
          textAnchor="middle"
        >
          2
        </text>
      </g>
      <g
        className={fx(a, 'art-float-slow')}
        stroke="#fbbf24"
        strokeWidth="7"
        fill="none"
        strokeLinecap="round"
      >
        <circle cx="228" cy="128" r="22" />
        <path d="M244 144l16 16" />
      </g>
      {twinkles('#c7d2fe', a, [
        [70, 40, 2.5],
        [250, 30, 2],
        [160, 176, 2.5],
      ])}
    </>
  ),

  // ── Tic-Tac-Toe — a cyan board mid-win ────────────────────────────────────
  'tic-tac-toe': (g, a) => (
    <>
      <defs>
        <linearGradient id={g('bg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#38bdf8" />
          <stop offset="1" stopColor="#0369a1" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${g('bg')})`} />
      <g stroke="#fff" strokeOpacity="0.85" strokeWidth="6" strokeLinecap="round">
        <path d="M132 44v112M188 44v112M104 72h112M104 128h112" />
      </g>
      <g strokeLinecap="round" fill="none">
        <path
          d="M112 52l16 16M128 52l-16 16"
          stroke="#f472b6"
          strokeWidth="8"
          className={fx(a, 'art-twinkle')}
        />
        <path d="M168 108l16 16M184 108l-16 16" stroke="#f472b6" strokeWidth="8" />
        <path d="M196 52l16 16M212 52l-16 16" stroke="#f472b6" strokeWidth="8" />
        <circle cx="160" cy="60" r="10" stroke="#fde68a" strokeWidth="8" />
        <circle cx="120" cy="116" r="10" stroke="#fde68a" strokeWidth="8" />
        <circle cx="204" cy="116" r="10" stroke="#fde68a" strokeWidth="8" />
      </g>
      <path
        d="M112 52l100 72"
        stroke="#fff"
        strokeWidth="5"
        strokeLinecap="round"
        strokeOpacity="0.9"
        className={fx(a, 'art-twinkle')}
      />
      {twinkles('#e0f2fe', a, [
        [56, 40, 3],
        [268, 52, 2.5],
        [60, 168, 2.5],
        [262, 160, 3],
      ])}
    </>
  ),

  // ── Rock Paper Scissors — three emblems on warm amber ─────────────────────
  'rock-paper-scissors': (g, a) => (
    <>
      <defs>
        <linearGradient id={g('bg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${g('bg')})`} />
      <g className={fx(a, 'art-float')}>
        <circle cx="86" cy="82" r="32" fill="#fff" fillOpacity="0.95" />
        <path d="M70 84c0-10 8-16 16-16s16 6 16 16-6 16-16 16-16-6-16-16z" fill="#94a3b8" />
      </g>
      <g className={fx(a, 'art-float-slow')}>
        <circle cx="234" cy="82" r="32" fill="#fff" fillOpacity="0.95" />
        <rect
          x="220"
          y="66"
          width="28"
          height="34"
          rx="4"
          fill="#e2e8f0"
          transform="rotate(-8 234 82)"
        />
        <path
          d="M226 74h16M226 82h16M226 90h10"
          stroke="#94a3b8"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>
      <g className={fx(a, 'art-float')}>
        <circle cx="160" cy="132" r="34" fill="#fff" fillOpacity="0.97" />
        <g stroke="#475569" strokeWidth="5" strokeLinecap="round" fill="none">
          <path d="M150 148l20-24M170 148l-20-24" />
          <circle cx="147" cy="150" r="5" fill="#fff" />
          <circle cx="173" cy="150" r="5" fill="#fff" />
        </g>
      </g>
      <path
        d="M118 96l24 18M202 96l-24 18"
        stroke="#fff"
        strokeOpacity="0.7"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {twinkles('#fff7ed', a, [
        [44, 150, 3],
        [280, 150, 2.5],
        [160, 30, 3],
      ])}
    </>
  ),

  // ── Mind Meld — two minds linking on violet ──────────────────────────────
  'mind-meld': (g, a) => (
    <>
      <defs>
        <linearGradient id={g('bg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
        <radialGradient id={g('spark')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fde68a" />
          <stop offset="1" stopColor="#fde68a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${g('bg')})`} />
      <g fill="#fff" fillOpacity="0.95">
        <path d="M96 70c-22 0-34 16-34 34s14 30 34 30v-64z" className={fx(a, 'art-float')} />
        <path d="M224 70c22 0 34 16 34 34s-14 30-34 30v-64z" className={fx(a, 'art-float-slow')} />
      </g>
      <circle
        cx="160"
        cy="100"
        r="26"
        fill={`url(#${g('spark')})`}
        className={fx(a, 'art-twinkle')}
      />
      <path
        d="M118 100h84"
        stroke="#fde68a"
        strokeWidth="4"
        strokeDasharray="2 8"
        strokeLinecap="round"
        className={fx(a, 'art-twinkle')}
      />
      <path
        d="M160 84l4 10 10 4-10 4-4 10-4-10-10-4 10-4z"
        fill="#fff"
        className={fx(a, 'art-float')}
      />
      {twinkles('#ede9fe', a, [
        [60, 40, 3],
        [262, 40, 2.5],
        [160, 172, 3],
      ])}
    </>
  ),

  // ── Reaction Duel — green light + lightning on deep emerald ──────────────
  'reaction-duel': (g, a) => (
    <>
      <defs>
        <linearGradient id={g('bg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#10b981" />
          <stop offset="1" stopColor="#065f46" />
        </linearGradient>
        <radialGradient id={g('lit')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#bbf7d0" />
          <stop offset="0.6" stopColor="#22c55e" />
          <stop offset="1" stopColor="#16a34a" />
        </radialGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${g('bg')})`} />
      <g>
        <rect x="112" y="40" width="60" height="120" rx="18" fill="#0f172a" fillOpacity="0.85" />
        <circle cx="142" cy="66" r="12" fill="#334155" />
        <circle cx="142" cy="100" r="12" fill="#334155" />
        <circle
          cx="142"
          cy="134"
          r="16"
          fill={`url(#${g('lit')})`}
          className={fx(a, 'art-twinkle')}
        />
      </g>
      <path d="M214 44l-30 60h24l-16 52 44-72h-26z" fill="#fde047" className={fx(a, 'art-float')} />
      <g stroke="#a7f3d0" strokeWidth="4" strokeLinecap="round" strokeOpacity="0.7">
        <path d="M40 70h34M40 100h24M40 130h34" className={fx(a, 'art-float-slow')} />
      </g>
      {twinkles('#d1fae5', a, [
        [270, 60, 3],
        [286, 120, 2.5],
        [250, 168, 2.5],
      ])}
    </>
  ),
};
