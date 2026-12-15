import { describe, expect, it } from 'vitest';
import {
  addStories,
  addStory,
  acceptEstimateAndAdvance,
  acceptRevealedEstimate,
  agreementLabel,
  buildRetrospectiveSummary,
  buildSessionCsv,
  buildSessionSummary,
  buildSlackSummary,
  computeStats,
  duplicateStory,
  initialPokerState,
  isPokerState,
  nearestFaceAtLeast,
  nextIncompleteStoryId,
  parseCardValue,
  parseStoryLines,
  parseStoryLinesWithMetadata,
  type PokerStory,
  removeStory,
  reorderStory,
  resetRound,
  reveal,
  revoteOutliers,
  sessionRecap,
  setActiveStory,
  setDeck,
  setEstimate,
  setRevealAt,
  setStoryNotes,
  setStoryPriority,
  MAX_STORIES,
  setTimer,
  stampServerClock,
  localizePokerClock,
} from './logic';
import { deckCards, deckIsNumeric } from './decks';

const seatOf = (...ids: string[]) => new Set(ids);

describe('parseCardValue', () => {
  it('parses numbers and the half card', () => {
    expect(parseCardValue('5')).toBe(5);
    expect(parseCardValue('0')).toBe(0);
    expect(parseCardValue('½')).toBe(0.5);
    expect(parseCardValue('100')).toBe(100);
  });
  it('returns null for special / non-numeric faces', () => {
    expect(parseCardValue('?')).toBeNull();
    expect(parseCardValue('☕')).toBeNull();
    expect(parseCardValue('∞')).toBeNull();
    expect(parseCardValue('XL')).toBeNull();
  });
});

describe('custom decks', () => {
  it('appends the special cards once even when they were typed in', () => {
    expect(deckCards('custom', ['1', '2', '3', '?', '☕', '3'])).toEqual([
      '1',
      '2',
      '3',
      '?',
      '☕',
    ]);
    expect(deckIsNumeric('custom', ['1', '2', '3', '5', '8', '?'])).toBe(true);
    expect(deckIsNumeric('custom', ['1/2', '1', '2'])).toBe(true);
    expect(deckIsNumeric('custom', ['S', 'M', '?'])).toBe(false);
  });
});

describe('nearestFaceAtLeast', () => {
  const fib = deckCards('fibonacci');
  it('rounds up to the next deck card', () => {
    expect(nearestFaceAtLeast(4, fib)).toBe('5');
    expect(nearestFaceAtLeast(5, fib)).toBe('5');
    expect(nearestFaceAtLeast(6, fib)).toBe('8');
  });
  it('caps at the largest numeric face', () => {
    expect(nearestFaceAtLeast(9999, fib)).toBe('89');
  });
  it('returns null if target is not finite', () => {
    expect(nearestFaceAtLeast(NaN, fib)).toBeNull();
    expect(nearestFaceAtLeast(Infinity, fib)).toBeNull();
  });
});

