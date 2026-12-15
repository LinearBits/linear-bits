import { describe, expect, it } from 'vitest';
import { MEMORY_LANGUAGE_SHOWCASE } from '@/content/_generated/memoryLanguageShowcase';
import { MEMORY_ROOM_INFERENCE_HUMAN_LIMITS, parseMemoryRoomInferences } from './roomInferences';

const context = {
  roomId: 'two-sum',
  cast: ['ness', 'tya', 'ben'],
  inferenceIds: new Set(MEMORY_LANGUAGE_SHOWCASE.inferences.map((rule) => rule.id)),
  humanIds: new Set(['ness', 'tya', 'ben', 'dex']),
};

const cue = {
  id: 'aged-wait',
  evidence: 'The same person and unfinished work appear in an earlier photograph.',
  consequence: 'A long interval has passed without finishing this task.',
  participants: ['ness'],
};

describe('parseMemoryRoomInferences', () => {
  it('preserves an absent field and an explicitly empty array separately', () => {
    expect(parseMemoryRoomInferences(undefined, context)).toBeUndefined();
    expect(parseMemoryRoomInferences([], context)).toEqual([]);
  });

  it('retains the complete room-specific evidence, consequence and participants', () => {
    const long = { ...cue, evidence: cue.evidence.repeat(10) };
    expect(parseMemoryRoomInferences([long], context)).toEqual([long]);
  });

  it('permits the dog with a canonical requester only for cache-carrier', () => {
    const cached = { ...cue, id: 'cache-carrier', participants: ['ness', 'cache-carrier-dog'] };
    expect(parseMemoryRoomInferences([cached], context)).toEqual([cached]);
  });

  it('counts the carrier dog toward the cue character cap', () => {
    expect(() =>
      parseMemoryRoomInferences(
        [{ ...cue, id: 'cache-carrier', participants: [...context.cast, 'cache-carrier-dog'] }],
        context,
      ),
    ).toThrow(/cache-carrier permits at most 2 human/);
  });

  it('registers human participant limits for every canonical cue', () => {
    expect(new Set(Object.keys(MEMORY_ROOM_INFERENCE_HUMAN_LIMITS))).toEqual(context.inferenceIds);
  });

  it.each(['shared-result', 'lazy-work', 'shared-handle'])(
    '%s requires at least two distinct human participants',
    (id) => {
      expect(() => parseMemoryRoomInferences([{ ...cue, id }], context)).toThrow(
        /requires at least 2 human/,
      );
      for (const participants of [
        ['ness', 'tya'],
        ['ness', 'tya', 'ben'],
      ]) {
        const shared = { ...cue, id, participants };
        expect(parseMemoryRoomInferences([shared], context)).toEqual([shared]);
      }
    },
  );

  it.each([
    ['stale-answer', 1],
    ['circular-wait', 2],
    ['producer-backpressure', 2],
    ['idempotent-press', 1],
    ['independent-copy', 1],
    ['consumed-token', 1],
    ['pigeonhole-overflow', 3],
    ['signature-collision', 1],
    ['local-recompute', 1],
    ['dangling-handle', 1],
    ['saturated-bound', 1],
    ['partial-batch', 1],
    ['overlap-correction', 1],
    ['conserved-transfer', 1],
    ['all-results-join', 1],
    ['exclusive-access', 2],
    ['order-matters', 1],
    ['fallback-tool', 1],
    ['deadline-stop', 1],
    ['propagation-lag', 2],
  ] as const)('%s requires the humans that make its relationship visible', (id, minimum) => {
    const participants = context.cast.slice(0, minimum);
    const complete = { ...cue, id, participants };
    expect(parseMemoryRoomInferences([complete], context)).toEqual([complete]);
    expect(() =>
      parseMemoryRoomInferences([{ ...complete, participants: participants.slice(1) }], context),
    ).toThrow(minimum === 1 ? /nonempty array/ : /requires at least/);
    expect(() =>
      parseMemoryRoomInferences([{ ...complete, participants: [...context.humanIds] }], {
        ...context,
        cast: [...context.humanIds],
      }),
    ).toThrow(/permits at most 3 human/);
  });

  it('counts the aged person once, rather than allowing the earlier photo to add a human', () => {
    expect(() =>
      parseMemoryRoomInferences([{ ...cue, participants: ['ness', 'tya'] }], context),
    ).toThrow(/aged-wait permits at most 1 human/);
  });

  it.each(['future-cue', 'constructor'])(
    'requires explicit limits before admitting registered cue %s',
    (id) => {
      expect(() =>
        parseMemoryRoomInferences([{ ...cue, id }], {
          ...context,
          inferenceIds: new Set([...context.inferenceIds, id]),
        }),
      ).toThrow(/no canonical human participant limits/);
    },
  );

  it.each<[string, unknown, RegExp]>([
    ['null instead of an optional array', null, /array of zero or one/],
    ['two simultaneous cues', [cue, cue], /array of zero or one/],
    ['a non-object cue', ['aged-wait'], /must be an object/],
    ['unknown cue id', [{ ...cue, id: 'invented' }], /unknown cue id/],
    ['a misspelled field', [{ ...cue, evidences: 'extra' }], /unknown field/],
    ['blank evidence', [{ ...cue, evidence: ' ' }], /evidence must be nonempty/],
    [
      'missing consequence',
      [{ id: cue.id, evidence: cue.evidence, participants: cue.participants }],
      /consequence must be nonempty/,
    ],
    ['no participants', [{ ...cue, participants: [] }], /nonempty array/],
    [
      'a duplicate participant',
      [{ ...cue, participants: ['ness', 'ness'] }],
      /unique canonical ids/,
    ],
    ['an absent cast member', [{ ...cue, participants: ['dex'] }], /canonical human in cast/],
    ['an owner as a human', [{ ...cue, participants: ['badger'] }], /canonical human in cast/],
    [
      'a dog assigned another meaning',
      [{ ...cue, participants: ['ness', 'cache-carrier-dog'] }],
      /dog belongs only/,
    ],
    ['an unrecorded carrier dog', [{ ...cue, id: 'cache-carrier' }], /requires its dog/],
    [
      'a carrier without a requester',
      [{ ...cue, id: 'cache-carrier', participants: ['cache-carrier-dog'] }],
      /requires at least 1 human/,
    ],
  ])('rejects %s', (_name, value, error) => {
    expect(() => parseMemoryRoomInferences(value, context)).toThrow(error);
  });
});
