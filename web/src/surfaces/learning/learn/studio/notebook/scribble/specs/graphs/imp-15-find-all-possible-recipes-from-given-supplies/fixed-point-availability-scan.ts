import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): recipes [boba, chai, tea, foam, whip],
 * ingredients [[chai, ice, tea], [tea, milk], [leaf], [whip], [foam, milk]],
 * supplies [leaf, milk, ice] → [tea, chai, boba].
 * Traced (instrumented Go run); a check stops at the first missing ingredient:
 *   pass 1: boba (chai ✗), chai (tea ✗), tea (leaf ✓) → MADE, foam (whip ✗), whip (foam ✗)
 *   pass 2: boba (chai ✗), chai (tea ✓ milk ✓) → MADE, tea skip, foam ✗, whip ✗
 *   pass 3: boba (chai ✓ ice ✓ tea ✓) → MADE, chai/tea skip, foam ✗, whip ✗
 *   pass 4: three skips, foam ✗, whip ✗ → nothing changed → return [tea chai boba].
 * 17 ingredient looks in all; the reference Kahn count-down ticks 7 arrows.
 */

const cafe: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'leaf', x: 4, y: 8 },
    { id: 'milk', x: 4, y: 52 },
    { id: 'ice', x: 94, y: 84 },
    { id: 'tea', x: 36, y: 8 },
    { id: 'chai', x: 62, y: 46 },
    { id: 'boba', x: 94, y: 22 },
    { id: 'whip', x: 34, y: 90 },
    { id: 'foam', x: 64, y: 100 },
  ],
  edges: [
    { from: 'leaf', to: 'tea' },
    { from: 'tea', to: 'chai' },
    { from: 'milk', to: 'chai' },
    { from: 'tea', to: 'boba' },
    { from: 'chai', to: 'boba' },
    { from: 'ice', to: 'boba' },
    { from: 'milk', to: 'whip' },
    { from: 'whip', to: 'foam' },
    { from: 'foam', to: 'whip' },
  ],
};

const supplyTones = { leaf: 'teal', milk: 'teal', ice: 'teal' } as const;

const book = ['boba', 'chai', 'tea', 'foam', 'whip'];