describe('computeStats', () => {
  it('computes average / median / spread over numeric votes', () => {
    const stats = computeStats(
      { a: '3', b: '5', c: '8' },
      'fibonacci',
      undefined,
      seatOf('a', 'b', 'c'),
    );
    expect(stats.count).toBe(3);
    expect(stats.numericCount).toBe(3);
    expect(stats.average).toBeCloseTo(16 / 3);
    expect(stats.median).toBe(5);
    expect(stats.min).toBe(3);
    expect(stats.max).toBe(8);
    expect(stats.spread).toBe(5);
    expect(stats.suggested).toBe('8'); // ceil(5.33) → next fib card
    expect(stats.consensus).toBe(false);
    expect(stats.lowVoters).toEqual(['a']);
    expect(stats.highVoters).toEqual(['c']);
  });

  it('flags unanimous consensus', () => {
    const stats = computeStats(
      { a: '5', b: '5', c: '5' },
      'fibonacci',
      undefined,
      seatOf('a', 'b', 'c'),
    );
    expect(stats.consensus).toBe(true);
    expect(stats.agreement).toBe(1);
    expect(stats.mode).toEqual(['5']);
  });

  it('excludes special cards from numeric stats but counts the voter', () => {
    const stats = computeStats(
      { a: '5', b: '?', c: '☕' },
      'fibonacci',
      undefined,
      seatOf('a', 'b', 'c'),
    );
    expect(stats.count).toBe(3);
    expect(stats.numericCount).toBe(1);
    expect(stats.average).toBe(5);
    expect(stats.spread).toBe(0);
  });

  it('ignores votes from players who are no longer seated', () => {
    const stats = computeStats({ a: '3', ghost: '89' }, 'fibonacci', undefined, seatOf('a'));
    expect(stats.count).toBe(1);
    expect(stats.average).toBe(3);
    expect(stats.max).toBe(3);
  });

  it('handles t-shirt (non-numeric) decks via mode', () => {
    const stats = computeStats(
      { a: 'M', b: 'M', c: 'L' },
      'tshirt',
      undefined,
      seatOf('a', 'b', 'c'),
    );
    expect(stats.numericCount).toBe(0);
    expect(stats.average).toBeNull();
    expect(stats.mode).toEqual(['M']);
    expect(stats.suggested).toBe('M');
    expect(stats.distribution).toEqual([
      { face: 'M', count: 2, special: false },
      { face: 'L', count: 1, special: false },
    ]);
  });

  it('is empty and safe with no votes', () => {
    const stats = computeStats({}, 'fibonacci', undefined, seatOf());
    expect(stats.count).toBe(0);
    expect(stats.average).toBeNull();
    expect(stats.consensus).toBe(false);
    expect(stats.agreement).toBe(0);
    expect(stats.suggested).toBeNull();
    expect(stats.stdDev).toBeNull();
    expect(stats.tightness).toBeNull();
  });

  it('computes standard deviation and tightness', () => {
    const tight = computeStats(
      { a: '5', b: '5', c: '8' },
      'fibonacci',
      undefined,
      seatOf('a', 'b', 'c'),
    );
    expect(tight.stdDev).toBeGreaterThan(0);
    // Identical votes → zero deviation → perfect tightness.
    const same = computeStats({ a: '5', b: '5' }, 'fibonacci', undefined, seatOf('a', 'b'));
    expect(same.stdDev).toBe(0);
    expect(same.tightness).toBe(1);
    // A wide split is far less tight than a near-consensus.
    const split = computeStats({ a: '1', b: '89' }, 'fibonacci', undefined, seatOf('a', 'b'));
    expect(split.tightness!).toBeLessThan(tight.tightness!);
  });

  it('leaves stdDev null with a single numeric vote', () => {
    const stats = computeStats({ a: '5', b: '?' }, 'fibonacci', undefined, seatOf('a', 'b'));
    expect(stats.numericCount).toBe(1);
    expect(stats.stdDev).toBeNull();
    expect(stats.tightness).toBeNull();
  });
});

describe('parseStoryLines', () => {
  it('splits lines and strips list markers', () => {
    expect(parseStoryLines('- Login\n* Search\n1. Profile\n2) Settings')).toEqual([
      'Login',
      'Search',
      'Profile',
      'Settings',
    ]);
  });
  it('drops blank lines and checkbox markers', () => {
    expect(parseStoryLines('[ ] A\n\n[x] B\n   \nC')).toEqual(['A', 'B', 'C']);
  });
});

describe('addStories', () => {
  it('bulk-adds and auto-activates the first when none active', () => {
    const s = addStories(initialPokerState(), ['One', 'Two', '  ', 'Three']);
    expect(s.stories.map((x) => x.title)).toEqual(['One', 'Two', 'Three']);
    expect(s.activeStoryId).toBe(s.stories[0]!.id);
  });
  it('keeps the active story when appending', () => {
    let s = addStory(initialPokerState(), 'First');
    const active = s.activeStoryId;
    s = addStories(s, ['A', 'B']);
    expect(s.stories).toHaveLength(3);
    expect(s.activeStoryId).toBe(active);
  });
  it('is a no-op for an all-empty list', () => {
    const base = initialPokerState();
    expect(addStories(base, ['  ', ''])).toBe(base);
  });
});

