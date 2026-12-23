import {
  AnvilIcon,
  AwardIcon,
  CalendarIcon,
  FlameIcon,
  LockIcon,
  MedalIcon,
  MoonIcon,
  RepeatIcon,
  SparklesIcon,
  TargetIcon,
  TrophyIcon,
  type LucideIcon,
} from 'lucide-react';
import { Meter, Tooltip } from '@linearbits/design/components';
import { LearnWidget } from './widgets/LearnWidget';
import type { ProgressionBadge, ProgressionView } from '@/hooks/useProgression';

/** Icon names from the server's badge catalog (migration 135); unknown → Award. */
const BADGE_ICONS: Record<string, LucideIcon> = {
  sparkles: SparklesIcon,
  flame: FlameIcon,
  anvil: AnvilIcon,
  calendar: CalendarIcon,
  trophy: TrophyIcon,
  target: TargetIcon,
  repeat: RepeatIcon,
  medal: MedalIcon,
  moon: MoonIcon,
};

// One formatter for every badge: `toLocaleDateString` with options builds a new
// Intl.DateTimeFormat per call.
const BADGE_DATE = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

function badgeState(badge: ProgressionBadge): string {
  if (badge.earned) {
    if (!badge.earnedAt) return 'Earned';
    const earned = new Date(badge.earnedAt);
    return `Earned ${Number.isNaN(earned.getTime()) ? 'Invalid Date' : BADGE_DATE.format(earned)}`;
  }
  if (badge.threshold === undefined) return 'Locked';
  return `${badge.progress ?? 0}/${badge.threshold}`;
}

/**
 * Level, XP and badges. The badge list is promoted out of the disclosure it
 * used to hide behind: an icon grid stays a fixed height whatever the catalog
 * does, so there is no reason to make the learner open it.
 */
export function DashboardLevelWidget({ progression }: { progression: ProgressionView }) {
  return (
    <LearnWidget
      id="level"
      title={`Level ${progression.level}`}
      stat={`${progression.xp} XP · ${progression.earnedCount}/${progression.badges.length} badges`}
      {...(progression.badges.length === 0
        ? { teach: 'Badges unlock as you build streaks and finish courses.' }
        : {})}
    >
      <Meter
        value={progression.levelInto}
        max={progression.levelSpan}
        height={5}
        label={`${progression.levelInto} of ${progression.levelSpan} XP toward level ${progression.level + 1}`}
      />
      {progression.badges.length > 0 ? (
        <ul className="lw-badges">
          {progression.badges.map((badge) => {
            const BadgeIcon = badge.earned ? (BADGE_ICONS[badge.icon] ?? AwardIcon) : LockIcon;
            return (
              <li key={badge.id} data-earned={badge.earned ? 'yes' : 'no'}>
                {/* The bubble is aria-hidden by contract, so the badge's name
                    and state are also spelled out for AT beside it. */}
                <Tooltip label={`${badge.title} — ${badgeState(badge)}`}>
                  <BadgeIcon aria-hidden="true" />
                </Tooltip>
                <span className="sr-only">
                  {badge.title} — {badgeState(badge)}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </LearnWidget>
  );
}
