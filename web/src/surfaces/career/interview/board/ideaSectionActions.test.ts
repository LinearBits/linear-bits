import { describe, expect, it } from 'vitest';
import type { IdeaLink, IdeaNote, IdeaSection } from './ideaBoardDocument';
import {
  SECTION_DUPLICATE_GAP,
  SECTION_GAP,
  SECTION_INSET,
  SECTION_LIMITS,
  SECTION_PHASE_SETS,
  SECTION_SEND_CAP,
  agendaIntents,
  arrangeInGrid,
  cardLabel,
  cardMinutes,
  copyTitle,
  descriptionLines,
  descriptionTokens,
  duplicatePlacement,
  fitToMembers,
  focusPlan,
  formatMinutes,
  internalLinks,
  kindCounts,
  membersBounds,
  phaseChange,
  pickPollIntent,
  plannedMinutes,
  readingOrder,
  retroIntents,
  sectionInsetTop,
  sectionMarkdown,
  sectionMembers,
  sectionProgress,
  sectionStatus,
  sortMembers,
  timeboxIntent,
  timeboxMinutes,
  topVoted,
} from './ideaSectionActions';

const SIZE = { width: 200, height: 100 };
const sizeOf = (note: IdeaNote) => ({
  width: note.width ?? SIZE.width,
  height: note.height ?? SIZE.height,
});

function card(id: string, patch: Partial<IdeaNote> = {}): IdeaNote {
  return {
    id,
    title: id.toUpperCase(),
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sun',
    kind: 'idea',
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: '',
    palaceId: '',
    language: '',
    shape: 'card',
    meta: {},
    media: '',
    strokes: [],
    x: 0,
    y: 0,
    sectionId: 's1',
    author: 'Host',
    createdAt: 0,
    ...patch,
  };
}

const section: IdeaSection = {
  id: 's1',
  title: 'Went well',
  label: '',
  description: '',
  color: 'sky',
  x: 100,
  y: 50,
  width: 500,
  height: 300,
  collapsed: false,
  createdAt: 0,
};

const ids = (notes: readonly { id: string }[]) => notes.map((note) => note.id);