describe('setStoryNotes', () => {
  it('sets and clears notes', () => {
    let s = addStory(initialPokerState(), 'Story');
    const id = s.stories[0]!.id;
    s = setStoryNotes(s, id, 'Acceptance criteria');
    expect(s.stories[0]!.notes).toBe('Acceptance criteria');
    s = setStoryNotes(s, id, '   ');
    expect(s.stories[0]!.notes).toBeUndefined();
  });
});

describe('setRevealAt', () => {
  it('arms a flourish only while voting', () => {
    const armed = setRevealAt(initialPokerState(), 5000);
    expect(armed.revealAt).toBe(5000);
    const revealed = reveal(initialPokerState(), { a: '5' });
    expect(setRevealAt(revealed, 5000)).toBe(revealed);
    expect(revealed.revealAt).toBeNull();
  });
  it('clears any running timer when arming, but not when disarming', () => {
    const armed = setRevealAt({ ...initialPokerState(), timerEndsAt: 999 }, 5000);
    expect(armed.timerEndsAt).toBeNull();
    const disarmed = setRevealAt({ ...initialPokerState(), timerEndsAt: 999 }, null);
    expect(disarmed.timerEndsAt).toBe(999);
  });
});

describe('sessionRecap', () => {
  const story = (title: string, estimate: string | null): PokerStory => ({
    id: title,
    title,
    estimate,
    done: estimate != null,
  });
  it('rolls up points, velocity and extremes', () => {
    const r = sessionRecap([story('A', '3'), story('B', '8'), story('C', '☕'), story('D', null)]);
    expect(r).toMatchObject({ done: 3, total: 4, totalPoints: 11, pointed: 2, biggest: 8 });
    expect(r.avgPoints).toBeCloseTo(5.5);
  });
  it('handles a backlog with no numeric estimates', () => {
    expect(sessionRecap([story('A', 'M')]).avgPoints).toBeNull();
  });
});

describe('buildSessionCsv', () => {
  const strings = { colStory: 'Story', colEstimate: 'Estimate', colNotes: 'Notes' };
  it('emits a header and only estimated rows, escaping cells', () => {
    const csv = buildSessionCsv(
      [
        { id: 'a', title: 'Login, fast', estimate: '5', done: true, notes: 'has "quotes"' },
        { id: 'b', title: 'Skip me', estimate: null, done: false },
      ],
      strings,
    );
    expect(csv).toBe('Story,Estimate,Notes\n"Login, fast",5,"has ""quotes"""');
  });
  it('quotes cells containing newlines or a lone carriage return', () => {
    const csv = buildSessionCsv(
      [{ id: 'a', title: 'Line1\nLine2', estimate: '3', done: true, notes: 'old\rmac' }],
      strings,
    );
    expect(csv).toBe('Story,Estimate,Notes\n"Line1\nLine2",3,"old\rmac"');
  });
  it('neutralises spreadsheet formulas in titles and notes but keeps numbers', () => {
    const csv = buildSessionCsv(
      [{ id: 'a', title: '=HYPERLINK("http://x","a")', estimate: '-1', done: true, notes: '@cmd' }],
      strings,
    );
    expect(csv).toBe('Story,Estimate,Notes\n"\'=HYPERLINK(""http://x"",""a"")",-1,\'@cmd');
  });
});

describe('agreementLabel', () => {
  it('maps shares to labels', () => {
    expect(agreementLabel(true, 1, 4).key).toBe('consensus');
    expect(agreementLabel(false, 0.75, 4).key).toBe('strong');
    expect(agreementLabel(false, 0.5, 4).key).toBe('mixed');
    expect(agreementLabel(false, 0.25, 4).key).toBe('scattered');
    expect(agreementLabel(false, 0, 0).key).toBe('none');
  });
});

