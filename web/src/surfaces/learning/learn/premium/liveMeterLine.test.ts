import { describe, expect, it } from 'vitest';
import { liveMeterLine } from './unlockOutcome';

const published = 'Three tokens start a timed assessment';

describe('liveMeterLine', () => {
  it('keeps the published sentence until the wallet has answered', () => {
    expect(
      liveMeterLine(
        { unlimited: false, live: false, rows: [{ actionKey: 'timed_assessment', cost: 9 }] },
        'timed_assessment',
        3,
        published,
        (cost) => `${cost} tokens start a timed assessment`,
        'Included',
      ),
    ).toBe(published);
  });

  it('uses the server cost once the sheet is live', () => {
    expect(
      liveMeterLine(
        { unlimited: false, live: true, rows: [{ actionKey: 'timed_assessment', cost: 5 }] },
        'timed_assessment',
        3,
        published,
        (cost) => `${cost} tokens start a timed assessment`,
        'Included',
      ),
    ).toBe('5 tokens start a timed assessment');
  });

  it('drops the price when the plan does not count tokens', () => {
    expect(
      liveMeterLine(
        { unlimited: true, live: true, rows: [] },
        'timed_assessment',
        3,
        published,
        () => 'repriced',
        'Included',
      ),
    ).toBe('Included');
  });
});
