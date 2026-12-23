import {
  ACCENT,
  BG_LO,
  fx,
  LINE,
  PAPER,
  SceneBg,
  SHAPE,
  SPARK,
  twinkles,
  type SceneFn,
} from './planArtPrimitives';

// DP grid geometry (5×4 rounded cells) shared by the bootcamp scene.
const DP_CELL = 28;
const DP_GAP = 6;
const dpX = (c: number) => 78 + c * (DP_CELL + DP_GAP);
const dpY = (r: number) => 34 + r * (DP_CELL + DP_GAP);

// Pattern shelf for the free-set scene — one card per pattern, arched so the
// row reads as a hand-dealt spread rather than a filing cabinet.
const FREE_CARDS: ReadonlyArray<readonly [number, number]> = [
  [34, 120],
  [82, 110],
  [130, 104],
  [178, 110],
  [226, 120],
];

export const CORE_PLAN_SCENES: Record<string, SceneFn> = {
  // ── My Scratch — a spiral pad with sticky notes, tag pills, and a bookmark ──
  'my-scratch': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <g transform="rotate(-3 150 122)">
        <rect
          x="86"
          y="70"
          width="128"
          height="104"
          rx="10"
          strokeWidth="1.5"
          style={{ fill: PAPER, stroke: SHAPE }}
        />
        <path
          d="M104 96h92M104 112h74M104 128h86M104 144h58"
          strokeWidth="2.5"
          strokeLinecap="round"
          style={{ stroke: LINE }}
        />
        {[100, 122, 144, 166, 188].map((x) => (
          <circle
            key={x}
            cx={x}
            cy="70"
            r="4"
            fill="none"
            strokeWidth="2"
            style={{ stroke: SHAPE }}
          />
        ))}
      </g>
      <g className={fx(a, 'plan-art-float-slow')}>
        <path
          d="M196 58v34l10-8 10 8V58z"
          strokeWidth="1.5"
          style={{ fill: ACCENT, stroke: SHAPE }}
        />
      </g>
      <g className={fx(a, 'plan-art-float')}>
        <g transform="rotate(6 250 96)">
          <rect
            x="228"
            y="74"
            width="46"
            height="44"
            rx="6"
            strokeWidth="1.5"
            style={{ fill: SPARK, stroke: SHAPE }}
          />
          <path
            d="M236 88h28M236 98h20"
            strokeWidth="2"
            strokeLinecap="round"
            style={{ stroke: SHAPE }}
          />
        </g>
        <g transform="rotate(-8 62 120)">
          <rect
            x="38"
            y="98"
            width="46"
            height="44"
            rx="6"
            strokeWidth="1.5"
            style={{ fill: PAPER, stroke: SHAPE }}
          />
          <path
            d="M46 112h28M46 122h18"
            strokeWidth="2"
            strokeLinecap="round"
            style={{ stroke: LINE }}
          />
        </g>
      </g>
      <g className={fx(a, 'plan-art-float-slow')}>
        {(
          [
            [96, 176, 40],
            [144, 180, 52],
            [204, 176, 44],
          ] as const
        ).map(([x, y, w], i) => (
          <g key={i}>
            <rect
              x={x}
              y={y}
              width={w}
              height="16"
              rx="8"
              strokeWidth="1.5"
              style={{ fill: i === 1 ? ACCENT : PAPER, stroke: SHAPE }}
            />
            <circle cx={x + 8} cy={y + 8} r="2.5" style={{ fill: i === 1 ? PAPER : SPARK }} />
          </g>
        ))}
      </g>
      <g className={fx(a, 'plan-art-twinkle')}>
        <path d="M284 44l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" style={{ fill: SPARK }} />
      </g>
    </>
  ),

  // ── Free Practice Plan — the lock already open over a spread of patterns ──
  'free-practice': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <g className={fx(a, 'plan-art-float-slow')}>
        {FREE_CARDS.map(([x, y], i) => (
          <g key={i}>
            <rect
              x={x}
              y={y}
              width="42"
              height="56"
              rx="9"
              strokeWidth="1.5"
              style={{ fill: PAPER, stroke: SHAPE }}
            />
            <path
              d={`M${x + 10} ${y + 17}H${x + 32}M${x + 10} ${y + 27}H${x + 25}`}
              strokeWidth="2"
              strokeLinecap="round"
              style={{ stroke: LINE }}
            />
            <circle cx={x + 21} cy={y + 42} r="5.5" style={{ fill: i % 2 === 0 ? SPARK : SHAPE }} />
          </g>
        ))}
      </g>
      <g className={fx(a, 'plan-art-float')}>
        <path
          d="M146 56V43a15 15 0 0 1 27-9"
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          style={{ stroke: SHAPE }}
        />
        <rect x="130" y="54" width="58" height="44" rx="10" style={{ fill: ACCENT }} />
        <circle cx="159" cy="72" r="5.5" style={{ fill: PAPER }} />
        <path d="M159 74V84" strokeWidth="4" strokeLinecap="round" style={{ stroke: PAPER }} />
      </g>
      {twinkles(a, [
        [186, 30, 3],
        [58, 52, 2.5],
        [284, 74, 3],
        [268, 168, 2.5],
      ])}
    </>
  ),

  // ── Signal Sprint — checkpoint path converging on a timed target ──────
  'crack-code-signal': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <g fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M40 148C76 114 92 160 126 126S184 90 216 104"
          strokeDasharray="4 7"
          className={fx(a, 'plan-art-float-slow')}
          style={{ stroke: SPARK }}
        />
        <circle cx="244" cy="92" r="56" style={{ stroke: SHAPE, strokeOpacity: 0.22 }} />
        <circle cx="244" cy="92" r="36" style={{ stroke: SHAPE, strokeOpacity: 0.42 }} />
        <circle cx="244" cy="92" r="16" style={{ stroke: SHAPE }} />
      </g>
      <g style={{ fill: PAPER, stroke: SHAPE }} strokeWidth="2">
        <circle cx="40" cy="148" r="9" />
        <circle cx="88" cy="136" r="9" />
        <circle cx="126" cy="126" r="9" />
        <circle cx="174" cy="108" r="9" />
      </g>
      <circle
        cx="244"
        cy="92"
        r="6"
        className={fx(a, 'plan-art-twinkle')}
        style={{ fill: SPARK }}
      />
      <g className={fx(a, 'plan-art-float')}>
        <path
          d="M58 58H148"
          strokeWidth="10"
          strokeLinecap="round"
          style={{ stroke: SHAPE, strokeOpacity: 0.18 }}
        />
        <path
          d="M58 58H114"
          strokeWidth="10"
          strokeLinecap="round"
          style={{ stroke: ACCENT, strokeOpacity: 0.85 }}
        />
        <path d="M58 58H148" strokeWidth="1.5" strokeDasharray="2 6" style={{ stroke: PAPER }} />
      </g>
      {twinkles(a, [
        [30, 40, 3],
        [178, 42, 2.5],
        [294, 154, 3],
      ])}
    </>
  ),

  'author-beast-plan': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <g fill="none" strokeWidth="2" strokeLinecap="round" style={{ stroke: LINE }}>
        <path d="M38 54L96 36L160 100L230 42L284 66" />
        <path d="M38 54L72 144L160 100L250 154L284 66" />
        <path d="M96 36L72 144M230 42L250 154" />
      </g>
      <path
        d="M38 54L96 36L160 100L230 42L284 66"
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="4 7"
        className={fx(a, 'plan-art-float-slow')}
        style={{ stroke: SPARK }}
      />
      <g strokeWidth="2" style={{ fill: SHAPE, stroke: PAPER }}>
        <circle cx="38" cy="54" r="9" />
        <circle cx="96" cy="36" r="9" />
        <circle cx="230" cy="42" r="9" />
        <circle cx="284" cy="66" r="9" />
        <circle cx="72" cy="144" r="9" />
        <circle cx="250" cy="154" r="9" />
      </g>
      <circle cx="160" cy="100" r="39" strokeWidth="3" style={{ fill: ACCENT, stroke: PAPER }} />
      <text
        x="160"
        y="110"
        textAnchor="middle"
        fontSize="30"
        fontWeight="800"
        style={{ fill: PAPER }}
      >
        50
      </text>
      {twinkles(a, [
        [30, 116, 2.5],
        [294, 124, 2.5],
        [154, 28, 3],
      ])}
    </>
  ),

  // ── Graphs Deep Dive — a constellation mid-BFS, frontier rings expanding ──
  'graphs-deep-dive': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <g className={fx(a, 'plan-art-float-slow')}>
        {/* BFS frontier rings radiating from the source */}
        <g
          fill="none"
          strokeWidth="2"
          strokeDasharray="3 6"
          strokeLinecap="round"
          style={{ stroke: SPARK }}
        >
          <circle cx="118" cy="96" r="44" className={fx(a, 'plan-art-twinkle')} />
          <circle
            cx="118"
            cy="96"
            r="80"
            className={fx(a, 'plan-art-twinkle')}
            style={{ stroke: SPARK, animationDelay: '1.1s' }}
          />
        </g>
        <g strokeWidth="1.5" style={{ stroke: LINE }}>
          <path d="M118 96L184 54M118 96L190 138M118 96L58 48M184 54L252 88M190 138L252 88M252 88L288 40M190 138L258 170" />
        </g>
        {/* visited nodes */}
        <g style={{ fill: SHAPE }}>
          <circle cx="118" cy="96" r="14" />
          <circle cx="184" cy="54" r="11" />
          <circle cx="190" cy="138" r="10" />
          <circle cx="252" cy="88" r="12" />
          <circle cx="58" cy="48" r="9" />
        </g>
        {/* the frontier hasn't reached these two yet */}
        <g strokeWidth="2" style={{ fill: PAPER, stroke: SHAPE }}>
          <circle cx="288" cy="40" r="8" />
          <circle cx="258" cy="170" r="9" />
        </g>
        <circle cx="118" cy="96" r="6" style={{ fill: PAPER }} />
      </g>
      {twinkles(a, [
        [40, 156, 3],
        [292, 126, 2.5],
        [64, 20, 2.5],
      ])}
    </>
  ),

  // ── DP Bootcamp — a memo table filling along the diagonal, path traced ────
  'dynamic-programming-bootcamp': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <g>
        {[0, 1, 2, 3].map((r) =>
          [0, 1, 2, 3, 4].map((c) => {
            const solved = c <= r;
            return (
              <rect
                key={`${r}-${c}`}
                x={dpX(c)}
                y={dpY(r)}
                width={DP_CELL}
                height={DP_CELL}
                rx="7"
                strokeWidth={solved ? 0 : 1.5}
                style={
                  solved
                    ? { fill: SHAPE, fillOpacity: 0.35 + (r + c) * 0.1 }
                    : { fill: PAPER, stroke: LINE }
                }
              />
            );
          }),
        )}
      </g>
      {/* the answer cell, still glowing */}
      <rect
        x={dpX(4)}
        y={dpY(3)}
        width={DP_CELL}
        height={DP_CELL}
        rx="7"
        fill="none"
        strokeWidth="2.5"
        className={fx(a, 'plan-art-twinkle')}
        style={{ stroke: SPARK }}
      />
      {/* optimal path stepping down the table */}
      <path
        d="M92 48V82H126V116H160V150H228"
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={fx(a, 'plan-art-float')}
        style={{ stroke: SPARK }}
      />
      {twinkles(a, [
        [48, 168, 3],
        [278, 40, 2.5],
        [296, 170, 2.5],
      ])}
    </>
  ),

  // ── Binary Search Mastery — ranges halving in on a number line ────────────
  'binary-search-mastery': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      {/* nested search ranges, narrowing */}
      <g style={{ fill: SHAPE }}>
        <rect x="24" y="128" width="272" height="36" rx="12" fillOpacity="0.15" />
        <rect x="24" y="132" width="140" height="28" rx="10" fillOpacity="0.3" />
        <rect x="90" y="136" width="72" height="20" rx="8" fillOpacity="0.5" />
      </g>
      {/* the discarded half, faded out */}
      <rect x="170" y="124" width="126" height="44" fillOpacity="0.6" style={{ fill: BG_LO }} />
      {/* number line with 13 ticks */}
      <g strokeWidth="2" strokeLinecap="round" style={{ stroke: LINE }}>
        <path d="M32 146H288" />
        {Array.from({ length: 13 }, (_, i) => {
          const x = 32 + (i * 256) / 12;
          return <line key={i} x1={x} y1={140} x2={x} y2={152} />;
        })}
      </g>
      {/* midpoint probe */}
      <g className={fx(a, 'plan-art-float')}>
        <path
          d="M126 112V132"
          strokeWidth="2.5"
          strokeDasharray="2 5"
          strokeLinecap="round"
          style={{ stroke: SPARK }}
        />
        <path d="M126 74L144 92L126 110L108 92Z" style={{ fill: SPARK }} />
        <path d="M126 84L134 92L126 100L118 92Z" style={{ fill: PAPER }} />
      </g>
      {twinkles(a, [
        [52, 48, 3],
        [270, 60, 2.5],
        [222, 96, 2.5],
      ])}
    </>
  ),

  // ── Two Pointers & Sliding Window — a window gliding over the array ───────
  'two-pointers-sliding-window': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      {/* the array */}
      <g strokeWidth="1.5" style={{ fill: PAPER, stroke: LINE }}>
        {Array.from({ length: 9 }, (_, i) => (
          <rect key={i} x={28 + i * 30} y="88" width="24" height="24" rx="6" />
        ))}
      </g>
      {/* the window spanning three cells */}
      <rect
        x="114"
        y="80"
        width="92"
        height="40"
        rx="10"
        strokeWidth="2"
        className={fx(a, 'plan-art-float-slow')}
        style={{ fill: ACCENT, fillOpacity: 0.25, stroke: SHAPE }}
      />
      {/* pointers closing in from both ends */}
      <g fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M56 78L74 100L56 122"
          className={fx(a, 'plan-art-float')}
          style={{ stroke: SHAPE }}
        />
        <path
          d="M264 78L246 100L264 122"
          className={fx(a, 'plan-art-float')}
          style={{ stroke: SHAPE, animationDelay: '2s' }}
        />
      </g>
      {twinkles(a, [
        [90, 42, 3],
        [236, 40, 2.5],
        [160, 162, 2.5],
      ])}
    </>
  ),
};
