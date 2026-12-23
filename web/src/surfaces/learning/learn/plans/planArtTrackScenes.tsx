import {
  fx,
  LINE,
  PAPER,
  SceneBg,
  SHAPE,
  SPARK,
  stopwatch,
  twinkles,
  type SceneFn,
} from './planArtPrimitives';

export const TRACK_PLAN_SCENES: Record<string, SceneFn> = {
  // ── Big Tech Interview — a skyline climbing toward the beacon ─────────────
  'big-tech-interview': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      {/* ascending towers */}
      <g style={{ fill: SHAPE }}>
        <rect x="30" y="112" width="40" height="64" fillOpacity="0.45" />
        <rect x="78" y="88" width="44" height="88" fillOpacity="0.6" />
        <rect x="130" y="64" width="46" height="112" fillOpacity="0.75" />
        <rect x="184" y="40" width="48" height="136" fillOpacity="0.9" />
        <rect x="240" y="20" width="50" height="156" />
      </g>
      {/* lit windows */}
      <g style={{ fill: PAPER }}>
        <rect x="40" y="122" width="7" height="7" rx="1.5" />
        <rect x="54" y="122" width="7" height="7" rx="1.5" />
        <rect x="40" y="138" width="7" height="7" rx="1.5" />
        <rect x="90" y="100" width="7" height="7" rx="1.5" />
        <rect x="104" y="100" width="7" height="7" rx="1.5" />
        <rect x="90" y="116" width="7" height="7" rx="1.5" />
        <rect x="104" y="132" width="7" height="7" rx="1.5" />
        <rect x="142" y="76" width="7" height="7" rx="1.5" />
        <rect x="156" y="76" width="7" height="7" rx="1.5" />
        <rect x="156" y="92" width="7" height="7" rx="1.5" />
        <rect x="142" y="108" width="7" height="7" rx="1.5" />
        <rect x="196" y="52" width="8" height="8" rx="1.5" />
        <rect x="210" y="52" width="8" height="8" rx="1.5" />
        <rect x="196" y="68" width="8" height="8" rx="1.5" />
        <rect x="210" y="84" width="8" height="8" rx="1.5" />
        <rect x="252" y="32" width="8" height="8" rx="1.5" />
        <rect x="266" y="32" width="8" height="8" rx="1.5" />
        <rect x="252" y="48" width="8" height="8" rx="1.5" />
        <rect x="266" y="64" width="8" height="8" rx="1.5" />
        <rect x="252" y="80" width="8" height="8" rx="1.5" />
      </g>
      {/* trajectory across the rooftops */}
      <path
        d="M50 104L100 80L153 56L208 32L262 12"
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="1 8"
        className={fx(a, 'plan-art-float')}
        style={{ stroke: SPARK }}
      />
      <circle
        cx="265"
        cy="12"
        r="5"
        className={fx(a, 'plan-art-twinkle')}
        style={{ fill: SPARK }}
      />
      {twinkles(a, [
        [24, 40, 2.5],
        [156, 24, 3],
        [304, 92, 2.5],
      ])}
    </>
  ),

  // ── Hard Interview Gauntlet — the summit push, storm still overhead ───────
  'hard-interview': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      {/* back and front peaks */}
      <path d="M40 176L150 62L244 176Z" fillOpacity="0.4" style={{ fill: SHAPE }} />
      <path d="M124 176L218 44L310 176Z" fillOpacity="0.85" style={{ fill: SHAPE }} />
      {/* snow cap */}
      <path d="M218 44L238 72L228 68L218 80L207 66L198 72Z" style={{ fill: PAPER }} />
      {/* the climbing route */}
      <path
        d="M146 172C168 150 186 140 196 118C206 96 210 70 217 48"
        fill="none"
        strokeWidth="2.5"
        strokeDasharray="4 6"
        strokeLinecap="round"
        style={{ stroke: PAPER }}
      />
      {/* summit flag */}
      <g className={fx(a, 'plan-art-float')}>
        <path d="M218 44V22" strokeWidth="2.5" strokeLinecap="round" style={{ stroke: PAPER }} />
        <path d="M218 22L238 28L218 34Z" style={{ fill: SPARK }} />
      </g>
      {/* the storm you train through — bolt leans toward the danger token */}
      <path
        d="M78 28L58 64H72L62 94L90 52H73Z"
        className={fx(a, 'plan-art-float-slow')}
        style={{ fill: 'color-mix(in srgb, var(--bad) 65%, var(--plan-art-accent))' }}
      />
      {twinkles(a, [
        [116, 36, 3],
        [284, 44, 2.5],
        [36, 120, 2.5],
      ])}
    </>
  ),

  // ── Backtracking Patterns — explore, prune, keep the winning branch ───────
  'backtracking-patterns': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <g className={fx(a, 'plan-art-float-slow')}>
        {/* explored edges */}
        <g fill="none" strokeWidth="1.5" style={{ stroke: LINE }}>
          <path d="M160 40L96 88M160 40L224 88M96 88L56 142M224 88L192 142" />
        </g>
        {/* pruned edge — dashed, with a small cut mark */}
        <path
          d="M224 88L268 142"
          fill="none"
          strokeWidth="1.5"
          strokeDasharray="4 5"
          style={{ stroke: LINE }}
        />
        <g strokeWidth="2" strokeLinecap="round" style={{ stroke: SHAPE }}>
          <path d="M240 104L252 116M252 104L240 116" />
        </g>
        {/* the winning path, retraced */}
        <path
          d="M160 40L96 88L132 142"
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={fx(a, 'plan-art-twinkle')}
          style={{ stroke: SPARK }}
        />
        {/* nodes */}
        <g style={{ fill: SHAPE }}>
          <circle cx="160" cy="40" r="10" />
          <circle cx="96" cy="88" r="8" />
          <circle cx="224" cy="88" r="8" />
        </g>
        <g strokeWidth="2" style={{ fill: PAPER, stroke: SHAPE }}>
          <circle cx="56" cy="142" r="7" />
          <circle cx="192" cy="142" r="7" />
          <circle cx="268" cy="142" r="7" strokeDasharray="3 3" />
        </g>
        <circle
          cx="132"
          cy="142"
          r="9"
          className={fx(a, 'plan-art-twinkle')}
          style={{ fill: SPARK }}
        />
      </g>
      {twinkles(a, [
        [40, 44, 3],
        [284, 40, 2.5],
        [288, 178, 2.5],
      ])}
    </>
  ),

  // ── Trees & Heaps Essentials — a tidy tree, heap badge in the corner ──────
  'trees-heaps-essentials': (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      {/* the binary tree */}
      <g fill="none" strokeWidth="1.5" style={{ stroke: LINE }}>
        <path d="M130 48L76 104M130 48L184 104M76 104L44 156M76 104L108 156M184 104L152 156M184 104L216 156" />
      </g>
      <g style={{ fill: SHAPE }}>
        <circle cx="130" cy="48" r="10" />
        <circle cx="76" cy="104" r="9" />
        <circle cx="184" cy="104" r="9" />
      </g>
      <g strokeWidth="2" style={{ fill: PAPER, stroke: SHAPE }}>
        <circle cx="44" cy="156" r="7" />
        <circle cx="108" cy="156" r="7" />
        <circle cx="152" cy="156" r="7" />
        <circle cx="216" cy="156" r="7" />
      </g>
      {/* heap badge */}
      <g className={fx(a, 'plan-art-float-slow')}>
        <path
          d="M262 30L294 88H230Z"
          strokeWidth="2.5"
          strokeLinejoin="round"
          style={{ fill: PAPER, stroke: SHAPE }}
        />
        <circle cx="262" cy="56" r="7" style={{ fill: SHAPE }} />
        <circle
          cx="248"
          cy="76"
          r="5.5"
          className={fx(a, 'plan-art-twinkle')}
          style={{ fill: SPARK }}
        />
        <circle cx="276" cy="76" r="5.5" style={{ fill: SHAPE }} />
      </g>
      {twinkles(a, [
        [36, 36, 3],
        [250, 130, 2.5],
        [288, 168, 2.5],
      ])}
    </>
  ),

  // ── Sprint session (<45 min) — a stopwatch just getting going, bolt hot ───
  'session-sprint': (g, a) => (
    <>
      {stopwatch(g, a, 0.33)}
      <path
        d="M262 44L240 84H256L244 120L276 70H258Z"
        className={fx(a, 'plan-art-float')}
        style={{ fill: 'var(--warn)' }}
      />
      <g strokeWidth="4" strokeLinecap="round" style={{ stroke: LINE }}>
        <path d="M36 84H58M28 108H52M36 132H58" className={fx(a, 'plan-art-float-slow')} />
      </g>
      {twinkles(a, [
        [292, 148, 3],
        [232, 168, 2.5],
        [56, 36, 2.5],
      ])}
    </>
  ),

  // ── Hour session (≥45 min) — a nearly full dial, work blocks in orbit ─────
  'session-hour': (g, a) => (
    <>
      {stopwatch(g, a, 0.83)}
      {[
        [228, 36, 0],
        [252, 96, 1],
        [228, 152, 2],
      ].map(([x, y, i]) => (
        <g
          key={i}
          className={fx(a, i === 1 ? 'plan-art-float-slow' : 'plan-art-float')}
          style={{ animationDelay: `${(i ?? 0) * 0.7}s` }}
        >
          <rect
            x={x}
            y={y}
            width="34"
            height="24"
            rx="6"
            strokeWidth="1.5"
            style={{ fill: PAPER, stroke: SHAPE }}
          />
          <path
            d={`M${(x ?? 0) + 7} ${(y ?? 0) + 9}H${(x ?? 0) + 27}M${(x ?? 0) + 7} ${(y ?? 0) + 16}H${(x ?? 0) + 20}`}
            strokeWidth="2"
            strokeLinecap="round"
            style={{ stroke: LINE }}
          />
        </g>
      ))}
      {twinkles(a, [
        [296, 70, 2.5],
        [300, 140, 3],
        [48, 44, 2.5],
      ])}
    </>
  ),
};