describe('story reducers', () => {
  it('adds and auto-activates the first story', () => {
    const initial = initialPokerState();
    const s = addStory(initial, 'Login page');
    expect(s.stories).toHaveLength(1);
    expect(s.activeStoryId).toBe(s.stories[0]!.id);
    expect(s.round).toBe(initial.round + 1);
    expect(s.phase).toBe('voting');
  });

  it('keeps the active story when adding more', () => {
    let s = addStory(initialPokerState(), 'One');
    const firstId = s.activeStoryId;
    s = addStory(s, 'Two');
    expect(s.stories).toHaveLength(2);
    expect(s.activeStoryId).toBe(firstId);
  });

  it('starts a clean round when the first story is added after a storyless reveal', () => {
    const revealed = reveal(initialPokerState(), { a: '5' });
    const s = addStory(revealed, 'Fresh story');

    expect(s.phase).toBe('voting');
    expect(s.votes).toEqual({});
    expect(s.votedIds).toEqual([]);
    expect(s.round).toBe(revealed.round + 1);
    expect(s.activeStoryId).toBe(s.stories[0]!.id);
  });

  it('switching stories resets the round and clears votes', () => {
    let s = addStory(addStory(initialPokerState(), 'One'), 'Two');
    s = reveal(s, { a: '5' });
    expect(s.phase).toBe('revealed');
    const target = s.stories[1]!.id;
    const beforeSwitchRound = s.round;
    s = setActiveStory(s, target);
    expect(s.activeStoryId).toBe(target);
    expect(s.phase).toBe('voting');
    expect(s.votes).toEqual({});
    expect(s.round).toBe(beforeSwitchRound + 1);
  });

  it('removing the active story activates the next and revotes', () => {
    let s = addStory(addStory(initialPokerState(), 'One'), 'Two');
    const firstId = s.stories[0]!.id;
    s = reveal({ ...s, timerEndsAt: 999 }, { a: '3' });
    s = removeStory(s, firstId);
    expect(s.stories).toHaveLength(1);
    expect(s.activeStoryId).toBe(s.stories[0]!.id);
    expect(s.phase).toBe('voting');
    expect(s.votes).toEqual({});
    expect(s.timerEndsAt).toBeNull();
  });

  it('removing a middle active story skips completed work and activates the next pending story', () => {
    let s = addStory(addStory(addStory(initialPokerState(), 'One'), 'Two'), 'Three');
    const [one, two, three] = s.stories;
    s = setEstimate(s, one!.id, '3');
    s = setActiveStory(s, two!.id);

    const removed = removeStory(s, two!.id);

    expect(removed.activeStoryId).toBe(three!.id);
    expect(removed.phase).toBe('voting');
    expect(removed.votes).toEqual({});
  });

  it('setEstimate marks the story done', () => {
    let s = addStory(initialPokerState(), 'One');
    const id = s.stories[0]!.id;
    s = setEstimate(s, id, '8');
    expect(s.stories[0]!.estimate).toBe('8');
    expect(s.stories[0]!.done).toBe(true);
    s = setEstimate(s, id, null);
    expect(s.stories[0]!.done).toBe(false);
  });

  it('accepts an estimate and advances in one clean round transition', () => {
    let s = addStory(addStory(initialPokerState(), 'One'), 'Two');
    const firstId = s.stories[0]!.id;
    const nextId = s.stories[1]!.id;
    s = reveal({ ...s, votedIds: ['a'], timerEndsAt: 99 }, { a: '5' });

    const advanced = acceptEstimateAndAdvance(s, '5', nextId);

    expect(advanced.stories.find((story) => story.id === firstId)).toMatchObject({
      estimate: '5',
      done: true,
    });
    expect(advanced.activeStoryId).toBe(nextId);
    expect(advanced.phase).toBe('voting');
    expect(advanced.votes).toEqual({});
    expect(advanced.votedIds).toEqual([]);
    expect(advanced.round).toBe(s.round + 1);
    expect(advanced.timerEndsAt).toBeNull();

    const replayed = acceptEstimateAndAdvance(advanced, '5', nextId);
    expect(replayed).toBe(advanced);
    expect(replayed.stories.find((story) => story.id === nextId)).toMatchObject({
      estimate: null,
      done: false,
    });
  });

  it('ignores a stale plain estimate acceptance after the reveal has ended', () => {
    let s = addStory(addStory(initialPokerState(), 'One'), 'Two');
    const nextId = s.stories[1]!.id;
    s = reveal(s, { a: '8' });
    s = setActiveStory(s, nextId);

    const replayed = acceptRevealedEstimate(s, '8');

    expect(replayed).toBe(s);
    expect(replayed.stories[1]).toMatchObject({ estimate: null, done: false });
  });

  it('finds only unfinished follow-up stories and stops when the backlog is done', () => {
    let s = addStory(addStory(addStory(initialPokerState(), 'One'), 'Two'), 'Three');
    const [one, two, three] = s.stories;
    s = setEstimate(s, two!.id, '3');

    expect(nextIncompleteStoryId(s.stories, one!.id)).toBe(three!.id);

    s = setEstimate(s, three!.id, '5');
    expect(nextIncompleteStoryId(s.stories, one!.id)).toBeNull();
  });
});

