import type { ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/merge-sort/stepsPart2';

/* Example: pages [6, 3, 8, 1, 5, 2, 7, 4] → [1, 2, 3, 4, 5, 6, 7, 8]: widths 1, 2, 4 → 3 rounds, 7 merges. */

const pages = [6, 3, 8, 1, 5, 2, 7, 4];
const twoPiles = [1, 3, 6, 8, 2, 4, 5, 7];
const sorted = [1, 2, 3, 4, 5, 6, 7, 8];
const _ = '';

const spec: ScribbleSpec = {
  itemId: 'merge-sort',
  title: 'How Merge Sort works',
  kicker: 'Eight loose comic pages, piles of one, and a zip that merges piles',
  steps: [
    {
      id: 'story',
      label: 'Loose pages',
      title: 'Put the comic back together',
      tone: 'teal',
      body: [
        'You dropped your comic and the 8 pages came loose: [[teal|6 3 8 1 5 2 7 4]].',
        'A lazy trick: a [[orange|pile of one page]] is already in order. And two piles that are in order are [[pink|easy to merge]] into one bigger pile in order.',
      ],
      note: 'Merge piles of 1 into piles of 2, then 4, then 8. Done.',
      scene: {
        kind: 'story',
        headline: 'Put 8 loose pages back in order',
        props: [
          { icon: 'book', label: 'Loose pages', sub: '6 3 8 1 5 2 7 4', tone: 'teal' },
          { icon: 'box', label: 'Piles of one', sub: 'already sorted!', tone: 'orange' },
          { icon: 'book', label: 'Merge piles', sub: '1 → 2 → 4 → 8', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Small sorted piles → bigger sorted piles.',
      },
    },
    {
      id: 'two-ways',
      label: 'Slide or merge',
      title: 'Slide every page, or merge piles?',
      tone: 'pink',
      body: [
        'You could slide every page into place among the pages before it. For a thick comic that is roughly **n × n ÷ 2** moves.',
        'Merging is smarter: each round handles every page **once**, and the piles [[green|double]] in size, so you need very few rounds.',
      ],
      note: 'Rounds: 8 pages → 3, 1,000 pages → 10, a million pages → 20.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to sort the pages',
        cards: [
          {
            title: 'Slide each page',
            lines: ['place every page among', 'all the ones before it', 'about n × n ÷ 2 moves'],
            value: 'slow',
            tone: 'red',
            icon: 'book',
          },
          {
            title: 'Merge piles',
            lines: ['piles double each round', 'each round: every page once', 'only log₂ n rounds'],
            value: 'fast',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Only the fronts',
      title: 'Merging: only the fronts matter',
      tone: 'orange',
      body: [
        'Two piles, both in order: [[blue|1 3 6 8]] and [[orange|2 4 5 7]]. Which page comes first in the merged pile?',
        'It must be one of the two **front** pages — everything behind a front is bigger. Take the smaller front, and repeat.',
      ],
      note: 'Like a zip: the two sides click together one tooth at a time.',
      scene: {
        kind: 'array',
        headline: 'Compare the two fronts',
        rows: [{ values: twoPiles }],
        frames: [
          {
            hint: 'The smallest page of all is one of the two fronts: the 1 or the 2.',
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'bracket' },
              { from: 4, to: 7, tone: 'orange', style: 'bracket' },
              { from: 0, tone: 'blue', style: 'ring' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            say: { text: '1 < 2, so page 1 goes first', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'rounds',
      label: 'Round by round',
      title: 'Piles of 1, then 2, then 4',
      tone: 'purple',
      body: [
        'The outer loop sets the pile [[purple|width]]: 1, then 2, then 4. The inner loop walks along the row, merging **neighbouring piles** two at a time.',
        'Watch the [[teal|brackets]] grow: each one is a sorted pile, and the [[purple|purple]] one is the merge just made.',
      ],
      note: 'Each round touches all 8 pages once: 3 rounds × 8 pages.',
      scene: {
        kind: 'array',
        headline: 'Merge neighbours, then double the width',
        rows: [{ values: pages }],
        frames: [
          {
            hint: 'Width 1: every page is a pile of one — already sorted.',
            marks: [
              { from: 0, to: 0, tone: 'teal', style: 'bracket' },
              { from: 1, to: 1, tone: 'teal', style: 'bracket' },
              { from: 2, to: 2, tone: 'teal', style: 'bracket' },
              { from: 3, to: 3, tone: 'teal', style: 'bracket' },
              { from: 4, to: 4, tone: 'teal', style: 'bracket' },
              { from: 5, to: 5, tone: 'teal', style: 'bracket' },
              { from: 6, to: 6, tone: 'teal', style: 'bracket' },
              { from: 7, to: 7, tone: 'teal', style: 'bracket' },
            ],
            board: [{ label: 'width', value: '1', tone: 'purple' }],
          },
          {
            hint: 'Merge 6 + 3 → 3 6.',
            values: [[3, 6, 8, 1, 5, 2, 7, 4]],
            marks: [
              { from: 0, to: 1, tone: 'purple', style: 'bracket' },
              { from: 2, to: 2, tone: 'teal', style: 'bracket' },
              { from: 3, to: 3, tone: 'teal', style: 'bracket' },
              { from: 4, to: 4, tone: 'teal', style: 'bracket' },
              { from: 5, to: 5, tone: 'teal', style: 'bracket' },
              { from: 6, to: 6, tone: 'teal', style: 'bracket' },
              { from: 7, to: 7, tone: 'teal', style: 'bracket' },
            ],
            board: [{ label: 'width', value: '1', tone: 'purple' }],
          },
          {
            hint: 'Merge 8 + 1 → 1 8.',
            values: [[3, 6, 1, 8, 5, 2, 7, 4]],
            marks: [
              { from: 0, to: 1, tone: 'teal', style: 'bracket' },
              { from: 2, to: 3, tone: 'purple', style: 'bracket' },
              { from: 4, to: 4, tone: 'teal', style: 'bracket' },
              { from: 5, to: 5, tone: 'teal', style: 'bracket' },
              { from: 6, to: 6, tone: 'teal', style: 'bracket' },
              { from: 7, to: 7, tone: 'teal', style: 'bracket' },
            ],
            board: [{ label: 'width', value: '1', tone: 'purple' }],
          },
          {
            hint: 'Merge 5 + 2 → 2 5.',
            values: [[3, 6, 1, 8, 2, 5, 7, 4]],
            marks: [
              { from: 0, to: 1, tone: 'teal', style: 'bracket' },
              { from: 2, to: 3, tone: 'teal', style: 'bracket' },
              { from: 4, to: 5, tone: 'purple', style: 'bracket' },
              { from: 6, to: 6, tone: 'teal', style: 'bracket' },
              { from: 7, to: 7, tone: 'teal', style: 'bracket' },
            ],
            board: [{ label: 'width', value: '1', tone: 'purple' }],
          },
          {
            hint: 'Merge 7 + 4 → 4 7. Now there are 4 sorted piles of 2.',
            values: [[3, 6, 1, 8, 2, 5, 4, 7]],
            marks: [
              { from: 0, to: 1, tone: 'teal', style: 'bracket' },
              { from: 2, to: 3, tone: 'teal', style: 'bracket' },
              { from: 4, to: 5, tone: 'teal', style: 'bracket' },
              { from: 6, to: 7, tone: 'purple', style: 'bracket' },
            ],
            board: [{ label: 'width', value: '1', tone: 'purple' }],
          },
          {
            hint: 'Width 2: merge 3 6 + 1 8 → 1 3 6 8.',
            values: [[1, 3, 6, 8, 2, 5, 4, 7]],
            marks: [
              { from: 0, to: 3, tone: 'purple', style: 'bracket' },
              { from: 4, to: 5, tone: 'teal', style: 'bracket' },
              { from: 6, to: 7, tone: 'teal', style: 'bracket' },
            ],
            board: [{ label: 'width', value: '2', tone: 'purple' }],
          },
          {
            hint: 'Merge 2 5 + 4 7 → 2 4 5 7. Now there are 2 sorted piles of 4.',
            values: [twoPiles],
            marks: [
              { from: 0, to: 3, tone: 'teal', style: 'bracket' },
              { from: 4, to: 7, tone: 'purple', style: 'bracket' },
            ],
            board: [{ label: 'width', value: '2', tone: 'purple' }],
          },
          {
            hint: 'Width 4: merge 1 3 6 8 + 2 4 5 7 → one sorted pile of 8!',
            values: [sorted],
            marks: [
              { from: 0, to: 7, tone: 'purple', style: 'bracket' },
              { from: 0, to: 7, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'width', value: '4', tone: 'purple' }],
            say: { text: 'width 8 is not < 8, so the rounds stop', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'last-merge',
      label: 'The last merge, slowly',
      title: 'The last merge in slow motion',
      tone: 'blue',
      body: [
        'The code doesn’t merge on the spot: it writes into a scratch row, [[purple|buf]], then copies the result back.',
        'Fingers [[blue|i]] and [[orange|j]] sit on the two fronts; [[purple|k]] is where the next page goes in buf.',
      ],
      note: 'buf still holds scribbles from earlier merges; we only draw the slots this merge writes.',
      scene: {
        kind: 'array',
        headline: 'Smaller front → buf, then copy back',
        rows: [
          { label: 'nums', values: twoPiles },
          { label: 'buf', values: [_, _, _, _, _, _, _, _] },
        ],
        frames: [
          {
            hint: 'Left pile starts at i = 0, right pile at j = 4. buf fills from k = 0.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 4, label: 'j', tone: 'orange' },
              { row: 1, at: 0, label: 'k', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'bracket' },
              { from: 4, to: 7, tone: 'orange', style: 'bracket' },
            ],
          },
          {
            hint: '1 ≤ 2: take the left front. buf[0] = 1, then i → 1.',
            links: [{ from: [0, 0], to: [1, 0], tone: 'blue' }],
            values: [twoPiles, [1, _, _, _, _, _, _, _]],
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 4, label: 'j', tone: 'orange' },
              { row: 1, at: 0, label: 'k', tone: 'purple' },
            ],
            marks: [{ from: 0, tone: 'faint', style: 'fill' }],
          },
          {
            hint: '3 > 2: take the right front. buf[1] = 2, then j → 5.',
            links: [{ from: [0, 4], to: [1, 1], tone: 'orange' }],
            values: [twoPiles, [1, 2, _, _, _, _, _, _]],
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { at: 4, label: 'j', tone: 'orange' },
              { row: 1, at: 1, label: 'k', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'fill' },
              { from: 4, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: '3 ≤ 4: take the left. buf[2] = 3.',
            links: [{ from: [0, 1], to: [1, 2], tone: 'blue' }],
            values: [twoPiles, [1, 2, 3, _, _, _, _, _]],
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { at: 5, label: 'j', tone: 'orange' },
              { row: 1, at: 2, label: 'k', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'fill' },
              { from: 4, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: '6 > 4: take the right. buf[3] = 4.',
            links: [{ from: [0, 5], to: [1, 3], tone: 'orange' }],
            values: [twoPiles, [1, 2, 3, 4, _, _, _, _]],
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 5, label: 'j', tone: 'orange' },
              { row: 1, at: 3, label: 'k', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'fill' },
              { from: 4, to: 5, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: '6 > 5: right again. buf[4] = 5.',
            links: [{ from: [0, 6], to: [1, 4], tone: 'orange' }],
            values: [twoPiles, [1, 2, 3, 4, 5, _, _, _]],
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 6, label: 'j', tone: 'orange' },
              { row: 1, at: 4, label: 'k', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'fill' },
              { from: 4, to: 6, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: '6 ≤ 7: take the left. buf[5] = 6.',
            links: [{ from: [0, 2], to: [1, 5], tone: 'blue' }],
            values: [twoPiles, [1, 2, 3, 4, 5, 6, _, _]],
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 7, label: 'j', tone: 'orange' },
              { row: 1, at: 5, label: 'k', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'fill' },
              { from: 4, to: 6, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: '8 > 7: take the right. buf[6] = 7 — and the right pile is used up.',
            links: [{ from: [0, 7], to: [1, 6], tone: 'orange' }],
            values: [twoPiles, [1, 2, 3, 4, 5, 6, 7, _]],
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { at: 7, label: 'j', tone: 'orange' },
              { row: 1, at: 6, label: 'k', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'fill' },
              { from: 4, to: 7, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: 'Leftovers: only the 8 is left in the left pile. Copy it: buf[7] = 8.',
            links: [{ from: [0, 3], to: [1, 7], tone: 'blue' }],
            values: [twoPiles, sorted],
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { row: 1, at: 7, label: 'k', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 7, tone: 'faint', style: 'fill' }],
          },
          {
            hint: 'Copy buf back into nums: 1 2 3 4 5 6 7 8.',
            values: [sorted, sorted],
            marks: [{ from: 0, to: 7, tone: 'green', style: 'done' }],
            say: { text: '8 pages written, 7 comparisons', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'why-fast',
      label: 'Why it’s fast',
      title: 'Few rounds, every page once',
      tone: 'green',
      body: [
        'Each round doubles the pile size, so the number of rounds is how many times you can **double 1 until it reaches n** — that is log₂ n.',
        'Every round looks at every page once, so the total is about [[green|n × log₂ n]] steps.',
      ],
      note: 'A million pages: about 20 million steps instead of 500 billion.',
      scene: {
        kind: 'growth',
        headline: 'Rounds needed: the piles double each time',
        rows: [
          { left: '8 pages', right: '3 rounds × 8' },
          { left: '1,000 pages', right: '10 rounds × 1,000' },
          { left: '1 million', right: '20 rounds × 1 million' },
        ],
        mood: 'happy',
        footer: 'Sliding pages one by one: ~500 billion moves for a million.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The pages read [[pink|1 2 3 4 5 6 7 8]]: 3 rounds, 7 merges, and a scratch row as long as the comic.',
      ],
      note: 'The price of speed: buf needs n extra slots.',
      scene: {
        kind: 'array',
        headline: 'The comic is back in order',
        rows: [{ values: sorted }],
        frames: [
          {
            hint: '4 merges of width 1, 2 of width 2, 1 of width 4.',
            marks: [{ from: 0, to: 7, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'rounds', value: '3', tone: 'purple' },
              { label: 'merges', value: '4 + 2 + 1 = 7', tone: 'blue' },
            ],
            say: { text: 'sorted in place ✓', tone: 'pink' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
