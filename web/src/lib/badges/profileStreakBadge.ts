/**
 * Generator for the GitHub profile streak badge SVG. The /streak-badge tool
 * downloads it as a file the learner commits beside their README:
 * [![Self-reported recall streak (not verified by LinearBits)](./linearbits-streak.svg)](https://linearbits.com/streak-badge)
 * No server route renders badges, and the numbers are whatever the visitor
 * typed, so the card itself says it is self-reported.
 */

/**
 * The badge's tiers are the certification ladder (DSA Foundations, Practitioner,
 * Master in `store/persistence/certifications.ts`), highest first, cut at the
 * solve and streak bars — the two numbers a badge carries. `lib` cannot import
 * the store, so `profileStreakBadge.test.ts` pins these bars to those rules.
 */
export const STREAK_BADGE_TIERS = [
  { tier: 'Master', roomsUnlocked: 250, streakDays: 30 },
  { tier: 'Practitioner', roomsUnlocked: 100, streakDays: 7 },
  { tier: 'Foundations', roomsUnlocked: 25, streakDays: 0 },
] as const;

/** Below the first certification bar. */
const STARTING_TIER = 'Initiate';

export type StreakBadgeTier = typeof STARTING_TIER | (typeof STREAK_BADGE_TIERS)[number]['tier'];

export interface StreakBadgeOptions {
  username: string;
  roomsUnlocked?: number | undefined;
  streakDays?: number | undefined;
  tier?: StreakBadgeTier | undefined;
  theme?: 'dark' | 'cyber' | 'gold' | undefined;
}

/** The highest certification tier whose solve and streak bars both numbers clear. */
export function computeMasteryTier(roomsUnlocked: number, streakDays = 0): StreakBadgeTier {
  return (
    STREAK_BADGE_TIERS.find(
      (bar) => roomsUnlocked >= bar.roomsUnlocked && streakDays >= bar.streakDays,
    )?.tier ?? STARTING_TIER
  );
}

/** Markup is built by interpolation and painted as HTML, so text must not read as tags. */
function escapeXml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[ch]!,
  );
}

function badgeCount(value: number | undefined, fallback: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.trunc(value!)) : fallback;
}

export function generateProfileStreakSvg(options: StreakBadgeOptions): string {
  const username = escapeXml(options.username || 'developer');
  const roomsUnlocked = badgeCount(options.roomsUnlocked, 14);
  const streakDays = badgeCount(options.streakDays, 7);
  const tier = options.tier ?? computeMasteryTier(roomsUnlocked, streakDays);
  const theme = options.theme ?? 'dark';

  const themeStyles = {
    dark: {
      bgGrad1: '#0f172a',
      bgGrad2: '#020617',
      border: '#334155',
      accent: '#38bdf8',
      textMain: '#f8fafc',
      textMuted: '#94a3b8',
      crestGrad1: '#3b82f6',
      crestGrad2: '#1d4ed8',
    },
    cyber: {
      bgGrad1: '#111827',
      bgGrad2: '#030712',
      border: '#06b6d4',
      accent: '#22d3ee',
      textMain: '#f0fdf4',
      textMuted: '#67e8f9',
      crestGrad1: '#06b6d4',
      crestGrad2: '#0891b2',
    },
    gold: {
      bgGrad1: '#1c1917',
      bgGrad2: '#0c0a09',
      border: '#f59e0b',
      accent: '#fbbf24',
      textMain: '#fef3c7',
      textMuted: '#d97706',
      crestGrad1: '#f59e0b',
      crestGrad2: '#b45309',
    },
  }[theme];

  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="130" viewBox="0 0 480 130" fill="none" role="img" aria-label="Self-reported recall streak for ${username}, not verified by LinearBits">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="480" y2="130" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${themeStyles.bgGrad1}" />
      <stop offset="100%" stop-color="${themeStyles.bgGrad2}" />
    </linearGradient>
    <linearGradient id="crest" x1="20" y1="20" x2="60" y2="60" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${themeStyles.crestGrad1}" />
      <stop offset="100%" stop-color="${themeStyles.crestGrad2}" />
    </linearGradient>
    <filter id="glow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="2" stdDeviation="4" flood-color="${themeStyles.accent}" flood-opacity="0.25" />
    </filter>
  </defs>

  <!-- Container Box -->
  <rect x="1" y="1" width="478" height="128" rx="12" fill="url(#bg)" stroke="${themeStyles.border}" stroke-width="1.5" />

  <!-- LinearBits Miniature Diorama Emblem -->
  <g transform="translate(20, 25)" filter="url(#glow)">
    <rect width="44" height="44" rx="8" fill="url(#crest)" />
    <path d="M12 32 L22 12 L32 32 Z" fill="#ffffff" opacity="0.9" />
    <circle cx="22" cy="24" r="4" fill="${themeStyles.accent}" />
  </g>

  <!-- Title & Username -->
  <text x="76" y="42" fill="${themeStyles.textMain}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="16" font-weight="700">
    LinearBits &middot; @${username}
  </text>
  <text x="76" y="60" fill="${themeStyles.textMuted}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="12" font-weight="500">
    Self-reported &middot; not verified by LinearBits
  </text>

  <!-- Divider Line -->
  <line x1="20" y1="80" x2="460" y2="80" stroke="${themeStyles.border}" stroke-dasharray="3 3" opacity="0.6" />

  <!-- Metric 1: Rooms Mastered -->
  <g transform="translate(25, 92)">
    <text x="0" y="12" fill="${themeStyles.textMuted}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" text-transform="uppercase">
      Rooms Mastered
    </text>
    <text x="0" y="28" fill="${themeStyles.accent}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="800">
      ${roomsUnlocked} Rooms
    </text>
  </g>

  <!-- Metric 2: Recall Streak -->
  <g transform="translate(180, 92)">
    <text x="0" y="12" fill="${themeStyles.textMuted}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" text-transform="uppercase">
      Active Streak
    </text>
    <text x="0" y="28" fill="#f59e0b" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="15" font-weight="800">
      🔥 ${streakDays} Days
    </text>
  </g>

  <!-- Metric 3: Mastery Tier -->
  <g transform="translate(325, 92)">
    <text x="0" y="12" fill="${themeStyles.textMuted}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="11" font-weight="600" text-transform="uppercase">
      Memory Tier
    </text>
    <text x="0" y="28" fill="${themeStyles.textMain}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-size="14" font-weight="700">
      ${tier}
    </text>
  </g>
</svg>`;
}
