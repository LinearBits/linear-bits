import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { GENERATED_PROBLEM_MEMORY_ROOMS } from '@/content/_generated/problemMemoryRoomIndex';
import { MEMORY_DISTRICTS, problemRoom } from '@/lib/memory/memoryLanguage';
import {
  DAILY_POST_AVATAR_PATH,
  DAILY_POST_ICON_PATH,
  DAILY_RIDDLES,
  buildDiscordWebhookPayload,
  buildSlackWebhookPayload,
  riddleSolvePath,
} from './discordWebhook';

describe('discordWebhook', () => {
  it('builds Discord embed payload with spoiler tags and UTM links', () => {
    const riddle = DAILY_RIDDLES[0]!;
    const payload = buildDiscordWebhookPayload(riddle);

    expect(payload.username).toBe('BigO City Daily Paradox');
    expect(payload.embeds[0]!.title).toBe('🏛️ Two Sum II room · Array Avenue');
    expect(payload.embeds[0]!.fields[1]!.value).toBe('Leo, sorted rod rack + brass caliper');
    expect(payload.embeds[0]!.url).toContain('utm_source=discord');
    expect(payload.embeds[0]!.fields[0]!.value).toMatch(/^\|\|.*\|\|$/);
  });

  it('builds Slack blocks payload with actions button', () => {
    const riddle = DAILY_RIDDLES[1]!;
    const payload = buildSlackWebhookPayload(riddle);

    expect(payload.blocks[0]!.type).toBe('header');
    expect(payload.blocks[2]!.type).toBe('actions');
  });

  it('links every riddle to a problem that has a memory room', () => {
    for (const riddle of DAILY_RIDDLES) {
      expect(GENERATED_PROBLEM_MEMORY_ROOMS[riddle.problemSlug], riddle.id).toBeDefined();
    }
  });

  it('keeps the embed title free of HTML entities', () => {
    for (const riddle of DAILY_RIDDLES) {
      expect(buildDiscordWebhookPayload(riddle).embeds[0]!.title).not.toMatch(/&[a-z]+;/);
    }
  });

  it('opens the riddle in its Memory House room (or lesson), with campaign tags before the hash', () => {
    const room = DAILY_RIDDLES.find((riddle) => !riddle.problemIsLesson)!;
    expect(riddleSolvePath(room)).toBe(`/learn/memory-rooms#p/${room.problemSlug}`);
    const url = new URL(buildDiscordWebhookPayload(room).embeds[0]!.url);
    expect(url.pathname).toBe('/learn/memory-rooms');
    expect(url.searchParams.get('utm_source')).toBe('discord');
    expect(url.hash).toBe(`#p/${room.problemSlug}`);

    const lesson = DAILY_RIDDLES.find((riddle) => riddle.problemIsLesson)!;
    const lessonUrl = new URL(`https://x.test${riddleSolvePath(lesson, 'utm_source=slack')}`);
    expect(lessonUrl.searchParams.get('item')).toBe(lesson.problemSlug);
    expect(lessonUrl.searchParams.get('utm_source')).toBe('slack');
    expect(lessonUrl.hash).toBe('');
  });

  it('points the avatar and footer icon at images the app ships (B11)', () => {
    const payload = buildDiscordWebhookPayload(DAILY_RIDDLES[0]!, 'https://linearbits.com');
    expect(payload.avatar_url).toBe(`https://linearbits.com${DAILY_POST_AVATAR_PATH}`);
    for (const path of [DAILY_POST_AVATAR_PATH, DAILY_POST_ICON_PATH]) {
      expect(existsSync(resolve(__dirname, '../../../public', `.${path}`)), path).toBe(true);
    }
  });

  it('places every riddle in a registry district and describes the room the link opens', () => {
    for (const riddle of DAILY_RIDDLES) {
      const payload = buildDiscordWebhookPayload(riddle);
      const title = payload.embeds[0]!.title;
      expect(
        MEMORY_DISTRICTS.some((d) => title.endsWith(` · ${d.district}`)),
        title,
      ).toBe(true);
      expect(JSON.stringify(payload)).not.toMatch(/1:12|diorama|Counterweight|Hall of Scales/i);
      const room = riddle.problemIsLesson ? null : problemRoom(riddle.problemSlug);
      if (!riddle.problemIsLesson) expect(room, riddle.id).not.toBeNull();
      for (const object of room?.objects ?? []) {
        // The riddle's paradox draws on the room's own objects.
        expect(
          `${riddle.paradoxQuote} ${riddle.hint}`.toLowerCase(),
          `${riddle.id}: ${object}`,
        ).toContain(object.split(' ').at(-1)!.toLowerCase());
      }
    }
  });
});