// Scenes for user-created plans — hash-picked by plan id so each plan keeps a
// stable identity without any stored art field.
export const GENERIC_PLAN_SCENES: readonly [SceneFn, SceneFn, SceneFn, SceneFn] = [
  // Checklist card — steady progress, one box left to tick.
  (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <rect
        x="100"
        y="40"
        width="120"
        height="124"
        rx="14"
        strokeWidth="1.5"
        style={{ fill: PAPER, stroke: LINE }}
      />
      <rect x="114" y="54" width="64" height="8" rx="4" fillOpacity="0.7" style={{ fill: SHAPE }} />
      {[78, 102, 126].map((y, i) => (
        <g key={y}>
          {i < 2 ? (
            <>
              <circle cx="123" cy={y + 3} r="7" style={{ fill: SHAPE }} />
              <path
                d={`M120 ${y + 3}l2.5 2.5 4.5-5`}
                fill="none"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ stroke: PAPER }}
              />
            </>
          ) : (
            <circle
              cx="123"
              cy={y + 3}
              r="7"
              fill="none"
              strokeWidth="2"
              style={{ stroke: LINE }}
            />
          )}
          <rect x="136" y={y} width={i === 1 ? 52 : 68} height="6" rx="3" style={{ fill: LINE }} />
        </g>
      ))}
      <g className={fx(a, 'plan-art-float')}>
        <circle cx="212" cy="148" r="14" style={{ fill: SPARK }} />
        <path
          d="M206 148l4.5 4.5 8-9"
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ stroke: PAPER }}
        />
      </g>
      {twinkles(a, [
        [64, 62, 3],
        [252, 54, 2.5],
        [66, 150, 2.5],
      ])}
    </>
  ),

  // Summit flag — rolling hills, sun out, flag planted on the crest.
  (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <circle
        cx="250"
        cy="54"
        r="18"
        className={fx(a, 'plan-art-twinkle')}
        style={{ fill: SPARK }}
      />
      <g fill="none" strokeWidth="2" strokeLinecap="round" style={{ stroke: LINE }}>
        <path d="M80 44q7-7 14 0q7-7 14 0M182 28q6-6 12 0q6-6 12 0" />
      </g>
      <path d="M0 200V150Q80 92 160 138T320 122V200Z" fillOpacity="0.4" style={{ fill: SHAPE }} />
      <path d="M0 200V172Q110 122 200 156T320 168V200Z" fillOpacity="0.7" style={{ fill: SHAPE }} />
      <g className={fx(a, 'plan-art-float')}>
        <path d="M126 124V88" strokeWidth="3" strokeLinecap="round" style={{ stroke: PAPER }} />
        <path d="M126 88L150 96L126 104Z" style={{ fill: SPARK }} />
      </g>
      {twinkles(a, [
        [46, 40, 3],
        [296, 44, 2.5],
        [200, 70, 2.5],
      ])}
    </>
  ),

  // Target rings — the arrow already home in the bullseye.
  (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <circle cx="150" cy="108" r="60" strokeWidth="3" style={{ fill: PAPER, stroke: SHAPE }} />
      <circle
        cx="150"
        cy="108"
        r="42"
        fill="none"
        strokeWidth="8"
        strokeOpacity="0.5"
        style={{ stroke: SHAPE }}
      />
      <circle
        cx="150"
        cy="108"
        r="24"
        fill="none"
        strokeWidth="8"
        strokeOpacity="0.75"
        style={{ stroke: SHAPE }}
      />
      <circle
        cx="150"
        cy="108"
        r="9"
        className={fx(a, 'plan-art-twinkle')}
        style={{ fill: SPARK }}
      />
      <g className={fx(a, 'plan-art-float')}>
        <path d="M232 28L156 102" strokeWidth="4" strokeLinecap="round" style={{ stroke: SHAPE }} />
        <path d="M150 108L168 104L156 96Z" style={{ fill: SHAPE }} />
        <g strokeWidth="3" strokeLinecap="round" style={{ stroke: SPARK }}>
          <path d="M226 22l10-2-2 10M216 32l10-2-2 10" />
        </g>
      </g>
      {twinkles(a, [
        [52, 58, 3],
        [280, 140, 2.5],
        [64, 158, 2.5],
      ])}
    </>
  ),

  // Orbiting dots — problems circling until they're pulled in.
  (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <g fill="none" strokeWidth="1.5" strokeDasharray="2 6" style={{ stroke: LINE }}>
        <ellipse cx="160" cy="102" rx="95" ry="38" />
        <ellipse cx="160" cy="102" rx="95" ry="38" transform="rotate(-24 160 102)" />
      </g>
      <circle cx="160" cy="102" r="16" style={{ fill: SHAPE }} />
      <circle cx="160" cy="102" r="6" style={{ fill: PAPER }} />
      <circle cx="65" cy="102" r="6" className={fx(a, 'plan-art-float')} style={{ fill: SPARK }} />
      <circle
        cx="243"
        cy="70"
        r="5"
        className={fx(a, 'plan-art-float-slow')}
        style={{ fill: SHAPE }}
      />
      <circle
        cx="212"
        cy="130"
        r="5"
        strokeWidth="2"
        className={fx(a, 'plan-art-float')}
        style={{ fill: PAPER, stroke: SHAPE, animationDelay: '1.6s' }}
      />
      {twinkles(a, [
        [48, 40, 3],
        [278, 156, 2.5],
        [286, 36, 2.5],
      ])}
    </>
  ),
];
