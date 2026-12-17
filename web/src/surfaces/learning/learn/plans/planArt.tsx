/**
 * Plan hero art — hand-drawn inline SVG scenes for the plans hub (no external
 * assets, CSP-safe). Each scene fills its panel like a photo (`slice`) unless
 * `fit="contain"` (`meet`) is set, so short banners can show the whole drawing.
 * Scenes theme to the card accent through `.plan-art` palette vars, and come
 * alive with the `plan-art-*` keyframes (auto-disabled under reduced motion).
 *
 * Coloring rule: CSS `var()`/`color-mix()` are invalid in SVG presentation
 * attributes (they fail silently), so every fill/stroke goes through the
 * `style` prop. Gradient ids are namespaced per instance via useId so many
 * cards can render the same scene without id collisions.
 */
import { useId, type CSSProperties, type ReactElement } from 'react';
import { cn } from '@/lib/utils/cn';
import { COMPANY_PLAN_TEMPLATES } from './data/companyPlanTemplates';
import { flagshipPlanScenes } from './flagshipPlanArt';
import { hasOwn } from '@/lib/runtime/hasOwn';

export interface PlanArtProps {
  artId: string;
  className?: string;
  /** Apply the floating/twinkling motion. Off for grid cards; on for heroes. */
  animated?: boolean;
  /** Override the scene accent (any CSS color). Defaults to `var(--accent)`. */
  accent?: string;
  /**
   * How the 320×200 scene fills its panel. Cover (default) slices like a photo
   * on grid cards. Contain keeps the whole drawing visible in short banners.
   */
  fit?: 'cover' | 'contain';
}

export function PlanArt({
  artId,
  className,
  animated = true,
  accent,
  fit = 'cover',
}: PlanArtProps) {
  const raw = useId().replace(/:/g, '');
  const g = (s: string) => `${raw}-${s}`;
  const scene =
    (hasOwn(SCENES, artId) ? SCENES[artId] : undefined) ??
    GENERIC_SCENES[hashPick(artId, GENERIC_SCENES.length)] ??
    GENERIC_SCENES[0];
  return (
    <svg
      viewBox="0 0 320 200"
      preserveAspectRatio={fit === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice'}
      className={cn('plan-art', className)}
      style={accent ? ({ '--plan-art-accent': accent } as CSSProperties) : undefined}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-hidden="true"
    >
      {scene(g, animated)}
    </svg>
  );
}

/** True if a bespoke scene exists for this id (templates, sessions, empty). */
export function hasPlanArt(artId: string): boolean {
  return hasOwn(SCENES, artId);
}

/** Tiny stable string hash → bucket index, so a plan keeps its scene forever. */
function hashPick(key: string, buckets: number): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return Math.abs(h) % buckets;
}

type SceneFn = (g: (s: string) => string, animated: boolean) => ReactElement;

const fx = (animated: boolean, cls: string) => (animated ? cls : undefined);

const ACCENT = 'var(--plan-art-accent)';
const BG_HI = 'var(--plan-art-bg-hi)';
const BG_LO = 'var(--plan-art-bg-lo)';
const SHAPE = 'var(--plan-art-shape)';
const PAPER = 'var(--plan-art-paper)';
const LINE = 'var(--plan-art-line)';
const SPARK = 'var(--plan-art-spark)';

function SceneBg({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: BG_HI }} />
          <stop offset="1" style={{ stopColor: BG_LO }} />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${id})`} />
    </>
  );
}

function twinkles(
  animated: boolean,
  points: ReadonlyArray<readonly [number, number, number]>,
  color: string = SPARK,
) {
  return (
    <g style={{ fill: color }}>
      {points.map(([cx, cy, r], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r={r}
          className={fx(animated, 'plan-art-twinkle')}
          style={{ animationDelay: `${(i * 0.4).toFixed(2)}s` }}
        />
      ))}
    </g>
  );
}

// Stopwatch face shared by the two session scenes; each adds its own dressing.
const DIAL_TICKS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * Math.PI) / 6;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  return [140 + sin * 40, 112 - cos * 40, 140 + sin * 47, 112 - cos * 47] as const;
});
const WATCH_C = 2 * Math.PI * 54;

function stopwatch(g: (s: string) => string, a: boolean, arcFraction: number) {
  const dashOn = (WATCH_C * arcFraction).toFixed(1);
  const dashOff = (WATCH_C * (1 - arcFraction)).toFixed(1);
  return (
    <>
      <SceneBg id={g('bg')} />
      <g style={{ fill: SHAPE }}>
        <rect x="132" y="28" width="16" height="14" rx="3" />
        <rect x="136" y="40" width="8" height="12" />
        <rect x="94" y="50" width="16" height="9" rx="3" transform="rotate(-40 102 54)" />
      </g>
      <circle cx="140" cy="112" r="54" strokeWidth="8" style={{ fill: PAPER, stroke: SHAPE }} />
      <g strokeWidth="2" strokeLinecap="round" style={{ stroke: LINE }}>
        {DIAL_TICKS.map(([x1, y1, x2, y2], i) => (
          <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
        ))}
      </g>
      {/* Progress arc — rotation lives on the wrapper so the twinkle scale
          animation (which replaces the element transform) can't undo it. */}
      <g transform="rotate(-90 140 112)">
        <circle
          cx="140"
          cy="112"
          r="54"
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${dashOn} ${dashOff}`}
          className={fx(a, 'plan-art-twinkle')}
          style={{ stroke: SPARK }}
        />
      </g>
      <path d="M140 112L161 91" strokeWidth="4" strokeLinecap="round" style={{ stroke: SHAPE }} />
      <circle cx="140" cy="112" r="5" style={{ fill: SHAPE }} />
      <circle cx="140" cy="112" r="2" style={{ fill: PAPER }} />
    </>
  );
}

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

const SCENES: Record<string, SceneFn> = {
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

  ...flagshipPlanScenes((id) => <SceneBg id={id} />, twinkles),
  // ── Empty plan — a blank slate waiting for its first problem ──────────────
  empty: (g, a) => (
    <>
      <SceneBg id={g('bg')} />
      <rect
        x="92"
        y="48"
        width="136"
        height="104"
        rx="16"
        fill="none"
        strokeWidth="2"
        strokeDasharray="6 8"
        strokeLinecap="round"
        style={{ stroke: LINE }}
      />
      <g fill="none" strokeWidth="4" strokeLinecap="round" style={{ stroke: LINE }}>
        <path d="M160 84V116M144 100H176" />
      </g>
      {twinkles(
        a,
        [
          [118, 66, 2.5],
          [204, 134, 2.5],
        ],
        LINE,
      )}
    </>
  ),
};

for (const t of COMPANY_PLAN_TEMPLATES) SCENES[t.id] = SCENES['big-tech-interview']!;

// Scenes for user-created plans — hash-picked by plan id so each plan keeps a
// stable identity without any stored art field.
const GENERIC_SCENES: readonly [SceneFn, SceneFn, SceneFn, SceneFn] = [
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
