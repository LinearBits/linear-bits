import type { ScribbleSpec } from '../../spec/scribbleSpec';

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
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop doubles the width, the inner loop picks pairs of piles, and the three small loops are the zip. Each coloured line is something you just played.',
      ],
      note: 'mid is the last slot of the left pile; hi is the last slot of the right pile.',
      scene: {
        kind: 'code',
        code: 'func mergeSort(nums []int) {\n\tn := len(nums)\n\tbuf := make([]int, n)\n\tfor width := 1; width < n; width *= 2 {\n\t\tfor lo := 0; lo+width < n; lo += 2 * width {\n\t\t\tmid := lo + width - 1\n\t\t\thi := lo + 2*width - 1\n\t\t\tif hi > n-1 {\n\t\t\t\thi = n - 1\n\t\t\t}\n\t\t\ti, j, k := lo, mid+1, lo\n\t\t\tfor i <= mid && j <= hi {\n\t\t\t\tif nums[i] <= nums[j] {\n\t\t\t\t\tbuf[k] = nums[i]\n\t\t\t\t\ti++\n\t\t\t\t} else {\n\t\t\t\t\tbuf[k] = nums[j]\n\t\t\t\t\tj++\n\t\t\t\t}\n\t\t\t\tk++\n\t\t\t}\n\t\t\tfor i <= mid {\n\t\t\t\tbuf[k] = nums[i]\n\t\t\t\ti++\n\t\t\t\tk++\n\t\t\t}\n\t\t\tfor j <= hi {\n\t\t\t\tbuf[k] = nums[j]\n\t\t\t\tj++\n\t\t\t\tk++\n\t\t\t}\n\t\t\tcopy(nums[lo:hi+1], buf[lo:hi+1])\n\t\t}\n\t}\n}\n',
        notes: [
          {
            match: 'n := len(nums)',
            note: 'eight pages',
            tone: 'teal',
            role: 'setup',
            why: 'The pile widths double until they reach n, so the page count is read once.',
          },
          {
            match: 'buf := make',
            note: 'scratch row, as long as the comic',
            tone: 'purple',
            role: 'setup',
            why: 'Merging on the spot would overwrite pages we still need, so merges are written here first.',
          },
          {
            match: 'for width := 1',
            note: 'pile size: 1, 2, 4, …',
            tone: 'purple',
            role: 'loop',
            why: 'A pile of one page is already sorted; doubling the width each round needs only log₂ n rounds — 3 for 8 pages.',
          },
          {
            match: 'for lo := 0',
            note: 'each pair of neighbouring piles',
            tone: 'teal',
            role: 'loop',
            why: 'lo jumps two piles at a time; lo + width < n makes sure a right pile actually exists to merge with.',
          },
          {
            match: 'mid := lo + width - 1',
            note: 'end of the left pile',
            tone: 'blue',
            role: 'setup',
            why: 'The left pile is the width pages starting at lo.',
          },
          {
            match: 'hi := lo + 2*width - 1',
            note: 'end of the right pile',
            tone: 'orange',
            role: 'setup',
            why: 'The right pile is the next width pages after mid.',
          },
          {
            match: 'if hi > n-1',
            note: 'right pile runs off the row?',
            tone: 'teal',
            role: 'guard',
            why: 'With 8 pages every pile is full, but a 7-page comic would leave the last pile short.',
          },
          {
            match: 'hi = n - 1',
            note: 'the last pile may be short',
            tone: 'teal',
            role: 'update',
            why: 'Clamp the end to the last page so the merge never reads past the row.',
          },
          {
            match: 'i, j, k := lo, mid+1, lo',
            note: 'fingers on both fronts, k into buf',
            tone: 'blue',
            role: 'setup',
            why: 'Only the two fronts can hold the next smallest page, so one finger per pile is enough.',
          },
          {
            match: 'for i <= mid && j <= hi',
            note: 'while both piles have pages',
            tone: 'purple',
            role: 'loop',
            why: 'As long as both piles have a front, the smaller front is the next page of the merge.',
          },
          {
            match: 'if nums[i] <= nums[j]',
            note: 'compare the two fronts',
            tone: 'orange',
            role: 'compare',
            why: 'Everything behind a front is bigger, so the smaller front must come next. <= keeps ties in order.',
          },
          {
            match: 'buf[k] = nums[i]',
            note: 'left front is smaller (or equal)',
            tone: 'blue',
            role: 'store',
            why: 'The left front goes into the scratch row at k.',
          },
          {
            match: 'i++',
            note: 'next page of the left pile',
            tone: 'blue',
            role: 'move',
            why: 'The left pile has a new front now.',
          },
          {
            match: 'buf[k] = nums[j]',
            note: 'right front is smaller',
            tone: 'orange',
            role: 'store',
            why: 'The right front goes into the scratch row at k.',
          },
          {
            match: 'j++',
            note: 'next page of the right pile',
            tone: 'orange',
            role: 'move',
            why: 'The right pile has a new front now.',
          },
          {
            match: 'k++',
            note: 'next empty slot in buf',
            tone: 'purple',
            role: 'move',
            why: 'One page placed, so the write spot moves one right.',
          },
          {
            match: 'for i <= mid {',
            note: 'leftovers from the left pile',
            tone: 'blue',
            role: 'loop',
            why: 'When the right pile runs out, the rest of the left pile is already sorted and bigger — copy it as is.',
          },
          {
            match: 'buf[k] = nums[i]',
            note: 'copy a leftover left page',
            tone: 'blue',
            role: 'store',
            why: 'Leftovers go straight to the end of the merge.',
          },
          {
            match: 'i++',
            note: 'next leftover',
            tone: 'blue',
            role: 'move',
            why: 'Walk the rest of the left pile.',
          },
          {
            match: 'k++',
            note: 'next slot in buf',
            tone: 'purple',
            role: 'move',
            why: 'Keep filling buf left to right.',
          },
          {
            match: 'for j <= hi {',
            note: 'leftovers from the right pile',
            tone: 'orange',
            role: 'loop',
            why: 'Same idea when the left pile empties first — the right pile’s tail is already in order.',
          },
          {
            match: 'buf[k] = nums[j]',
            note: 'copy a leftover right page',
            tone: 'orange',
            role: 'store',
            why: 'Leftovers go straight to the end of the merge.',
          },
          {
            match: 'j++',
            note: 'next leftover',
            tone: 'orange',
            role: 'move',
            why: 'Walk the rest of the right pile.',
          },
          {
            match: 'k++',
            note: 'next slot in buf',
            tone: 'purple',
            role: 'move',
            why: 'Keep filling buf left to right.',
          },
          {
            match: 'copy(nums[lo:hi+1]',
            note: 'copy the merged pile back',
            tone: 'green',
            role: 'store',
            why: 'The next round merges bigger piles from nums, so the finished pile must be back in place.',
          },
        ],
        cost: {
          time: 'log₂ n rounds × n pages each → O(n log n)',
          space: 'the scratch row buf holds n pages → O(n)',
        },
      },
    },
  ],
};

export default spec;
