import { describe, expect, it } from 'vitest';
import type { IdeaNote } from './ideaBoardDocument';
import { withoutRoomHints } from './ideaBoardViewer';

const note = (kind: string, extra: Partial<IdeaNote> = {}) =>
  ({
    id: kind,
    kind,
    title: 'Sliding Window Station',
    body: 'cue',
    meta: { cue: 'slide' },
    referenceId: 'sw',
    palaceId: 'p',
    ...extra,
  }) as unknown as IdeaNote;

describe('withoutRoomHints', () => {
  it('leaves rooms nameless and cue-less for a candidate’s export, other cards as they are', () => {
    const idea = note('idea');
    const [room, kept] = withoutRoomHints([note('room'), idea]);
    expect(room).toMatchObject({
      title: 'Memory room',
      body: '',
      meta: {},
      referenceId: '',
      palaceId: '',
    });
    expect(kept).toBe(idea);
    const plain = [idea];
    expect(withoutRoomHints(plain)).toBe(plain);
  });
});
