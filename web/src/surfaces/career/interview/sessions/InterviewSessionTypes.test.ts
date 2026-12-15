import { describe, expect, it } from 'vitest';
import { emptyRoomsTitle } from './InterviewSessionTypes';

describe('emptyRoomsTitle', () => {
  it('names the query ahead of the chips', () => {
    expect(emptyRoomsTitle({ query: 'graphs', boardFilter: 'study', filter: 'ended' })).toBe(
      'No rooms match “graphs”.',
    );
  });

  it('uses Closed for an ended study-board filter', () => {
    expect(emptyRoomsTitle({ query: '', boardFilter: 'study', filter: 'ended' })).toBe(
      'No rooms match “Closed study boards”.',
    );
  });

  it('does not print the word all', () => {
    expect(emptyRoomsTitle({ query: '  ', boardFilter: 'all', filter: 'all' })).toBe(
      'No rooms match this view.',
    );
    expect(emptyRoomsTitle({ query: '', boardFilter: 'all', filter: 'live' })).toBe(
      'No rooms match “Live”.',
    );
  });
});
