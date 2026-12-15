import { describe, expect, it } from 'vitest';
import { MEMORY_ROOM_GRAMMAR } from '@/content/_generated/memoryRoomGrammar';
import { MEMORY_LANGUAGE_SHOWCASE } from '@/content/_generated/memoryLanguageShowcase';
import { buildShowcase, firstClause, plain } from './buildShowcase';
import { selectInferences } from './selectInferences';

describe('buildShowcase', () => {
  it('strips markdown and section references from copy', () => {
    expect(plain('**Depth-first search** — walks (§3.1) the structure, see §4.3 and `dfs`.')).toBe(
      'Depth-first search — walks the structure, see and dfs.',
    );
    expect(plain('Miner badger: headlamp helmet (paste block §3.6)')).toBe(
      'Miner badger: headlamp helmet',
    );
    expect(firstClause('First clause — second clause; third. Fourth sentence')).toBe(
      'First clause',
    );
    expect(firstClause('x'.repeat(200), 20)).toHaveLength(20);
    // A dash inside brackets is not the clause break: cutting there left
    // "(usually nested" with its bracket open.
    expect(
      firstClause(
        'Parcels arriving through a wall slot (usually nested — boxes in boxes) at the door',
      ),
    ).toBe('Parcels arriving through a wall slot (usually nested — boxes in boxes) at the door');
    // A separator left at the front by the bold-lead split is not content.
    expect(firstClause(', floor to ceiling: drawers inside drawers')).toBe(
      'Floor to ceiling: drawers inside drawers',
    );
    expect(firstClause(': a plain wooden board of ledges')).toBe('A plain wooden board of ledges');
    // "Mr. Null" is a name, not the end of a sentence.
    expect(firstClause("Mr. Null's blank stare through the doorway; the human's recoil")).toBe(
      "Mr. Null's blank stare through the doorway",
    );
  });

  it('keeps every carrier and the whole recipe for a state', () => {
    const showcase = buildShowcase(MEMORY_ROOM_GRAMMAR);
    const invalid = showcase.states.find((s) => s.event === 'Invalidity')!;
    expect(invalid.cue.startsWith('Mr. Null')).toBe(true);
    expect(invalid.cue.length).toBeGreaterThan(60);
    const success = showcase.states.find((s) => /Success/.test(s.event))!;
    expect(success.carriedBy).toContain(';');
    const sorting = showcase.modifiers.find((m) => m.name === 'Sorting')!;
    expect(sorting.infers).toContain('sort()');
    expect(sorting.guard).toContain('greedy-grab');
    expect(showcase.settings[0]!.detail).toBe('one long run of identical bins');
  });

  it('keeps essential technique distinctions after the first clause', () => {
    const meanings = new Map(
      buildShowcase(MEMORY_ROOM_GRAMMAR).beacons.map((beacon) => [beacon.id, beacon.meaning]),
    );
    expect(meanings.get('big-head')).toContain(
      'enlarged lower body = bottom-up construction from base cases',
    );
    expect(meanings.get('family-table')).toContain('the root is the family head');
    expect(meanings.get('shortest-rope')).toContain('skip any edge that closes a loop');
    expect(meanings.get('booking-board')).toContain(
      'merging = overlapping bookings fused into one longer slat',
    );
    expect(meanings.get('height-lineup')).toContain('a data cue, not a technique');
  });

  it('preserves every inference step, guard and production field without truncation', () => {
    const showcase = buildShowcase(MEMORY_ROOM_GRAMMAR);
    const source = selectInferences(MEMORY_ROOM_GRAMMAR);
    expect(showcase.inferences.map((rule) => rule.id)).toEqual([
      'aged-wait',
      'cache-carrier',
      'shared-result',
      'lazy-work',
      'shared-handle',
      'undo-checkpoint',
      'stale-answer',
      'circular-wait',
      'producer-backpressure',
      'idempotent-press',
      'independent-copy',
      'consumed-token',
      'pigeonhole-overflow',
      'signature-collision',
      'local-recompute',
      'dangling-handle',
      'saturated-bound',
      'partial-batch',
      'overlap-correction',
      'conserved-transfer',
      'all-results-join',
      'exclusive-access',
      'order-matters',
      'fallback-tool',
      'deadline-stop',
      'propagation-lag',
    ]);
    for (const [index, rule] of source.entries()) {
      for (const [field, value] of Object.entries(rule)) {
        expect(showcase.inferences[index]![field as keyof typeof rule], `${rule.id}.${field}`).toBe(
          typeof value === 'string' ? plain(value) : value,
        );
      }
    }
  });

  it('derives a plain, complete manifest from the grammar and matches the generated file', () => {
    const showcase = buildShowcase(MEMORY_ROOM_GRAMMAR);
    expect(showcase).toEqual(MEMORY_LANGUAGE_SHOWCASE);
    expect(showcase.owners.map((o) => o.key)).toEqual(['badger', 'gigabyte', 'buffer', 'null']);
    expect(showcase.humans).toHaveLength(9);
    expect(showcase.beacons.length).toBeGreaterThanOrEqual(25);
    expect(showcase.settings.length).toBeGreaterThanOrEqual(18);
    expect(showcase.props).toHaveLength(43);
    expect(showcase.states).toHaveLength(16);
    expect(showcase.tones).toHaveLength(5);
    expect(showcase.difficulties).toHaveLength(3);
    expect(showcase.climbs).toHaveLength(7);
    const everything = JSON.stringify(showcase);
    expect(everything).not.toMatch(/§/);
    expect(everything).not.toMatch(/\*\*/);
    expect(everything).not.toMatch(/`/);
  });
});
