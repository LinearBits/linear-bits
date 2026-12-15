import { describe, expect, it } from 'vitest';
import { MEMORY_ROOM_PUBLIC_CAST } from '@/content/_generated/memoryRoomPublicCast';
import { BIGO_CITY_CAST } from '@/surfaces/marketing/home/city/bigOCityCast';
import { BIGO_CITY_CAST_SUMMARY } from './bigOCityCastSummary';
import { PATTERN_VERSE_CHARACTERS } from '@/surfaces/learning/learn/pattern-verse/patternVerseCharacters';
import type { MemoryRoomSceneSpec } from '@/surfaces/learning/learn/memory-room/decoder/types';
import { withAuthorBeastDepthScene } from '@/surfaces/learning/learn/memory-room/localAuthorBeastDepthRooms';
import { MEMORY_ROOM_CHARACTERS } from './memoryRoomCharacterRegistry';
import { MEMORY_ROOM_CHARACTER_IDS } from './memoryRoomCharacters';
import {
  BIG_O_LINES,
  MEMORY_DISTRICTS,
  MEMORY_PROBLEM_ROOM_IDS,
  MEMORY_TOPIC_IDS,
  castGuideId,
  guideName,
  memoryTopic,
  problemRoom,
  problemRoomLine,
  resolveTopicId,
  topicGuideLine,
} from './memoryLanguage';

/** What the memory room page draws for a problem: its depth room, else the catalog plate. */
function drawnRoom(itemId: string): { guideId: string | null; text: string } {
  const sentinel = { characters: [] } as unknown as MemoryRoomSceneSpec;
  const scene = withAuthorBeastDepthScene(sentinel, itemId);
  if (scene !== sentinel) {
    const text = [
      scene.turn,
      ...(scene.facts ?? []).flatMap((fact) => [fact.label, fact.value, fact.detail ?? '']),
      ...Object.values(scene.probe ?? {}),
    ].join(' ');
    return { guideId: scene.characters?.[0]?.id ?? null, text };
  }
  const cast = MEMORY_ROOM_PUBLIC_CAST[itemId];
  return { guideId: cast?.owner ?? cast?.performers[0] ?? null, text: '' };
}

describe('memory language registry', () => {
  it('has one district per cast world, named as the cast names it', () => {
    expect(MEMORY_DISTRICTS).toHaveLength(BIGO_CITY_CAST_SUMMARY.length);
    expect(new Set(MEMORY_DISTRICTS.map((d) => d.district)).size).toBe(MEMORY_DISTRICTS.length);
    for (const district of MEMORY_DISTRICTS) {
      // Title case, one style for every guide (no "LEO" next to "Dex").
      expect(district.guide, district.guideId).not.toMatch(/^[A-Z]{2,}$/);
      expect(guideName(district.guideId)).toBe(district.guide);
    }
  });

  it('keeps the full cast and the City cast page on the same names and districts', () => {
    const expected = MEMORY_DISTRICTS.map(({ guideId, guide, district }) => ({
      id: guideId,
      name: guide,
      district,
    }));
    expect(BIGO_CITY_CAST.map(({ id, name, district }) => ({ id, name, district }))).toEqual(
      expected,
    );
    expect(
      PATTERN_VERSE_CHARACTERS.map(({ id, name, district }) => ({ id, name, district })),
    ).toEqual(expected);
  });

  it('maps every topic to a cast district, with a reason when it has no world', () => {
    const worlds = new Set(MEMORY_DISTRICTS.map((d) => d.guideId));
    for (const id of MEMORY_TOPIC_IDS) {
      const topic = memoryTopic(id)!;
      expect(worlds.has(topic.guideId), id).toBe(true);
      expect(topicGuideLine(topic)).toBe(`${topic.guide} · ${topic.district}`);
      if (topic.via === 'runs-on') expect(topic.runsOn, id).toBeTruthy();
      else expect(topic.runsOn, id).toBeNull();
      if (id !== 'streams-io') expect(topic.hall, id).toBeTruthy();
    }
    // Every world is reached by at least one topic of its own.
    const worldTopics = MEMORY_TOPIC_IDS.map((id) => memoryTopic(id)!).filter(
      (t) => t.via === 'world',
    );
    expect(new Set(worldTopics.map((t) => t.guideId))).toEqual(worlds);
  });

  it('decides the topics that have no world of their own (D1)', () => {
    const guideOf = (id: string) => memoryTopic(id)!.guideId;
    expect(guideOf('two-pointers')).toBe('link');
    expect(guideOf('sliding-window')).toBe('link');
    expect(guideOf('binary-search')).toBe('link');
    expect(guideOf('greedy')).toBe('link');
    expect(guideOf('intervals')).toBe('link');
    expect(guideOf('sorting')).toBe('link');
    expect(guideOf('dynamic-programming')).toBe('h');
    expect(guideOf('backtracking')).toBe('tya');
    expect(guideOf('heaps')).toBe('gigabyte');
    expect(guideOf('tries')).toBe('leo');
    expect(guideOf('union-find')).toBe('bruno');
  });

  it('resolves the spellings pages and courses use', () => {
    expect(resolveTopicId('dp')).toBe('dynamic-programming');
    expect(resolveTopicId('bfs-dfs')).toBe('bfs');
    expect(resolveTopicId('Hash-Map')).toBe('hash-maps');
    expect(resolveTopicId('nope')).toBeNull();
    expect(memoryTopic('nope')).toBeNull();
  });

  it('keeps the Big-O lines a transit overlay, never districts', () => {
    const districts = new Set(MEMORY_DISTRICTS.map((d) => d.district));
    for (const line of BIG_O_LINES) {
      expect(districts.has(line.name)).toBe(false);
      expect(line.name).toMatch(/Line|Express/);
    }
  });

  it('describes each problem room as the memory room page draws it', () => {
    for (const itemId of MEMORY_PROBLEM_ROOM_IDS) {
      const room = problemRoom(itemId)!;
      const drawn = drawnRoom(itemId);
      expect(drawn.guideId, itemId).toBe(room.guideId);
      expect(drawn.text, `${itemId} has room text`).not.toBe('');
      for (const object of room.objects) {
        expect(drawn.text.toLowerCase(), `${itemId}: ${object}`).toContain(object.toLowerCase());
      }
    }
  });

  it('pins Two Sum II to Leo with the rod rack and brass caliper', () => {
    const room = problemRoom('two-sum-sorted')!;
    expect(problemRoomLine(room)).toBe('Leo, sorted rod rack + brass caliper');
    // The room is Leo's; the topic it is filed under is still Link's Array Avenue.
    expect(topicGuideLine(room.topic)).toBe('Link · Array Avenue');
  });

  it('features only rooms it can describe, filed under the same topic', () => {
    for (const id of MEMORY_TOPIC_IDS) {
      const topic = memoryTopic(id)!;
      if (!topic.featuredRoom) continue;
      expect(problemRoom(topic.featuredRoom)?.topic.id, id).toBe(id);
    }
  });

  it('names every room character once, matching the room registry outside the cast', () => {
    for (const id of MEMORY_ROOM_CHARACTER_IDS) {
      const name = guideName(id);
      if (castGuideId(id)) {
        expect(
          MEMORY_DISTRICTS.some((d) => d.guide === name),
          id,
        ).toBe(true);
      } else {
        expect(name, id).toBe(MEMORY_ROOM_CHARACTERS[id].name);
      }
    }
    expect(guideName('prof-quest')).toBe('Quest');
  });
});
