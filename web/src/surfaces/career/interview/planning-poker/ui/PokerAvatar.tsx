/**
 * A friendly, characterful SVG person — deterministic from a seed so each
 * teammate keeps the same face. Skin tone, hair colour + style, shirt colour and
 * glasses are all derived from the seed, giving a warm human feel to the table
 * (a big step up from a geometric identicon). Self-contained inline SVG, CSP-safe.
 */
const SKIN = ['#f8d4b6', '#f1c19b', '#e3aa7f', '#cf9165', '#b3774d', '#8d5a38', '#6f452b'];
const HAIR = [
  '#1f1a17',
  '#2f2622',
  '#4a3324',
  '#6b4423',
  '#8a5a2b',
  '#b07a3a',
  '#d9a441',
  '#c0392b',
  '#3a3f4b',
  '#8a8f99',
  '#5b3a86',
];
const SHIRT = [
  '#22d3ee',
  '#0ea5b7',
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#f59e0b',
  '#10b981',
  '#ef4444',
  '#14b8a6',
  '#f97316',
  '#3b82f6',
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hairShape(style: number, hair: string) {
  switch (style) {
    case 0: // short rounded
      return (
        <path d="M17 27 C17 12 47 12 47 27 C43 18 40 16 32 16 C24 16 21 18 17 27 Z" fill={hair} />
      );
    case 1: // curly / afro
      return (
        <g fill={hair}>
          <circle cx="21" cy="18" r="6.5" />
          <circle cx="30" cy="13" r="7.5" />
          <circle cx="39" cy="15" r="7" />
          <circle cx="45" cy="21" r="6" />
          <circle cx="19" cy="24" r="5.5" />
          <circle cx="47" cy="27" r="5" />
        </g>
      );
    case 2: // side swoop
      return (
        <path
          d="M16 27 C15 12 31 7 45 14 C49 17 48 23 46 27 C45 18 40 16 34 16 C29 22 21 20 16 27 Z"
          fill={hair}
        />
      );
    case 3: // long, framing the face
      return (
        <path
          d="M15 36 C13 14 32 7 49 15 C51 22 50 31 49 36 L44 36 C46 25 44 18 40 17 C34 15 30 15 24 17 C20 19 19 27 20 36 Z"
          fill={hair}
        />
      );
    case 4: // top bun
      return (
        <g fill={hair}>
          <path d="M18 26 C18 14 46 14 46 26 C42 18 40 16 32 16 C24 16 22 18 18 26 Z" />
          <circle cx="32" cy="8" r="5" />
        </g>
      );
    default: // buzz / fade
      return (
        <path
          d="M19 26 C20 15 44 15 45 26 C43 19 40 17 32 17 C24 17 21 19 19 26 Z"
          fill={hair}
          fillOpacity="0.92"
        />
      );
  }
}

export function PokerAvatar({ seed, size = 56 }: { seed: string; size?: number }) {
  const h = hash(seed);
  const skin = SKIN[h % SKIN.length]!;
  const hair = HAIR[(h >> 3) % HAIR.length]!;
  const shirt = SHIRT[(h >> 7) % SHIRT.length]!;
  const style = (h >> 11) % 6;
  const glasses = ((h >> 16) & 3) === 0;
  const gid = `pa-${(h % 100000).toString(36)}`;

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role="img"
      aria-hidden="true"
      style={{ display: 'block', borderRadius: '9999px' }}
    >
      <defs>
        <clipPath id={gid}>
          <circle cx="32" cy="32" r="32" />
        </clipPath>
        <linearGradient id={`${gid}-bg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={shirt} stopOpacity="0.16" />
          <stop offset="1" stopColor={shirt} stopOpacity="0.28" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${gid})`}>
        <rect width="64" height="64" fill={`url(#${gid}-bg)`} />
        {/* shoulders / shirt */}
        <ellipse cx="32" cy="63" rx="24" ry="18" fill={shirt} />
        <path
          d="M24 47 Q32 54 40 47"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.35"
          strokeWidth="1.5"
        />
        {/* neck */}
        <rect x="27.5" y="37" width="9" height="9" rx="3" fill={skin} />
        <rect x="27.5" y="37" width="9" height="4" rx="2" fill="#000" fillOpacity="0.08" />
        {/* ears */}
        <circle cx="18" cy="29" r="3" fill={skin} />
        <circle cx="46" cy="29" r="3" fill={skin} />
        {/* head */}
        <circle cx="32" cy="28" r="15" fill={skin} />
        {/* hair */}
        {hairShape(style, hair)}
        {/* eyes */}
        <circle cx="26.5" cy="28.5" r="1.7" fill="#2b2320" />
        <circle cx="37.5" cy="28.5" r="1.7" fill="#2b2320" />
        {glasses ? (
          <g stroke="#334155" strokeWidth="1.3" fill="none">
            <circle cx="26.5" cy="28.5" r="4" />
            <circle cx="37.5" cy="28.5" r="4" />
            <path d="M30.5 28.5h3" />
          </g>
        ) : null}
        {/* smile */}
        <path
          d="M27.5 34 Q32 37.5 36.5 34"
          fill="none"
          stroke="#9a5a3a"
          strokeOpacity="0.75"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