describe('section membership and order', () => {
  it('keeps only the cards inside the section', () => {
    const notes = [card('a'), card('b', { sectionId: 'other' }), card('c', { sectionId: null })];
    expect(ids(sectionMembers(notes, 's1'))).toEqual(['a']);
  });

  it('reads ragged rows top-to-bottom, left-to-right', () => {
    const notes = [
      card('c', { x: 0, y: 200 }),
      card('b', { x: 300, y: 10 }),
      card('a', { x: 0, y: 30 }),
    ];
    // a sits 20px lower than b but within half a card height: same row.
    expect(ids(readingOrder(notes, sizeOf))).toEqual(['a', 'b', 'c']);
  });

  it('sorts by votes, status and title, keeping reading order on ties', () => {
    const notes = [
      card('a', { x: 0, y: 0, votes: ['u1'], status: 'done', title: 'zeta' }),
      card('b', { x: 300, y: 0, votes: ['u1', 'u2'], status: 'open', title: 'Alpha' }),
      card('c', { x: 0, y: 200, votes: ['u3'], status: 'working', title: 'beta 2' }),
      card('d', { x: 300, y: 200, status: 'open', title: 'beta 10' }),
    ];
    expect(ids(sortMembers(notes, 'votes', sizeOf))).toEqual(['b', 'a', 'c', 'd']);
    expect(ids(sortMembers(notes, 'status', sizeOf))).toEqual(['b', 'd', 'c', 'a']);
    expect(ids(sortMembers(notes, 'title', sizeOf))).toEqual(['b', 'c', 'd', 'a']);
    expect(ids(sortMembers(notes, 'reading', sizeOf))).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('arrangeInGrid', () => {
  it('flows cards into rows inside the frame and wraps at its right edge', () => {
    const notes = [card('a'), card('b'), card('c')];
    const plan = arrangeInGrid(section, notes, sizeOf);
    const left = section.x + SECTION_INSET.left;
    const top = section.y + SECTION_INSET.top;
    // 500 wide: 24 + 200 + 20 + 200 = 444 fits, a third card does not.
    expect(plan.moves).toEqual([
      { id: 'a', x: left, y: top },
      { id: 'b', x: left + SIZE.width + SECTION_GAP, y: top },
      { id: 'c', x: left, y: top + SIZE.height + SECTION_GAP },
    ]);
    expect(plan.width).toBe(section.width);
    // Two rows end at 110 + 120 + 100; plus the bottom inset that is 4px past 300.
    expect(plan.height).toBe(
      top + SIZE.height + SECTION_GAP + SIZE.height + SECTION_INSET.bottom - section.y,
    );
  });

  it('grows the frame to hold every row, never shrinks it', () => {
    const notes = ['a', 'b', 'c', 'd', 'e'].map((id) => card(id));
    const plan = arrangeInGrid(section, notes, sizeOf);
    const lastY = plan.moves.at(-1)!.y;
    expect(plan.height).toBe(lastY + SIZE.height + SECTION_INSET.bottom - section.y);
    expect(plan.height).toBeGreaterThan(section.height);
    const big = arrangeInGrid({ ...section, height: 1200 }, notes.slice(0, 1), sizeOf);
    expect(big.height).toBe(1200);
  });

  it('widens the frame for a card wider than it, within the clamp', () => {
    const wide = card('w', { width: 700 });
    const plan = arrangeInGrid(section, [wide], sizeOf);
    expect(plan.width).toBe(700 + SECTION_INSET.left + SECTION_INSET.right);
    const huge = arrangeInGrid(section, [card('h', { width: 5000 })], sizeOf);
    expect(huge.width).toBe(SECTION_LIMITS.maxWidth);
  });

  it('widens before the rows run past the height cap, so many cards stay inside', () => {
    const notes = Array.from({ length: 60 }, (_, index) => card(`n${index}`));
    const plan = arrangeInGrid(section, notes, sizeOf);
    expect(plan.width).toBeGreaterThan(section.width);
    expect(plan.width).toBeLessThanOrEqual(SECTION_LIMITS.maxWidth);
    expect(plan.height).toBeLessThanOrEqual(SECTION_LIMITS.maxHeight);
    for (const move of plan.moves) {
      expect(move.x + SIZE.width).toBeLessThanOrEqual(section.x + plan.width);
      expect(move.y + SIZE.height).toBeLessThanOrEqual(section.y + plan.height);
    }
    // A handful of cards keeps the narrow frame.
    expect(arrangeInGrid(section, notes.slice(0, 5), sizeOf).width).toBe(section.width);
  });

  it('does nothing for an empty section', () => {
    expect(arrangeInGrid(section, [], sizeOf)).toEqual({
      moves: [],
      width: section.width,
      height: section.height,
    });
  });
});

describe('fitToMembers', () => {
  it('hugs the cards with the standard inset', () => {
    const notes = [card('a', { x: 200, y: 300 }), card('b', { x: 700, y: 520, width: 300 })];
    expect(membersBounds(notes, sizeOf)).toEqual({ x: 200, y: 300, width: 800, height: 320 });
    expect(fitToMembers(notes, sizeOf)).toEqual({
      x: 200 - SECTION_INSET.left,
      y: 300 - SECTION_INSET.top,
      width: 800 + SECTION_INSET.left + SECTION_INSET.right,
      height: 320 + SECTION_INSET.top + SECTION_INSET.bottom,
    });
  });

  it('keeps the minimum frame for a single small card and returns null when empty', () => {
    const fit = fitToMembers([card('a', { x: 10, y: 10 })], sizeOf)!;
    expect(fit.width).toBe(SECTION_LIMITS.minWidth);
    expect(fit.height).toBe(SECTION_LIMITS.minFrameHeight);
    expect(fitToMembers([], sizeOf)).toBeNull();
  });
});

describe('progress, status and top vote', () => {
  it('counts done and working cards', () => {
    const notes = [
      card('a', { status: 'done' }),
      card('b', { status: 'working' }),
      card('c'),
      card('d', { status: 'done' }),
    ];
    const progress = sectionProgress(notes);
    expect(progress).toEqual({ total: 4, open: 1, working: 1, done: 2, percent: 50 });
    expect(sectionStatus(progress)).toBe('working');
    expect(sectionStatus(sectionProgress([card('a')]))).toBe('open');
    expect(sectionStatus(sectionProgress([card('a', { status: 'done' })]))).toBe('done');
    expect(sectionProgress([])).toMatchObject({ total: 0, percent: 0 });
  });

  it('picks the most-voted card, earlier position on ties, none without votes', () => {
    expect(topVoted([card('a'), card('b')])).toBeNull();
    const notes = [
      card('late', { x: 300, y: 0, votes: ['u1', 'u2'] }),
      card('early', { x: 0, y: 0, votes: ['u3', 'u4'] }),
      card('one', { votes: ['u5'] }),
    ];
    expect(topVoted(notes)?.id).toBe('early');
  });
});

describe('content and toolkit intents', () => {
  it('labels untitled cards from their summary', () => {
    expect(cardLabel(card('a', { title: '  ', body: '\n  First line\nSecond' }))).toBe(
      'First line',
    );
    expect(cardLabel(card('a', { title: '' }), () => 'From kind')).toBe('From kind');
    expect(cardLabel(card('a', { title: '' }))).toBe('Untitled card');
  });

  it('renders the section as a Markdown checklist', () => {
    const md = sectionMarkdown(section, [
      card('a', { title: 'Ship it', status: 'done', votes: ['u1', 'u2'], tags: ['launch'] }),
      card('b', {
        title: 'Retry logic',
        kind: 'code',
        status: 'working',
        body: 'Use backoff',
        assignee: 'sam',
      }),
    ]);
    expect(md).toBe(
      [
        '## Went well',
        '',
        '_1/2 done · 1 in progress_',
        '',
        '- [x] **Ship it** (2 votes · #launch)',
        '- [ ] **Retry logic** (code · in progress · @sam)',
        '  Use backoff',
      ].join('\n'),
    );
    expect(sectionMarkdown({ title: '' }, [])).toBe('## Untitled section\n\n_No cards yet._');
  });

  it('escapes newlines, HTML tags, and Markdown injection in sectionMarkdown fields', () => {
    const md = sectionMarkdown(
      {
        title: 'Plan\n\n# Injected Heading',
        label: 'Phase <script>alert(1)</script>',
        description: 'Safe **bold** with <img src=x onerror=alert(1)>\n# Not a heading',
      },
      [
        card('x', {
          title: 'Fix [link](javascript:alert(1)) **now**',
          assignee: 'alice\n# root',
          tags: ['p0|table'],
          body: '<script>evil()</script>',
        }),
      ],
    );
    expect(md).not.toContain('\n# Injected Heading');
    expect(md).not.toMatch(/(?<!\\)<(script|img)/);
    expect(md).toContain('\\<img src=x onerror=alert(1)\\>');
    expect(md).not.toContain('\n# Not a heading');
    expect(md).toContain('Safe **bold**');
    expect(md).toContain('\\[link\\](javascript:alert(1))');
  });

  it('sends one agenda item and one retro card per card, capped', () => {
    const many = Array.from({ length: SECTION_SEND_CAP + 4 }, (_, index) => card(`c${index}`));
    const agenda = agendaIntents(section, many);
    expect(agenda).toHaveLength(SECTION_SEND_CAP);
    expect(agenda[0]).toEqual({ type: 'note', list: 'agenda', text: 'Went well: C0' });
    const retro = retroIntents(section, many.slice(0, 2));
    expect(retro).toEqual([
      { type: 'retro-card', text: 'C0', column: 'Went well' },
      { type: 'retro-card', text: 'C1', column: 'Went well' },
    ]);
    expect(retroIntents({ title: ' ' }, many.slice(0, 1))[0]).toMatchObject({ column: undefined });
  });

  it('polls over distinct card names and needs two of them', () => {
    expect(pickPollIntent(section, [card('a'), card('b', { title: 'A' })])).toBeNull();
    expect(pickPollIntent(section, [card('a'), card('b')])).toEqual({
      type: 'poll',
      kind: 'custom',
      question: 'Went well: which one should we pick?',
      options: ['A', 'B'],
    });
  });

  it('timeboxes the planned time, between 5 and 180 minutes', () => {
    const cards = (count: number, minutes?: number) =>
      Array.from({ length: count }, (_, index) =>
        card(`c${index}`, minutes === undefined ? {} : { meta: { minutes } }),
      );
    expect(timeboxMinutes([])).toBe(5);
    expect(timeboxMinutes(cards(3))).toBe(15);
    expect(timeboxMinutes(cards(2, 1))).toBe(5);
    expect(timeboxMinutes(cards(40, 10))).toBe(180);
    expect(timeboxIntent(section, cards(2, 12))).toEqual({
      type: 'timebox',
      name: 'Went well',
      minutes: 24,
      start: true,
    });
  });

  it('adds the phase, description and planned time to the Markdown', () => {
    const md = sectionMarkdown(
      { title: 'Load stores', label: 'Input data', description: 'Read the **stores** table.' },
      [card('a', { meta: { minutes: 10 } })],
    );
    expect(md.split('\n').slice(0, 7)).toEqual([
      '## Load stores',
      '',
      '**Phase:** Input data',
      '',
      'Read the **stores** table.',
      '',
      '_0/1 done · ≈ 10 min_',
    ]);
  });

  it('sends retro cards to the column named by the phase tag first', () => {
    expect(retroIntents({ ...section, label: 'To improve' }, [card('a')])[0]).toMatchObject({
      column: 'To improve',
    });
  });
});

describe('planned time and card kinds', () => {
  it('reads minutes from card meta, five by default', () => {
    expect(cardMinutes(card('a'))).toBe(5);
    expect(cardMinutes(card('a', { meta: { minutes: 12 } }))).toBe(12);
    expect(cardMinutes(card('a', { meta: { minutes: '7' } }))).toBe(7);
    expect(cardMinutes(card('a', { meta: { minutes: 0 } }))).toBe(0);
    expect(cardMinutes(card('a', { meta: { minutes: -3 } }))).toBe(5);
    expect(cardMinutes(card('a', { meta: { minutes: 'soon' } }))).toBe(5);
    expect(plannedMinutes([card('a'), card('b', { meta: { minutes: 2.5 } })])).toBe(8);
  });

  it('formats minutes and hours', () => {
    expect(formatMinutes(25)).toBe('25 min');
    expect(formatMinutes(60)).toBe('1 h');
    expect(formatMinutes(135)).toBe('2 h 15 min');
  });

  it('counts kinds, most first, ties in reading order', () => {
    const notes = [
      card('a', { kind: 'code' }),
      card('b', { kind: 'question' }),
      card('c', { kind: 'question' }),
      card('d'),
    ];
    expect(kindCounts(notes)).toEqual([
      { kind: 'question', count: 2 },
      { kind: 'code', count: 1 },
      { kind: 'idea', count: 1 },
    ]);
  });
});

describe('description', () => {
  it('splits bold and code runs without HTML', () => {
    expect(descriptionTokens('Load **stores** with `SELECT *` <b>now</b>')).toEqual([
      { type: 'text', text: 'Load ' },
      { type: 'bold', text: 'stores' },
      { type: 'text', text: ' with ' },
      { type: 'code', text: 'SELECT *' },
      { type: 'text', text: ' <b>now</b>' },
    ]);
    expect(descriptionTokens('a ** b')).toEqual([{ type: 'text', text: 'a ** b' }]);
    expect(descriptionTokens('')).toEqual([]);
  });

  it('reserves room for the description above the cards', () => {
    const frame = { width: 660, description: '' };
    expect(descriptionLines(frame)).toBe(0);
    expect(sectionInsetTop(frame)).toBe(SECTION_INSET.top);
    expect(descriptionLines({ ...frame, description: 'One short line' })).toBe(1);
    expect(sectionInsetTop({ ...frame, description: 'One short line' })).toBe(
      SECTION_INSET.top + 26,
    );
    expect(descriptionLines({ ...frame, description: 'a\nb\nc\nd' })).toBe(3);
    expect(descriptionLines({ width: 400, description: 'x'.repeat(600) })).toBe(2);
  });

  it('starts tidy-up and fit below the description', () => {
    const described = { ...section, description: 'Load the inputs.' };
    const top = sectionInsetTop(described);
    expect(arrangeInGrid(described, [card('a')], sizeOf).moves[0]).toEqual({
      id: 'a',
      x: described.x + SECTION_INSET.left,
      y: described.y + top,
    });
    const fit = fitToMembers([card('a', { x: 200, y: 300 })], sizeOf, described.description)!;
    expect(fit.y).toBe(300 - top);
  });
});

describe('phase presets', () => {
  it('offers the interview, workflow, retro and study phases', () => {
    expect(SECTION_PHASE_SETS.map((set) => [set.label, set.phases.map((p) => p.label)])).toEqual([
      ['Interview', ['Warm-up', 'Coding', 'System design', 'Behavioral', 'Wrap-up']],
      ['Workflow', ['Input data', 'Preparation', 'Analysis', 'Output']],
      ['Retro', ['Went well', 'To improve', 'Actions']],
      ['Study', ['Learn', 'Practice', 'Review']],
    ]);
    for (const set of SECTION_PHASE_SETS)
      for (const phase of set.phases) {
        expect(phase.label.length).toBeLessThanOrEqual(32);
        expect(phase.description.length).toBeLessThanOrEqual(600);
      }
  });

  it('sets tag and colour, and the description only when the frame has none', () => {
    const phase = SECTION_PHASE_SETS[1]!.phases[0]!;
    expect(phaseChange({ description: '' }, phase)).toEqual({
      label: 'Input data',
      color: 'sky',
      description: phase.description,
    });
    expect(phaseChange({ description: 'Mine' }, phase)).toEqual({
      label: 'Input data',
      color: 'sky',
    });
  });
});

describe('duplicate and focus', () => {
  const rect = { x: 0, y: 0, width: 500, height: 400 };

  it('places the copy right of the frame, else below, else further right', () => {
    const gap = SECTION_DUPLICATE_GAP;
    expect(duplicatePlacement(rect, [])).toEqual({ x: 500 + gap, y: 0 });
    const right = { x: 520, y: 0, width: 500, height: 300 };
    expect(duplicatePlacement(rect, [right])).toEqual({ x: 0, y: 400 + gap });
    const below = { x: 0, y: 420, width: 900, height: 300 };
    expect(duplicatePlacement(rect, [right, below])).toEqual({ x: 2 * (500 + gap), y: 0 });
  });

  it('names the copy and re-points only the links between copied cards', () => {
    expect(copyTitle('Retro')).toBe('Retro (copy)');
    expect(copyTitle('  ')).toBe('Untitled section (copy)');
    expect(copyTitle('x'.repeat(100))).toHaveLength(100);
    const style = {
      path: 'step',
      color: 'mint',
      dash: 'dashed',
      marker: 'both',
      animated: true,
      weight: 0.5,
      relation: 'leads',
    } as const;
    const links: IdeaLink[] = [
      { id: 'l1', source: 'a', target: 'b', label: 'then', ...style },
      { id: 'l2', source: 'a', target: 'outside', label: '', ...style },
    ];
    expect(
      internalLinks(
        links,
        new Map([
          ['a', 'a2'],
          ['b', 'b2'],
        ]),
      ),
    ).toEqual([{ source: 'a2', target: 'b2', style, label: 'then' }]);
  });

  it('folds the other open frames, or unfolds them when all are folded', () => {
    expect(focusPlan([{ id: 's1', collapsed: false }], 's1')).toBeNull();
    expect(
      focusPlan(
        [
          { id: 's1', collapsed: true },
          { id: 's2', collapsed: false },
          { id: 's3', collapsed: true },
        ],
        's1',
      ),
    ).toEqual({
      mode: 'fold',
      changes: [
        { id: 's2', collapsed: true },
        { id: 's1', collapsed: false },
      ],
    });
    expect(
      focusPlan(
        [
          { id: 's1', collapsed: false },
          { id: 's2', collapsed: true },
        ],
        's1',
      ),
    ).toEqual({ mode: 'unfold', changes: [{ id: 's2', collapsed: false }] });
  });
});
