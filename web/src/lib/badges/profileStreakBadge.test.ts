import { describe, it, expect } from 'vitest';
import { CERTIFICATION_RULES, requirementTarget } from '@/store/persistence/certifications';
import {
  generateProfileStreakSvg,
  computeMasteryTier,
  STREAK_BADGE_TIERS,
} from './profileStreakBadge';

describe('profileStreakBadge', () => {
  it('names tiers after the certification ladder, never an invented rank', () => {
    expect(computeMasteryTier(2, 40)).toBe('Initiate');
    expect(computeMasteryTier(25)).toBe('Foundations');
    // Practitioner and Master need their streak bar too, as the certifications do.
    expect(computeMasteryTier(120, 3)).toBe('Foundations');
    expect(computeMasteryTier(120, 7)).toBe('Practitioner');
    expect(computeMasteryTier(300, 29)).toBe('Practitioner');
    expect(computeMasteryTier(300, 30)).toBe('Master');
  });

  it('cuts each tier at its certification’s solve and streak bars', () => {
    const bar = (rule: (typeof CERTIFICATION_RULES)[number], kind: string) => {
      const requirement = rule.requirements.find((entry) => entry.kind === kind);
      return requirement ? requirementTarget(requirement) : 0;
    };
    expect(
      [...STREAK_BADGE_TIERS].reverse().map(({ tier, roomsUnlocked, streakDays }) => ({
        title: `DSA ${tier}`,
        roomsUnlocked,
        streakDays,
      })),
    ).toEqual(
      CERTIFICATION_RULES.map((rule) => ({
        title: rule.title,
        roomsUnlocked: bar(rule, 'problems_solved'),
        streakDays: bar(rule, 'day_streak'),
      })),
    );
  });

  it('paints the tier from both numbers the badge carries', () => {
    const svg = generateProfileStreakSvg({ username: 'ada', roomsUnlocked: 260, streakDays: 31 });
    expect(svg).toMatch(/>\s*Master\s*<\/text>/);
    expect(svg).not.toMatch(/Grandmaster|Memory Architect/);
  });

  it('generates valid SVG with customized username and metrics', () => {
    const svg = generateProfileStreakSvg({
      username: 'octocat',
      roomsUnlocked: 24,
      streakDays: 12,
      theme: 'cyber',
    });

    expect(svg).toContain('<svg');
    expect(svg).toContain('@octocat');
    expect(svg).toContain('24 Rooms');
    expect(svg).toContain('12 Days');
    // 24 solves sits just under the DSA Foundations bar of 25.
    expect(svg).toMatch(/>\s*Initiate\s*<\/text>/);
    expect(svg).toContain('#06b6d4');
  });

  it('escapes the handle so typed markup stays text in the painted preview', () => {
    const svg = generateProfileStreakSvg({
      username: '"><img src=x onerror=alert(1)>',
      roomsUnlocked: Number.NaN,
      streakDays: 3.7,
    });

    expect(svg).not.toContain('<img');
    expect(svg).toContain('@&quot;&gt;&lt;img src=x onerror=alert(1)&gt;');
    expect(svg).toContain('for &quot;&gt;&lt;img');
    expect(svg).toContain('14 Rooms');
    expect(svg).toContain('3 Days');
  });

  it('supports gold theme and defaults gracefully', () => {
    const svg = generateProfileStreakSvg({
      username: 'alice',
      theme: 'gold',
    });

    expect(svg).toContain('@alice');
    expect(svg).toContain('#f59e0b');
  });
});