describe('round reducers', () => {
  it('reveal folds the tally and stops the timer', () => {
    const s = reveal({ ...initialPokerState(), timerEndsAt: 123 }, { a: '5', b: '8' });
    expect(s.phase).toBe('revealed');
    expect(s.votes).toEqual({ a: '5', b: '8' });
    expect(s.votedIds.sort()).toEqual(['a', 'b']);
    expect(s.timerEndsAt).toBeNull();
  });

  it('reveal is idempotent once revealed', () => {
    const s1 = reveal(initialPokerState(), { a: '5' });
    const s2 = reveal(s1, { a: '5', b: '8' });
    expect(s2).toBe(s1);
  });

  it('resetRound bumps the round and clears votes', () => {
    let s = reveal(initialPokerState(), { a: '5' });
    s = resetRound(s);
    expect(s.phase).toBe('voting');
    expect(s.votes).toEqual({});
    expect(s.votedIds).toEqual([]);
    expect(s.round).toBe(2);
  });

  it('setDeck invalidates votes', () => {
    let s = reveal(initialPokerState(), { a: '5' });
    s = setDeck(s, 'tshirt');
    expect(s.deckId).toBe('tshirt');
    expect(s.phase).toBe('voting');
    expect(s.votes).toEqual({});
  });
});

describe('isPokerState', () => {
  it('accepts a real snapshot and rejects junk', () => {
    expect(isPokerState(initialPokerState())).toBe(true);
    expect(isPokerState(null)).toBe(false);
    expect(isPokerState({})).toBe(false);
    expect(isPokerState({ deckId: 'fibonacci' })).toBe(false);
  });
});

describe('buildSessionSummary', () => {
  const strings = {
    summaryTitle: 'Results',
    summaryEmpty: '_Nothing yet._',
    summaryTotal: (points: number, count: number) => `Total: ${points} across ${count}`,
  };
  const story = (id: string, title: string, estimate: string | null): PokerStory => ({
    id,
    title,
    estimate,
    done: estimate != null,
  });

  it('uses the empty string when no story has an estimate', () => {
    expect(buildSessionSummary([story('a', 'Login', null)], strings)).toBe(
      '# Results\n\n_Nothing yet._',
    );
  });

  it('lists estimated stories and totals numeric estimates', () => {
    const out = buildSessionSummary(
      [story('a', 'Login', '5'), story('b', 'Search', '8'), story('c', 'Later', null)],
      strings,
    );
    expect(out).toBe('# Results\n\n- **5** · Login\n- **8** · Search\n\nTotal: 13 across 2');
  });

  it('skips non-numeric estimates in the total but still lists them', () => {
    const out = buildSessionSummary(
      [story('a', 'Coffee', '☕'), story('b', 'Login', '3')],
      strings,
    );
    expect(out).toContain('- **☕** · Coffee');
    expect(out).toContain('Total: 3 across 2');
  });
});