const spec: ScribbleSpec = {
  itemId: 'imp-15-find-all-possible-recipes-from-given-supplies',
  solution: {
    approachId: 'fixed-point-availability-scan',
    label: 'Fixed-point availability scan',
    file: 'variants/fixed-point-availability-scan.go',
  },
  title: 'All Possible Recipes by rescanning',
  kicker: 'Read the recipe book again and again until a pass makes nothing new',
  steps: [
    {
      id: 'story',
      label: 'The café',
      title: 'What can the café make?',
      tone: 'teal',
      body: [
        'Your café has an endless pantry of [[teal|tea leaves, milk and ice]]. The recipe book has five drinks — and some recipes need **other recipes** as ingredients.',
        'Chai needs tea and milk. Boba needs chai, ice and tea. Which recipes can you actually make?',
      ],
      note: 'Foam needs whip, and whip needs foam and milk. Hmm — keep an eye on those two.',
      scene: {
        kind: 'story',
        headline: 'Which recipes can we make?',
        props: [
          { icon: 'box', label: 'Pantry', sub: 'leaf, milk, ice', tone: 'teal' },
          { icon: 'book', label: 'Recipe book', sub: '5 recipes', tone: 'orange' },
          { icon: 'bottle', label: 'Menu', sub: 'what can we serve?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: just read the book again until nothing changes.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count down, or read it again?',
      tone: 'pink',
      body: [
        'The main way draws arrows from ingredients to recipes, tags each recipe with what it is missing, and **counts down** from the pantry (Kahn’s algorithm).',
        'This way needs no arrows and no counts: [[green|read the book top to bottom]], make every recipe that is ready, and read it again — until a whole pass makes nothing. Simpler, but a bad book order can mean many passes: O(R·(R + I)) at worst.',
      ],
      note: 'Stopping when nothing changes is called reaching a **fixed point**.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to plan the menu',
        cards: [
          {
            title: 'Count down',
            lines: ['tag = items missing', 'queue what hits 0', 'the main way'],
            value: 'Kahn',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Read it again',
            lines: ['scan the whole book', 'make what is ready', 'repeat until no change'],
            value: 'passes',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the rereading.',
      },
    },
    {
      id: 'ready',
      label: 'Ready or not',
      title: 'Making one recipe can unlock another',
      tone: 'orange',
      body: [
        'A recipe is [[green|ready]] when every one of its ingredients is available. At the start only the pantry is available, so tea is ready — but chai is not.',
        'Once tea is made it counts as available too, and chai becomes ready. That is why one read of the book may not be enough.',
      ],
      note: 'Teal = pantry, green = made. Each arrow runs ingredient → recipe: green once that ingredient is available.',
      scene: {
        ...cafe,
        headline: 'Ready = every arrow in is available',
        frames: [
          {
            hint: 'Tea’s only ingredient is leaf, which is in the pantry: ready. Chai still waits for tea.',
            tones: supplyTones,
            nodes: { tea: 'frontier', chai: 'dim' },
            edges: [
              { from: 'leaf', to: 'tea', tone: 'green' },
              { from: 'tea', to: 'chai', tone: 'red', style: 'dashed' },
              { from: 'milk', to: 'chai', tone: 'green' },
            ],
          },
          {
            hint: 'Make tea: now it is available too, and both of chai’s arrows come from available things.',
            tones: { ...supplyTones, tea: 'green' },
            nodes: { tea: 'done', chai: 'frontier' },
            edges: [
              { from: 'tea', to: 'chai', tone: 'green' },
              { from: 'milk', to: 'chai', tone: 'green' },
            ],
            say: { text: 'One recipe made → another becomes ready', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'pass-1',
      label: 'Pass 1',
      title: 'Read the book, top to bottom',
      tone: 'green',
      body: [
        'Check each recipe in book order. Look at its ingredients one by one and [[red|stop at the first missing one]]. If none is missing, make it: tick it, add it to the menu, and mark it available.',
      ],
      note: 'The “made in” row shows which pass made each recipe.',
      scene: {
        kind: 'array',
        headline: 'The recipe book, in order',
        rows: [
          { label: 'recipe', values: book },
          { label: 'made in', values: ['', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Pass 1 starts. Available: just the pantry — leaf, milk and ice.',
            strip: { label: 'menu', items: [] },
            board: [
              { label: 'pass', value: '1', tone: 'green' },
              { label: 'available', value: 'leaf milk ice', tone: 'teal' },
            ],
          },
          {
            hint: 'boba’s first ingredient is chai — not available. Skip boba; no need to look further.',
            pointers: [{ at: 0, label: 'check', tone: 'orange' }],
            marks: [{ from: 0, tone: 'red', style: 'ring' }],
            strip: { label: 'menu', items: [] },
            board: [
              { label: 'pass', value: '1', tone: 'green' },
              { label: 'boba needs', value: 'chai ✗', tone: 'red' },
            ],
          },
          {
            hint: 'chai needs tea first — and tea isn’t made yet. Skip chai.',
            pointers: [{ at: 1, label: 'check', tone: 'orange' }],
            marks: [{ from: 1, tone: 'red', style: 'ring' }],
            strip: { label: 'menu', items: [] },
            board: [
              { label: 'pass', value: '1', tone: 'green' },
              { label: 'chai needs', value: 'tea ✗', tone: 'red' },
            ],
          },
          {
            hint: 'tea needs only leaf, and leaf is in the pantry. Make tea!',
            values: [book, ['', '', '1', '', '']],
            fresh: true,
            pointers: [{ at: 2, label: 'check', tone: 'orange' }],
            marks: [{ from: 2, tone: 'green', style: 'done' }],
            strip: { label: 'menu', items: ['tea'] },
            board: [
              { label: 'pass', value: '1', tone: 'green' },
              { label: 'tea needs', value: 'leaf ✓', tone: 'green' },
            ],
          },
          {
            hint: 'foam needs whip ✗. whip needs foam first ✗. Skip both.',
            pointers: [
              { at: 3, label: 'check', tone: 'orange' },
              { at: 4, label: 'check', tone: 'orange' },
            ],
            marks: [
              { from: 2, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'menu', items: ['tea'] },
            board: [
              { label: 'pass', value: '1', tone: 'green' },
              { label: 'foam needs', value: 'whip ✗', tone: 'red' },
              { label: 'whip needs', value: 'foam ✗', tone: 'red' },
            ],
          },
          {
            hint: 'End of pass 1. It made tea, so something changed: read the book again.',
            marks: [{ from: 2, tone: 'green', style: 'done' }],
            strip: { label: 'menu', items: ['tea'] },
            board: [
              { label: 'pass', value: '1', tone: 'green' },
              { label: 'changed', value: 'yes', tone: 'green' },
            ],
            say: { text: 'changed → another pass', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'more-passes',
      label: 'Passes 2 to 4',
      title: 'Again, again, until nothing changes',
      tone: 'blue',
      body: [
        'Boba is listed **before** chai, so in pass 2 it is checked before chai is made. It has to wait one more pass.',
        'Pass 4 makes nothing at all. That is the signal: [[blue|no pass can ever make anything new]], so the loop stops.',
      ],
      note: 'Already-made recipes are skipped at once; their ingredients are not looked at again.',
      scene: {
        kind: 'array',
        headline: 'The recipe book, in order',
        rows: [
          { label: 'recipe', values: book },
          { label: 'made in', values: ['', '', '1', '', ''] },
        ],
        frames: [
          {
            hint: 'Pass 2: boba still needs chai, which comes later in the book. Skip.',
            pointers: [{ at: 0, label: 'check', tone: 'orange' }],
            marks: [
              { from: 0, tone: 'red', style: 'ring' },
              { from: 2, tone: 'green', style: 'done' },
            ],
            strip: { label: 'menu', items: ['tea'] },
            board: [
              { label: 'pass', value: '2', tone: 'blue' },
              { label: 'boba needs', value: 'chai ✗', tone: 'red' },
            ],
          },
          {
            hint: 'chai: tea ✓ (made in pass 1) and milk ✓. Make chai!',
            values: [book, ['', '2', '1', '', '']],
            fresh: true,
            pointers: [{ at: 1, label: 'check', tone: 'orange' }],
            marks: [{ from: 1, to: 2, tone: 'green', style: 'done' }],
            strip: { label: 'menu', items: ['tea', 'chai'] },
            board: [
              { label: 'pass', value: '2', tone: 'blue' },
              { label: 'chai needs', value: 'tea ✓ milk ✓', tone: 'green' },
            ],
          },
          {
            hint: 'tea is made already: skip. foam and whip still need each other. Changed: pass 3.',
            pointers: [{ at: 2, label: 'skip', tone: 'teal' }],
            marks: [
              { from: 1, to: 2, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'menu', items: ['tea', 'chai'] },
            board: [
              { label: 'pass', value: '2', tone: 'blue' },
              { label: 'changed', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'Pass 3: boba needs chai ✓, ice ✓, tea ✓. Make boba!',
            values: [book, ['3', '2', '1', '', '']],
            fresh: true,
            pointers: [{ at: 0, label: 'check', tone: 'orange' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            strip: { label: 'menu', items: ['tea', 'chai', 'boba'] },
            board: [
              { label: 'pass', value: '3', tone: 'blue' },
              { label: 'boba needs', value: 'chai ice tea ✓', tone: 'green' },
            ],
          },
          {
            hint: 'chai and tea are made: skip. foam and whip fail again. Boba was new, so: pass 4.',
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'menu', items: ['tea', 'chai', 'boba'] },
            board: [
              { label: 'pass', value: '3', tone: 'blue' },
              { label: 'changed', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'Pass 4: three skips, then foam ✗ and whip ✗. Nothing changed — stop.',
            pointers: [
              { at: 3, label: 'check', tone: 'orange' },
              { at: 4, label: 'check', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'menu', items: ['tea', 'chai', 'boba'] },
            board: [
              { label: 'pass', value: '4', tone: 'blue' },
              { label: 'changed', value: 'no → stop', tone: 'pink' },
            ],
            say: { text: 'A pass that makes nothing ends the loop', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'cycle',
      label: 'The stuck pair',
      title: 'Why foam and whip never happen',
      tone: 'red',
      body: [
        'Whip is missing foam, and foam is missing whip. Each one is waiting for the other to be made first, so in every pass both checks fail.',
        'No special cycle check is needed: once the other recipes are done, a pass makes nothing and the loop ends. In a [[red|cycle]], nobody can go first.',
      ],
      note: 'Whip has its milk, but it looks at foam first and stops right there.',
      scene: {
        ...cafe,
        headline: 'A loop of waiting',
        frames: [
          {
            hint: 'whip → foam and foam → whip: an arrow loop. Neither is ever available, pass after pass.',
            tones: {
              ...supplyTones,
              tea: 'green',
              chai: 'green',
              boba: 'green',
              whip: 'red',
              foam: 'red',
            },
            edges: [
              { from: 'whip', to: 'foam', tone: 'red' },
              { from: 'foam', to: 'whip', tone: 'red' },
              { from: 'milk', to: 'whip', tone: 'faint', style: 'dashed' },
            ],
            say: { text: 'Each waits for the other: a cycle is never made.', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'Recipes join the menu in the order they were made: [[pink|tea]] in pass 1, [[pink|chai]] in pass 2, [[pink|boba]] in pass 3.',
        'Any order is accepted, but this is the order the code really returns.',
      ],
      note: 'Answer: [tea, chai, boba]. Foam and whip are left out.',
      scene: {
        ...cafe,
        headline: 'On the menu today',
        frames: [
          {
            hint: 'tea, then chai, then boba — each made in a pass after all its ingredients were ready.',
            tones: { ...supplyTones, tea: 'pink', chai: 'pink', boba: 'pink' },
            nodes: { whip: 'dim', foam: 'dim' },
            tags: { tea: 'p1', chai: 'p2', boba: 'p3' },
            edges: [
              { from: 'leaf', to: 'tea', tone: 'pink' },
              { from: 'tea', to: 'chai', tone: 'pink' },
              { from: 'milk', to: 'chai', tone: 'pink' },
              { from: 'tea', to: 'boba', tone: 'pink' },
              { from: 'chai', to: 'boba', tone: 'pink' },
              { from: 'ice', to: 'boba', tone: 'pink' },
            ],
            board: [{ label: 'answer', value: 'tea chai boba', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How much reading',
      title: 'Rereading costs extra looks',
      tone: 'purple',
      body: [
        'Our four passes looked at an ingredient [[purple|17 times]]. Kahn’s count-down ticks each arrow from a used item once: 7 ticks.',
        'Worst case: a book where each recipe needs the one listed after it. Then every pass makes just one recipe, and R passes each reread the whole book.',
      ],
      note: 'R recipes, I ingredient mentions, S supplies: O(R·(R + I)) time, O(R + S) memory.',
      scene: {
        kind: 'cards',
        headline: 'Work on our café',
        cards: [
          {
            title: 'Count down',
            lines: ['arrow ticks', 'the main way'],
            value: '7',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Read it again',
            lines: ['ingredient looks', 'over 4 passes'],
            value: '17',
            tone: 'orange',
            icon: 'scroll',
          },
        ],
        footer: 'Simpler code, more reading.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'available is everything we have, prepared ticks the made recipes, and the outer loop runs one pass per round until changed stays false.',
      ],
      note: 'Each pass reads every recipe and, at most, all of its ingredients.',
      scene: {
        kind: 'code',
        code: 'func findAllRecipes(recipes []string, ingredients [][]string, supplies []string) []string {\n\tavailable := make(map[string]bool, len(supplies)+len(recipes))\n\tfor _, supply := range supplies {\n\t\tavailable[supply] = true\n\t}\n\tprepared := make([]bool, len(recipes))\n\tresult := make([]string, 0, len(recipes))\n\tfor changed := true; changed; {\n\t\tchanged = false\n\t\tfor index, recipe := range recipes {\n\t\t\tif prepared[index] {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tcanPrepare := true\n\t\t\tfor _, ingredient := range ingredients[index] {\n\t\t\t\tif !available[ingredient] {\n\t\t\t\t\tcanPrepare = false\n\t\t\t\t\tbreak\n\t\t\t\t}\n\t\t\t}\n\t\t\tif !canPrepare {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tprepared[index] = true\n\t\t\tavailable[recipe] = true\n\t\t\tresult = append(result, recipe)\n\t\t\tchanged = true\n\t\t}\n\t}\n\treturn result\n}',
        notes: [
          {
            match: 'available := make(map[string]bool, len(supplies)+len(recipes))',
            note: 'what we have: supplies + made recipes',
            tone: 'teal',
            role: 'setup',
            why: 'One set for both: a made recipe counts as an ingredient just like a supply.',
          },
          {
            match: 'for _, supply := range supplies {',
            note: 'every pantry item',
            tone: 'teal',
            role: 'loop',
            why: 'Tea leaves, milk and ice.',
          },
          {
            match: 'available[supply] = true',
            note: 'the pantry is available',
            tone: 'teal',
            role: 'store',
            why: 'The pantry never runs out.',
          },
          {
            match: 'prepared := make([]bool, len(recipes))',
            note: 'a made-yet tick per recipe',
            tone: 'green',
            role: 'setup',
            why: 'Ticked recipes are skipped in later passes.',
          },
          {
            match: 'result := make([]string, 0, len(recipes))',
            note: 'the menu',
            tone: 'pink',
            role: 'setup',
            why: 'Recipes go in the order they are made.',
          },
          {
            match: 'for changed := true; changed; {',
            note: 'keep going while a pass made something',
            tone: 'blue',
            role: 'loop',
            why: 'No arrows or counts: just reread the book until a pass makes nothing.',
          },
          {
            match: 'changed = false',
            note: 'a new pass: nothing made yet',
            tone: 'blue',
            role: 'update',
            why: 'Any recipe made below flips it back to true.',
          },
          {
            match: 'for index, recipe := range recipes {',
            note: 'read the book top to bottom',
            tone: 'orange',
            role: 'loop',
            why: 'Book order matters: boba is checked before chai, so it waits a pass.',
          },
          {
            match: 'if prepared[index] {',
            note: 'already made: skip',
            tone: 'green',
            role: 'guard',
            why: 'Each recipe is made at most once.',
          },
          {
            match: 'continue',
            note: 'next recipe',
            tone: 'green',
            role: 'guard',
            why: 'Skipping costs no ingredient looks.',
          },
          {
            match: 'canPrepare := true',
            note: 'ready until proven missing',
            tone: 'orange',
            role: 'setup',
            why: 'One missing ingredient is enough to say no.',
          },
          {
            match: 'for _, ingredient := range ingredients[index] {',
            note: 'look at each ingredient',
            tone: 'orange',
            role: 'loop',
            why: 'These looks add up: 17 in all, against Kahn’s 7 arrow ticks.',
          },
          {
            match: 'if !available[ingredient] {',
            note: 'missing one? stop looking',
            tone: 'red',
            role: 'lookup',
            why: 'In pass 1, boba fails on chai right away.',
          },
          {
            match: 'canPrepare = false',
            note: 'not ready',
            tone: 'red',
            role: 'update',
            why: 'This recipe waits for another pass.',
          },
          {
            match: 'break',
            note: 'stop at the first missing one',
            tone: 'red',
            role: 'guard',
            why: 'The rest of the list can’t change the answer.',
          },
          {
            match: 'if !canPrepare {',
            note: 'not ready this pass',
            tone: 'red',
            role: 'branch',
            why: 'Foam and whip wait for each other, so they fail every pass.',
          },
          {
            match: 'continue',
            note: 'try it again next pass',
            tone: 'red',
            role: 'guard',
            why: 'A later pass may have made what it lacks.',
          },
          {
            match: 'prepared[index] = true',
            note: 'make it…',
            tone: 'green',
            role: 'store',
            why: 'Tick it so later passes skip it.',
          },
          {
            match: 'available[recipe] = true',
            note: '…now it is an ingredient too',
            tone: 'teal',
            role: 'store',
            why: 'Making tea lets chai be made in the next pass.',
          },
          {
            match: 'result = append(result, recipe)',
            note: 'put it on the menu',
            tone: 'pink',
            role: 'push',
            why: 'tea, then chai, then boba.',
          },
          {
            match: 'changed = true',
            note: 'this pass made something: again',
            tone: 'blue',
            role: 'update',
            why: 'A new ingredient may unlock a recipe already passed over.',
          },
          {
            match: 'return result',
            note: 'a pass made nothing: done',
            tone: 'pink',
            role: 'result',
            why: 'Pass 4 made nothing, so [tea, chai, boba]; the cycle foam ↔ whip simply never gets made.',
          },
        ],
        cost: {
          time: 'up to R passes over the whole book → O(R·(R + I))',
          space: 'available set and made ticks → O(R + S)',
        },
      },
    },
  ],
};

export default spec;
