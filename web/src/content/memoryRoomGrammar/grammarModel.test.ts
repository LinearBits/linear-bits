import { describe, expect, it } from 'vitest';
import { MEMORY_ROOM_GRAMMAR } from '@/content/_generated/memoryRoomGrammar';
import {
  buildGrammarModel,
  resolveSectionRef,
  splitNameEmoji,
  stripMd,
  titleCase,
} from './grammarModel';

const model = buildGrammarModel(MEMORY_ROOM_GRAMMAR);

describe('grammar model over the generated doc', () => {
  it('carries the doc version and a complete table of contents', () => {
    expect(model.version).toMatch(/^v\d/);
    const ids = model.toc.map((t) => t.id);
    expect(ids).toEqual(
      expect.arrayContaining(['1', '2', '3', '5', '8a', '13', '15', 'amendment-log']),
    );
    const three = model.toc.find((t) => t.id === '3')!;
    expect(three.children.map((c) => c.id)).toEqual([
      '3-1',
      '3-2',
      '3-3',
      '3-4',
      '3-5',
      '3-6',
      '3-7',
    ]);
    expect(three.children[0]!.label).toBe('Owners');
  });

  it('reads the four non-human owners with their art keys', () => {
    expect(model.owners.map((o) => o.key)).toEqual(['badger', 'gigabyte', 'buffer', 'null']);
    expect(model.owners[0]!.name).toBe('Badger');
    expect(model.owners[3]!.name).toBe('Mr. Null');
    expect(model.owners[0]!.owns).toMatch(/Depth-first search/);
    expect(model.owners[0]!.infers).not.toBe('');
  });

  it('groups the beacon lexicon by family and parses ids', () => {
    expect(model.beaconFamilies.map((f) => f.key)).toEqual([
      'Paradigm',
      'Structure-transform',
      'Traversal',
      'Search & order',
      'Data cue',
      'Substrate & structure-star',
      'Validity marker',
    ]);
    const paradigm = model.beaconFamilies[0]!;
    expect(paradigm.beacons[0]).toMatchObject({
      id: 'big-head',
      name: 'DP direction proportions',
    });
    expect(paradigm.beacons[0]!.description).toMatch(
      /^choose exactly one mutually exclusive silhouette/,
    );
    expect(paradigm.beacons[0]!.meaning).toMatch(/top-down memo lookup/);
    expect(paradigm.beacons[0]!.meaning).toMatch(/bottom-up construction/);
    expect(paradigm.beacons[0]!.infers).toMatch(/memo\[state\]/);
    expect(paradigm.beacons[0]!.infers).toMatch(/dp\[r\]\[c\]/);
    const ids = model.beaconFamilies.flatMap((f) => f.beacons.map((b) => b.id));
    expect(ids).toEqual(
      expect.arrayContaining([
        'long-arms',
        'sliding-window',
        'two-windows',
        'too-hot-too-cold',
        'split-staircase',
        'gear-nest',
        'shuffled-deck',
        'booking-board',
        'null-doorway',
        'sad-return',
        'minions',
        'height-lineup',
        'taller-arrival',
      ]),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('reads the seven modifiers, nine free humans and every setting', () => {
    expect(model.modifiers.map((m) => m.name)).toEqual([
      'Sorting',
      'Frequency counting',
      'Visited or seen',
      'Partitioning',
      'Reversal',
      'Running total or prefix accumulation',
      'Duplicate detection',
    ]);
    expect(model.humans.map((h) => h.key)).toEqual([
      'prof-quest',
      'h',
      'ness',
      'tya',
      'leo',
      'ben',
      'link',
      'bruno',
      'dex',
    ]);
    expect(model.humans[0]!.name).toBe('Prof. Quest');
    expect(model.settings.length).toBeGreaterThanOrEqual(18);
    expect(model.settings[0]).toMatchObject({ structure: 'Array / list' });
    expect(model.settings[0]!.room).toMatch(/Pantry/);
  });

  it('reads the implementation prop groups by id', () => {
    expect(model.propGroups.map((g) => g.props.length)).toEqual([24, 11, 8]);
    expect(model.propGroups[0]!.props[0]).toMatchObject({ id: 'map-bare-tag-vs-keyed-tag' });
    expect(model.propGroups[1]!.props[1]).toMatchObject({ id: 'high-water-peg' });
    expect(model.propGroups[1]!.props[1]!.idNote).toMatch(/absorbs/);
  });

  it('reads state events, tones and worked examples', () => {
    expect(model.stateEvents.length).toBeGreaterThanOrEqual(8);
    expect(model.stateEvents[0]!.event).toMatch(/Success/);
    expect(model.tones.map((t) => t.register)).toEqual([
      'Steady craft',
      'Quiet suspense',
      'Warm triumph',
      'Comic chaos',
      'Hushed wonder',
    ]);
    expect(model.examples.length).toBe(25);
    expect(model.examples[0]).toMatchObject({
      title: 'Two Sum',
      subtitle: 'one-pass hash map',
      difficulty: 'Easy',
    });
    expect(model.examples[0]!.bullets.length).toBeGreaterThan(2);
    expect(model.stats).toMatchObject({
      owners: 4,
      modifiers: 7,
      humans: 9,
      examples: 25,
      tones: 5,
      climbs: 7,
    });
  });

  it('reads neutral difficulty stripes from prose and runtime danger from its table', () => {
    expect(model.difficulties).toEqual([
      { difficulty: 'Easy', color: 'Neutral', stripes: '1' },
      { difficulty: 'Medium', color: 'Neutral', stripes: '2' },
      { difficulty: 'Hard', color: 'Neutral', stripes: '3' },
    ]);
    expect(model.climbs).toHaveLength(7);
    expect(model.climbs.find((climb) => climb.complexity === 'O(n)')?.cue).toMatch(/green/);
    expect(model.climbs.find((climb) => climb.complexity === 'O(n!)')?.cue).toMatch(/volcano/);
  });
});

describe('helpers', () => {
  it('resolves section references to ids, falling back to the parent', () => {
    expect(resolveSectionRef(MEMORY_ROOM_GRAMMAR, '§3.2')).toBe('3-2');
    expect(resolveSectionRef(MEMORY_ROOM_GRAMMAR, '§5a')).toBe('5a');
    expect(resolveSectionRef(MEMORY_ROOM_GRAMMAR, '§8a(b)')).toBe('8a');
    expect(resolveSectionRef(MEMORY_ROOM_GRAMMAR, '§1.6')).toBe('1');
    expect(resolveSectionRef(MEMORY_ROOM_GRAMMAR, '§4.3')).toBe('4');
    expect(resolveSectionRef(MEMORY_ROOM_GRAMMAR, '§99')).toBeNull();
  });

  it('strips markdown and splits names from emoji', () => {
    expect(stripMd('**Big head** `big-head` — a _human_ [x](http://y)')).toBe(
      'Big head big-head — a human x',
    );
    expect(splitNameEmoji('**PROF. QUEST** 🎒')).toEqual({ name: 'Prof. Quest', emoji: '🎒' });
    expect(splitNameEmoji('**MR. NULL**')).toEqual({ name: 'Mr. Null', emoji: '' });
    expect(titleCase('H')).toBe('H');
  });
});