describe('advanced computeStats (percentiles, outliers, confidence)', () => {
  it('computes p50, p90 and outlier debate on numeric divergence', () => {
    const stats = computeStats(
      { a: '1', b: '3', c: '5', d: '8', e: '21' },
      'fibonacci',
      undefined,
      seatOf('a', 'b', 'c', 'd', 'e'),
      {
        a: { confidence: 'high' },
        b: { confidence: 'med' },
        c: { confidence: 'high' },
        d: { confidence: 'low' },
        e: { confidence: 'low' },
      },
    );
    expect(stats.p50).toBe(5);
    expect(stats.p90).toBe(21);
    expect(stats.outlierDebate).not.toBeNull();
    expect(stats.outlierDebate?.lowFace).toBe('1');
    expect(stats.outlierDebate?.highFace).toBe('21');
    expect(stats.outlierDebate?.spread).toBe(20);
    expect(stats.confidenceSummary).not.toBeNull();
    expect(stats.confidenceSummary?.high).toBe(2);
    expect(stats.confidenceSummary?.med).toBe(1);
    expect(stats.confidenceSummary?.low).toBe(2);
  });
});

describe('parseStoryLinesWithMetadata', () => {
  it('parses Jira, Linear, checklist and priority tags', () => {
    const text = `
      - [P0] [PROJ-123] Fix database connection pooling
      ENG-456: Add dark mode toggle (P1)
      - [ ] Implement caching layer P2
      Simple task without priority
    `;
    const items = parseStoryLinesWithMetadata(text);
    expect(items).toHaveLength(4);
    expect(items[0]).toEqual({
      title: '[PROJ-123] Fix database connection pooling',
      priority: 'P0',
    });
    expect(items[1]?.priority).toBe('P1');
    expect(items[2]?.priority).toBe('P2');
    expect(items[3]?.priority).toBeUndefined();
  });

  it('removes the trailing priority tag, not an earlier copy of it', () => {
    expect(parseStoryLinesWithMetadata('Page on-call for P0 outages P0')).toEqual([
      { title: 'Page on-call for P0 outages', priority: 'P0' },
    ]);
  });

  it('keeps a bare priority word mid-sentence in the title', () => {
    expect(parseStoryLinesWithMetadata('Investigate P1 latency regression in search')).toEqual([
      { title: 'Investigate P1 latency regression in search' },
    ]);
    expect(parseStoryLinesWithMetadata('P1: Fix login')).toEqual([
      { title: 'Fix login', priority: 'P1' },
    ]);
  });
});

describe('story priority, reordering, and duplication', () => {
  it('sets priority, moves stories up/down, and duplicates stories', () => {
    let state = initialPokerState();
    state = addStory(state, 'First', 'P1');
    state = addStory(state, 'Second', 'P2');
    state = addStory(state, 'Third');

    expect(state.stories[0]?.priority).toBe('P1');
    state = setStoryPriority(state, state.stories[0]!.id, 'P0');
    expect(state.stories[0]?.priority).toBe('P0');

    // Move 'Second' up
    const secondId = state.stories[1]!.id;
    state = reorderStory(state, secondId, 'up');
    expect(state.stories[0]?.id).toBe(secondId);

    // Duplicate 'Second'
    state = duplicateStory(state, secondId);
    expect(state.stories[1]?.title).toContain('(Copy)');
  });
});

describe('revoteOutliers', () => {
  it('clears votes for outliers while preserving consensus voters', () => {
    let state = initialPokerState();
    state = addStory(state, 'Story A');
    state = reveal(
      state,
      { voter1: '2', voter2: '5', voter3: '5', voter4: '13' },
      {
        voter1: { confidence: 'low' },
        voter2: { confidence: 'high' },
        voter3: { confidence: 'high' },
        voter4: { confidence: 'med' },
      },
    );

    // Outliers are voter1 ('2') and voter4 ('13')
    state = revoteOutliers(state, ['voter1', 'voter4']);
    expect(state.phase).toBe('voting');
    expect(state.votes).toEqual({ voter2: '5', voter3: '5' });
    expect(state.votedIds).toEqual(['voter2', 'voter3']);
    expect(state.voteMetadata?.voter2?.confidence).toBe('high');
    expect(state.voteMetadata?.voter1).toBeUndefined();
  });

  it('keeps no outlier note when every voter is an outlier', () => {
    let state = addStory(initialPokerState(), 'Story A');
    state = reveal(state, { a: '1', b: '13' }, { a: { note: 'tiny' }, b: { note: 'huge' } });
    expect(revoteOutliers(state, ['a', 'b']).voteMetadata).toBeUndefined();
  });
});

