import type { ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/imp-25-critical-connections-in-a-network/stepsPart2';
import { islands } from './_parts/imp-25-critical-connections-in-a-network/stepsShared';

/* Example: n = 7, connections [[0,1],[1,2],[2,0],[1,3],[3,4],[4,5],[5,3],[5,6]]
   → [[5,6],[1,3]]. Final stamps: disc [0..6], low [0,0,0,3,3,3,6].
   Tags are written "disc/low". */

const finalTags = {
  '0': '0/0',
  '1': '1/0',
  '2': '2/0',
  '3': '3/3',
  '4': '4/3',
  '5': '5/3',
  '6': '6/6',
};

const spec: ScribbleSpec = {
  itemId: 'imp-25-critical-connections-in-a-network',
  title: 'How Critical Connections works',
  kicker: 'Seven islands, eight bridges, and arrival stamps in a passport',
  steps: [
    {
      id: 'story',
      label: 'The islands',
      title: 'Which bridges must never fall?',
      tone: 'teal',
      body: [
        'Seven [[teal|islands]] are linked by eight bridges, and right now you can get from any island to any other.',
        'A bridge is [[red|critical]] if, when it collapses, some islands can no longer reach the others. Find every critical bridge.',
      ],
      note: 'In the code the islands are servers and the bridges are network cables.',
      scene: {
        kind: 'story',
        headline: 'Find the bridges nobody can lose',
        props: [
          { icon: 'island', label: 'Seven islands', sub: 'numbered 0 to 6', tone: 'teal' },
          { icon: 'map', label: 'Eight bridges', sub: 'all two-way', tone: 'blue' },
          { icon: 'magnifier', label: 'Critical ones', sub: 'losing one splits', tone: 'red' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'A bridge on a loop is safe — there is another way round.',
      },
    },
    {
      id: 'map',
      label: 'Loops are safe',
      title: 'Is there another way round?',
      tone: 'blue',
      body: [
        'Islands 0, 1, 2 form a loop, and so do 3, 4, 5. Knock out a bridge on a loop and you just go the long way round.',
        'But bridge 1–3 is the **only** link between the two loops, and 5–6 is island 6’s only bridge.',
      ],
      note: 'Critical bridges are exactly the ones that sit on no loop at all.',
      scene: {
        ...islands,
        headline: 'Knock out one bridge at a time',
        frames: [
          {
            hint: 'Knock out 0–1: still fine, 0 → 2 → 1 goes round the loop.',
            tones: {
              '0': 'blue',
              '1': 'blue',
              '2': 'blue',
              '3': 'blue',
              '4': 'blue',
              '5': 'blue',
              '6': 'blue',
            },
            edges: [
              { from: '0', to: '1', tone: 'faint', style: 'cross' },
              { from: '2', to: '0', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Knock out 1–3: islands 3, 4, 5, 6 are cut off from 0, 1, 2. Critical!',
            tones: {
              '0': 'blue',
              '1': 'blue',
              '2': 'blue',
              '3': 'orange',
              '4': 'orange',
              '5': 'orange',
              '6': 'orange',
            },
            edges: [{ from: '1', to: '3', tone: 'red', style: 'cross' }],
          },
          {
            hint: 'Knock out 5–6: island 6 is stranded. Critical too.',
            tones: {
              '0': 'blue',
              '1': 'blue',
              '2': 'blue',
              '3': 'blue',
              '4': 'blue',
              '5': 'blue',
              '6': 'orange',
            },
            edges: [{ from: '5', to: '6', tone: 'red', style: 'cross' }],
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Knock out or stamp',
      title: 'Knock out every bridge?',
      tone: 'pink',
      body: [
        'The obvious way: knock out each bridge in turn and search the whole map to see if it still holds together. That is one full search **per bridge**.',
        'Tarjan’s trick finds them all in **one** walk, with a passport of [[purple|arrival stamps]].',
      ],
      note: '10,000 bridges would mean 10,000 full searches the slow way.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find critical bridges',
        cards: [
          {
            title: 'Knock out each',
            lines: ['remove one bridge', 'search the whole map', 'repeat for every bridge'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'One stamped walk',
            lines: ['walk deep (DFS) once', 'stamp each new island', 'compare stamps'],
            value: 'fast',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'stamps',
      label: 'Two stamps',
      title: 'Arrival stamp and lowest stamp',
      tone: 'purple',
      body: [
        'Walk the islands depth-first. Each new island gets an arrival stamp, **disc**: 0, 1, 2 and so on. It also gets a **low**: the earliest stamp it can get back to by going forward and then taking one back way.',
        'If the island v you reached from u has low[v] > disc[u], nothing on v’s side can sneak back to u or earlier — so u–v is [[red|critical]].',
      ],
      note: 'Tags read disc/low. Here are the final stamps from the walk on the next step.',
      scene: {
        ...islands,
        headline: 'Tag = disc / low',
        frames: [
          {
            hint: '1–3: low[3] = 3 > disc[1] = 1, so islands 3–6 have no way back. Critical.',
            tags: finalTags,
            nodes: { '1': 'current', '3': 'current' },
            edges: [
              { from: '1', to: '3', tone: 'red' },
              { from: '5', to: '6', tone: 'red' },
            ],
          },
          {
            hint: '1–2: low[2] = 0 is not > disc[1] = 1. Island 2 can get back to 0 — safe.',
            tags: finalTags,
            nodes: { '1': 'current', '2': 'current' },
            edges: [
              { from: '1', to: '2', tone: 'green' },
              { from: '2', to: '0', tone: 'green', style: 'dashed' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'The stamped walk',
      title: 'Stamp, explore, compare',
      tone: 'green',
      body: [
        'Start at island 0 and always explore a new island fully before coming back. The [[yellow|stack]] strip is the trail back home, newest island last — the shaded top.',
        'On the way back, a child passes its low up to its parent, and the parent checks: is the child’s low bigger than my stamp?',
      ],
      note: 'The bridge you just came across never counts as a “back way”.',
      scene: {
        ...islands,
        headline: 'Tag = disc / low',
        frames: [
          {
            hint: 'Start on island 0: stamp 0, low 0.',
            nodes: { '0': 'current' },
            tags: { '0': '0/0' },
            strip: { label: 'stack', items: ['0'] },
          },
          {
            hint: 'Cross to 1: stamp 1, low 1.',
            nodes: { '0': 'visited', '1': 'current' },
            tags: { '0': '0/0', '1': '1/1' },
            edges: [{ from: '0', to: '1', tone: 'green' }],
            strip: { label: 'stack', items: ['0', '1'] },
          },
          {
            hint: '1 skips its parent 0, then crosses to 2: stamp 2, low 2.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'current' },
            tags: { '0': '0/0', '1': '1/1', '2': '2/2' },
            edges: [{ from: '1', to: '2', tone: 'green' }],
            strip: { label: 'stack', items: ['0', '1', '2'] },
          },
          {
            hint: '2 skips its parent 1, then sees 0 — already stamped: a back way! low[2] = 0.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'current' },
            tags: { '0': '0/0', '1': '1/1', '2': '2/0' },
            edges: [{ from: '2', to: '0', tone: 'orange', style: 'dashed' }],
            strip: { label: 'stack', items: ['0', '1', '2'] },
          },
          {
            hint: 'Back on 1: low[1] = 0. Is low[2] = 0 > disc[1] = 1? No — 1–2 is safe.',
            nodes: { '0': 'visited', '1': 'current', '2': 'done' },
            tags: { '0': '0/0', '1': '1/0', '2': '2/0' },
            edges: [{ from: '1', to: '2', tone: 'green', style: 'dashed' }],
            strip: { label: 'stack', items: ['0', '1'] },
          },
          {
            hint: '1 crosses to 3: stamp 3, low 3.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'done', '3': 'current' },
            tags: { '0': '0/0', '1': '1/0', '2': '2/0', '3': '3/3' },
            edges: [{ from: '1', to: '3', tone: 'green' }],
            strip: { label: 'stack', items: ['0', '1', '3'] },
          },
          {
            hint: '3 crosses to 4: stamp 4, low 4.',
            nodes: { '0': 'visited', '1': 'visited', '2': 'done', '3': 'visited', '4': 'current' },
            tags: { '0': '0/0', '1': '1/0', '2': '2/0', '3': '3/3', '4': '4/4' },
            edges: [{ from: '3', to: '4', tone: 'green' }],
            strip: { label: 'stack', items: ['0', '1', '3', '4'] },
          },
          {
            hint: '4 crosses to 5: stamp 5, low 5.',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'done',
              '3': 'visited',
              '4': 'visited',
              '5': 'current',
            },
            tags: { '0': '0/0', '1': '1/0', '2': '2/0', '3': '3/3', '4': '4/4', '5': '5/5' },
            edges: [{ from: '4', to: '5', tone: 'green' }],
            strip: { label: 'stack', items: ['0', '1', '3', '4', '5'] },
          },
          {
            hint: '5 sees 3 — already stamped, not its parent: a back way! low[5] = 3.',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'done',
              '3': 'visited',
              '4': 'visited',
              '5': 'current',
            },
            tags: { '0': '0/0', '1': '1/0', '2': '2/0', '3': '3/3', '4': '4/4', '5': '5/3' },
            edges: [{ from: '5', to: '3', tone: 'orange', style: 'dashed' }],
            strip: { label: 'stack', items: ['0', '1', '3', '4', '5'] },
          },
          {
            hint: '5 crosses to 6: stamp 6, low 6. 6’s only bridge leads back to its parent.',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'done',
              '3': 'visited',
              '4': 'visited',
              '5': 'visited',
              '6': 'current',
            },
            tags: {
              '0': '0/0',
              '1': '1/0',
              '2': '2/0',
              '3': '3/3',
              '4': '4/4',
              '5': '5/3',
              '6': '6/6',
            },
            edges: [{ from: '5', to: '6', tone: 'green' }],
            strip: { label: 'stack', items: ['0', '1', '3', '4', '5', '6'] },
          },
          {
            hint: 'Back on 5: low[6] = 6 > disc[5] = 5. Island 6 has no way back — 5–6 is critical!',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'done',
              '3': 'visited',
              '4': 'visited',
              '5': 'current',
              '6': 'done',
            },
            tags: {
              '0': '0/0',
              '1': '1/0',
              '2': '2/0',
              '3': '3/3',
              '4': '4/4',
              '5': '5/3',
              '6': '6/6',
            },
            edges: [{ from: '5', to: '6', tone: 'red' }],
            strip: { label: 'stack', items: ['0', '1', '3', '4', '5'] },
            board: [{ label: 'critical', value: '5–6', tone: 'red' }],
          },
          {
            hint: 'Back on 4: low[4] = 3. Is low[5] = 3 > disc[4] = 4? No — 4–5 is safe.',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'done',
              '3': 'visited',
              '4': 'current',
              '5': 'done',
              '6': 'done',
            },
            tags: finalTags,
            edges: [
              { from: '4', to: '5', tone: 'green', style: 'dashed' },
              { from: '5', to: '6', tone: 'red' },
            ],
            strip: { label: 'stack', items: ['0', '1', '3', '4'] },
            board: [{ label: 'critical', value: '5–6', tone: 'red' }],
          },
          {
            hint: 'Back on 3: low[4] = 3 > disc[3] = 3? No — 3–4 is safe. 3 also sees 5: nothing new.',
            nodes: {
              '0': 'visited',
              '1': 'visited',
              '2': 'done',
              '3': 'current',
              '4': 'done',
              '5': 'done',
              '6': 'done',
            },
            tags: finalTags,
            edges: [
              { from: '3', to: '4', tone: 'green', style: 'dashed' },
              { from: '5', to: '6', tone: 'red' },
            ],
            strip: { label: 'stack', items: ['0', '1', '3'] },
            board: [{ label: 'critical', value: '5–6', tone: 'red' }],
          },
          {
            hint: 'Back on 1: low[3] = 3 > disc[1] = 1. Islands 3–6 can’t get back — 1–3 is critical!',
            nodes: {
              '0': 'visited',
              '1': 'current',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'done',
              '6': 'done',
            },
            tags: finalTags,
            edges: [
              { from: '1', to: '3', tone: 'red' },
              { from: '5', to: '6', tone: 'red' },
            ],
            strip: { label: 'stack', items: ['0', '1'] },
            board: [{ label: 'critical', value: '5–6, 1–3', tone: 'red' }],
          },
          {
            hint: 'Back on 0: low[1] = 0 > disc[0] = 0? No. 0 also sees 2: nothing new. Done!',
            nodes: {
              '0': 'current',
              '1': 'done',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'done',
              '6': 'done',
            },
            tags: finalTags,
            edges: [
              { from: '1', to: '3', tone: 'red' },
              { from: '5', to: '6', tone: 'red' },
            ],
            strip: { label: 'stack', items: ['0'] },
            board: [{ label: 'critical', value: '5–6, 1–3', tone: 'red' }],
            say: { text: 'One walk, every island once: two critical bridges.', tone: 'pink' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
