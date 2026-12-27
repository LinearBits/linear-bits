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
import { useId, type CSSProperties } from 'react';
import { cn } from '@/lib/utils/cn';
import { COMPANY_PLAN_TEMPLATES } from './data/companyPlanTemplates';
import { flagshipPlanScenes } from './flagshipPlanArt';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { LINE, SceneBg, twinkles, type SceneFn } from './planArtPrimitives';
import { CORE_PLAN_SCENES } from './planArtCoreScenes';
import { PATTERN_PLAN_SCENES } from './planArtPatternScenes';
import { GENERIC_PLAN_SCENES, TRACK_PLAN_SCENES } from './planArtTrackScenes';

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
    GENERIC_PLAN_SCENES[hashPick(artId, GENERIC_PLAN_SCENES.length)] ??
    GENERIC_PLAN_SCENES[0];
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

const SCENES: Record<string, SceneFn> = {
  ...CORE_PLAN_SCENES,
  ...TRACK_PLAN_SCENES,
  ...PATTERN_PLAN_SCENES,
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