describe('vote metadata across stories', () => {
  it('a new story, deck or removed active story starts without the last reveal’s notes', () => {
    let state = addStories(initialPokerState(), ['First', 'Second']);
    state = reveal(state, { a: '5' }, { a: { confidence: 'low', note: 'unsure about auth' } });
    const second = state.stories[1]!.id;
    expect(setActiveStory(state, second).voteMetadata).toBeUndefined();
    expect(setDeck(state, 'tshirt').voteMetadata).toBeUndefined();
    expect(removeStory(state, state.activeStoryId!).voteMetadata).toBeUndefined();
    // Editing another story leaves the reveal on screen as it was.
    expect(removeStory(state, second).voteMetadata?.a?.note).toBe('unsure about auth');
  });
});

describe('buildSlackSummary and buildRetrospectiveSummary', () => {
  const story = (
    id: string,
    title: string,
    estimate: string | null,
    priority?: 'P0' | 'P1',
  ): PokerStory => ({
    id,
    title,
    estimate,
    done: estimate != null,
    ...(priority ? { priority } : {}),
  });

  it('builds formatted Slack summary', () => {
    const slack = buildSlackSummary([story('1', 'Auth Service', '5', 'P0')]);
    expect(slack).toContain('*Planning Poker Estimation Summary*');
    expect(slack).toContain('`5` — *Auth Service* [P0]');
    expect(slack).toContain('*Total Points:* 5 pts');
  });

  it('builds formatted retrospective markdown', () => {
    const retro = buildRetrospectiveSummary([story('1', 'Auth Service', '5', 'P0')]);
    expect(retro).toContain('# Sprint Estimation Retrospective');
    expect(retro).toContain('**Total Story Points:** 5 pts');
    expect(retro).toContain('- **[5]** Auth Service `P0`');
  });
});

describe('backlog ceiling', () => {
  it('stops adding, pasting and duplicating stories at the cap', () => {
    const titles = Array.from({ length: MAX_STORIES + 50 }, (_, i) => `Story ${i}`);
    const full = addStories(initialPokerState(), titles);
    expect(full.stories).toHaveLength(MAX_STORIES);
    expect(addStory(full, 'One more')).toBe(full);
    expect(duplicateStory(full, full.stories[0]!.id)).toBe(full);
  });
});

describe('timer duration and server clock', () => {
  it('records the length a timer started with and clears it with the timer', () => {
    const timed = setTimer(initialPokerState(), 5000, 60_000);
    expect(timed.timerDurationMs).toBe(60_000);
    expect(setTimer(timed, null).timerDurationMs).toBeNull();
  });

  it('stamps changed instants on the server clock and localizes them per device', () => {
    const prev = initialPokerState();
    const next = setTimer(prev, 10_000, 10_000);
    const stamped = stampServerClock(next, prev, 3_000);
    expect(stamped.serverTimerEndsAt).toBe(13_000);
    // An unchanged instant keeps its stamp despite a new offset sample.
    expect(
      stampServerClock({ ...stamped, autoReveal: false }, stamped, 3_400).serverTimerEndsAt,
    ).toBe(13_000);
    expect(localizePokerClock(stamped, -7_000).timerEndsAt).toBe(20_000);
    // No server copy (an older host) or no offset: the host's instant stands.
    expect(localizePokerClock(next, -7_000).timerEndsAt).toBe(10_000);
    expect(localizePokerClock(stamped, null).timerEndsAt).toBe(10_000);
  });
});
