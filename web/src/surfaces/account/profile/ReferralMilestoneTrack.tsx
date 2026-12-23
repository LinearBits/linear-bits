import { CheckIcon } from 'lucide-react';
import type { ReferralMilestone } from '@/platform/api/referralsApi';
import { cn } from '@/lib/utils/cn';
import { plural } from '@/lib/utils/plural';
import { milestoneReached, nextMilestoneLine } from './referralProgram';

/** The section hue as text: the raw hue is too light for small type on paper. */
const ACCENT_INK = 'text-[var(--ph-ink,var(--text))]';

/** Track insets, in percent of the width, so the end nodes never clip. */
const START = 5;
const END = 92;

/** Node `index` (0 = the origin, 1..n = milestones), evenly spaced. */
function nodeX(index: number, count: number): number {
  return START + (index / count) * (END - START);
}

/**
 * Where the fill stops: nodes are evenly spaced, so progress is linear
 * between the two milestones the rewarded count falls between.
 */
function milestoneFillPercent(milestones: readonly ReferralMilestone[], rewarded: number): number {
  const count = milestones.length;
  let previous = 0;
  for (let i = 0; i < count; i++) {
    const target = milestones[i]!.referrals;
    if (rewarded < target) {
      const share = Math.max(0, rewarded - previous) / Math.max(1, target - previous);
      return nodeX(i, count) + share * (nodeX(i + 1, count) - nodeX(i, count));
    }
    previous = target;
  }
  return END;
}

/** From `sm` up the labels hang under their nodes; edge labels align inward. */
function labelAlign(x: number): string {
  if (x > 80) return 'sm:-translate-x-full sm:text-right';
  if (x < 20) return 'sm:text-left';
  return 'sm:-translate-x-1/2 sm:text-center';
}

/**
 * The reward ladder as one line: a node per milestone, filled up to the
 * member's rewarded count, with the reward written under each node.
 */
export function ReferralMilestoneTrack({
  milestones,
  rewarded,
}: {
  /** Already sorted ascending by `referrals`. */
  milestones: readonly ReferralMilestone[];
  rewarded: number;
}) {
  if (!milestones.length) return null;
  const count = milestones.length;
  const last = milestones[count - 1]!.referrals;
  const fill = milestoneFillPercent(milestones, rewarded);
  const next = nextMilestoneLine(milestones, rewarded);

  return (
    <div className="pf-inset mt-5" data-testid="referral-milestones">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4 className="pf-subhead">Milestone rewards</h4>
        <p
          className={cn('text-xs font-semibold', ACCENT_INK)}
          data-testid="referral-next-milestone"
        >
          {next ?? 'Every milestone unlocked — thank you for sharing.'}
        </p>
      </div>
      <svg
        className="mt-2 block h-8 w-full overflow-visible"
        role="img"
        aria-label={`${rewarded} ${plural(rewarded, 'friend')} activated; the last milestone is ${last}`}
      >
        <line
          x1={`${START}%`}
          x2={`${END}%`}
          y1="16"
          y2="16"
          className="pf-track-base stroke-edge"
          strokeWidth="4"
          strokeLinecap="round"
        />
        {rewarded > 0 ? (
          <line
            x1={`${START}%`}
            x2={`${fill}%`}
            y1="16"
            y2="16"
            className="pf-track-fill stroke-accent"
            strokeWidth="4"
            strokeLinecap="round"
            data-testid="referral-milestone-fill"
          />
        ) : null}
        <circle cx={`${START}%`} cy="16" r="4" className="pf-track-origin fill-accent" />
        {milestones.map((milestone, index) => {
          const reached = milestoneReached(milestone, rewarded);
          const x = `${nodeX(index + 1, count)}%`;
          return (
            <g key={milestone.referrals} data-reached={reached ? 'true' : 'false'}>
              <circle cx={x} cy="16" r="11" strokeWidth="2" className="pf-track-node" />
              <text
                x={x}
                y="16"
                dy="0.35em"
                textAnchor="middle"
                className="pf-track-label text-[length:var(--fs-tight,11px)] font-bold"
              >
                {milestone.referrals}
              </text>
            </g>
          );
        })}
      </svg>
      <ol className="mt-1 grid gap-1 sm:relative sm:block sm:h-9" aria-label="Milestones">
        {milestones.map((milestone, index) => {
          const reached = milestoneReached(milestone, rewarded);
          const x = nodeX(index + 1, count);
          return (
            <li
              key={milestone.referrals}
              data-testid="referral-milestone"
              data-reached={reached ? 'true' : 'false'}
              className={cn(
                'flex items-baseline gap-1.5 text-[length:var(--fs-tight,11px)] leading-tight',
                'sm:absolute sm:top-0 sm:block sm:w-24',
                labelAlign(x),
              )}
              // Only takes effect once `sm:absolute` positions the label.
              style={{ left: `${x}%` }}
            >
              <span className={cn('block font-semibold', reached ? ACCENT_INK : 'text-ink')}>
                {reached ? (
                  <CheckIcon className="mr-0.5 inline h-3 w-3" aria-hidden="true" />
                ) : null}
                {milestone.referrals} {plural(milestone.referrals, 'friend')}
              </span>
              <span className="block text-ink3">{milestone.reward_label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
