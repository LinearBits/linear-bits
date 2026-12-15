import { describe, expect, it } from 'vitest';
import { ALG_IDS, DESIGN_IDS, DS_IDS } from './taxonomy.data';
import { MIND_MAP_TOPIC_COUNT } from './mindMapTopicCount';

/**
 * `mindMapTopicCount.ts` carries a hand-sync instruction ("keep in sync with
 * DS_IDS + ALG_IDS + DESIGN_IDS") because the landing path must stay boot-safe
 * and cannot import the taxonomy. A comment is not a guarantee — a test is, and
 * a test may import whatever it likes.
 */
describe('MIND_MAP_TOPIC_COUNT', () => {
  it('equals the taxonomy it claims to mirror', () => {
    expect(MIND_MAP_TOPIC_COUNT).toBe(DS_IDS.length + ALG_IDS.length + DESIGN_IDS.length);
  });
});
