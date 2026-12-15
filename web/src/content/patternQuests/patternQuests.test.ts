import { describe, expect, it } from 'vitest';
import { patternQuestFromCheckpoint } from './fromApi';
import { highlightPrompt } from './highlight';
import { comboIconKeys, patternQuestIcon } from './icons';
import {
  allPatternQuests,
  patternQuestDecisionCue,
  patternQuestExample,
  patternQuestExampleCount,
  toCheckpointDef,
} from './index';
import { PATTERN_ICON_KEYS, PATTERN_QUEST_TOPIC_IDS } from './types';
import { validatePatternQuest } from './validate';

describe('pattern quest banks', () => {
  it('covers every DSA topic exactly once', () => {
    const quests = allPatternQuests();
    expect(quests).toHaveLength(PATTERN_QUEST_TOPIC_IDS.length);
    expect(new Set(quests.map((q) => q.topicId))).toEqual(new Set(PATTERN_QUEST_TOPIC_IDS));
  });

  it('authors a decision cue, counter-signal, and complexity target for every Pattern Quest topic', () => {
    for (const topicId of PATTERN_QUEST_TOPIC_IDS) {
      const cue = patternQuestDecisionCue(topicId);
      expect(cue, topicId).toBeDefined();
      expect(cue?.signal.trim().length, `${topicId} signal`).toBeGreaterThan(20);
      expect(cue?.counterSignal.trim().length, `${topicId} counterSignal`).toBeGreaterThan(20);
      expect(cue?.targetComplexity, `${topicId} targetComplexity`).toMatch(/O\(/);
    }
  });

  it('validates each bank (48 questions, one correct, highlights, combos)', () => {
    for (const quest of allPatternQuests()) {
      expect(quest.questions).toHaveLength(48);
      expect(quest.questions.map((question) => question.id)).toEqual(
        Array.from(
          { length: 48 },
          (_, index) => `${quest.topicId}-pq-${String(index + 1).padStart(2, '0')}`,
        ),
      );
      expect(quest.passPct).toBe(100);
      expect(quest.drawCount).toBe(10);
      expect(quest.questKind).toBe('pattern');
      expect(validatePatternQuest(quest)).toEqual([]);
      for (const question of quest.questions) {
        expect(question.explain.trim().length, question.id).toBeGreaterThanOrEqual(25);
      }
    }
  });

  it('maps to checkpoint defs with questKind', () => {
    const cp = toCheckpointDef(allPatternQuests()[0]!);
    expect(cp.questKind).toBe('pattern');
    expect(cp.questions.length).toBe(48);
  });

  it('provides a compact input and output example for every authored question shape', () => {
    for (const quest of allPatternQuests()) {
      expect(patternQuestExampleCount(quest.topicId)).toBe(16);
      for (const question of quest.questions) {
        const example = patternQuestExample(quest.topicId, question);
        expect(example.input.trim().length).toBeGreaterThan(0);
        expect(example.output.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('writes a distinct scenario for every Stacks and Queues question', () => {
    const quest = allPatternQuests().find((entry) => entry.topicId === 'stacks-queues')!;
    const prompts = quest.questions.map((question) =>
      question.prompt.replace(/^(Interview cue: |Pattern check: )/, ''),
    );
    expect(new Set(prompts).size).toBe(quest.questions.length);
    for (const question of quest.questions) {
      for (const highlight of question.highlights) {
        expect(question.prompt.toLowerCase(), question.id).toContain(highlight.toLowerCase());
      }
      expect(new Set(question.choices.map((choice) => choice.label)).size, question.id).toBe(4);
      expect(
        question.choices.filter((choice) => choice.correct),
        question.id,
      ).toHaveLength(1);
    }
  });

  it('shows a rectangular BFS grid whose shortest route matches the example answer', () => {
    const quest = allPatternQuests().find((entry) => entry.topicId === 'stacks-queues')!;
    const example = patternQuestExample('stacks-queues', quest.questions[5]!);
    const rows = example.input.split(' / ').map((row) => row.split(' '));
    expect(new Set(rows.map((row) => row.length)).size).toBe(1);
    const queue: Array<[number, number, number]> = [[0, 0, 0]];
    const seen = new Set(['0,0']);
    let shortest = -1;
    for (let index = 0; index < queue.length; index += 1) {
      const [row, col, distance] = queue[index]!;
      if (rows[row]?.[col] === 'E') {
        shortest = distance;
        break;
      }
      for (const [dr, dc] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nextRow = row + dr;
        const nextCol = col + dc;
        const key = `${nextRow},${nextCol}`;
        const cell = rows[nextRow]?.[nextCol];
        if (cell && cell !== '#' && !seen.has(key)) {
          seen.add(key);
          queue.push([nextRow, nextCol, distance + 1]);
        }
      }
    }
    expect(shortest).toBeGreaterThanOrEqual(0);
    expect(example.output).toBe(`${shortest} steps`);
  });
});

describe('highlightPrompt', () => {
  it('wraps cue words in mark nodes', () => {
    const nodes = highlightPrompt('A grid of islands', ['grid', 'islands']);
    expect(Array.isArray(nodes)).toBe(true);
    const marks = (
      nodes as Array<{ type?: { name?: string }; props?: { children?: string } }>
    ).filter((n) => typeof n === 'object' && n !== null && 'props' in n);
    expect(marks.length).toBeGreaterThanOrEqual(2);
  });

  it('returns plain string when nothing matches', () => {
    expect(highlightPrompt('hello world', ['zzz'])).toBe('hello world');
  });
});

describe('comboIconKeys', () => {
  it('splits combo labels into two glyph keys', () => {
    expect(comboIconKeys('BFS + bitmask')).toEqual(['bfs', 'bitmask']);
  });
});

describe('PATTERN_ICON_KEYS', () => {
  const checkpointWithIcon = (icon: string) => ({
    id: 'graphs-pattern-quest',
    courseId: 'graphs',
    title: 'Graphs Pattern Quest',
    passPct: 100,
    contentVersion: '1',
    questKind: 'pattern' as const,
    questions: [1, 2].map((n) => ({
      id: `q${n}`,
      prompt: 'Prompt',
      highlights: [],
      choices: [
        { id: `q${n}-a`, label: 'Right', icon },
        { id: `q${n}-b`, label: 'Wrong', icon: 'combo' },
      ],
    })),
  });

  it('names every glyph the icon map draws, so API icons round-trip without the combo fallback', () => {
    for (const key of PATTERN_ICON_KEYS) {
      expect(patternQuestIcon(key), key).toBeDefined();
      expect(
        patternQuestFromCheckpoint(checkpointWithIcon(key))?.questions[0]?.choices[0]?.icon,
      ).toBe(key);
    }
    expect(
      patternQuestFromCheckpoint(checkpointWithIcon('not-a-glyph'))?.questions[0]?.choices[0]?.icon,
    ).toBe('combo');
  });
});

describe('patternQuestFromCheckpoint', () => {
  // What GET /api/content/checkpoints/{id} serves: the answer key and the
  // explanations are withheld from every viewer; choices carry opaque ids.
  const served = () => ({
    id: 'graphs-pattern-quest',
    courseId: 'graphs',
    title: 'Graphs Pattern Quest',
    summary: 'test',
    passPct: 100,
    drawCount: 10,
    contentVersion: '1+ids2+shapes1',
    questKind: 'pattern',
    questions: [
      {
        id: 'q1',
        prompt: 'Shortest path on a grid',
        highlights: ['shortest', 'grid'],
        sortOrder: 0,
        choices: [
          { id: '9f2c11aa00b1c3d4', label: 'BFS', icon: 'bfs', sortOrder: 0 },
          { id: '01ab77cd45ef9900', label: 'DFS', icon: 'dfs', sortOrder: 1 },
        ],
      },
      {
        id: 'q2',
        prompt: 'Topo order',
        highlights: ['order'],
        sortOrder: 1,
        choices: [
          { id: '77aa00bb11cc22dd', label: 'Topo', icon: 'topo', sortOrder: 0 },
          { id: 'ee33ff4455667788', label: 'Dijkstra', icon: 'dijkstra', sortOrder: 1 },
        ],
      },
    ],
  });

  it('maps the served payload, which names no correct choice, into a PatternQuestDef', () => {
    const quest = patternQuestFromCheckpoint(served());
    expect(quest?.topicId).toBe('graphs');
    expect(quest?.contentVersion).toBe('1+ids2+shapes1');
    expect(quest?.questions.map((question) => question.id)).toEqual(['q1', 'q2']);
    expect(quest?.questions[0]?.highlights).toEqual(['shortest', 'grid']);
    expect(quest?.questions[0]?.choices).toEqual([
      { id: '9f2c11aa00b1c3d4', label: 'BFS', icon: 'bfs' },
      { id: '01ab77cd45ef9900', label: 'DFS', icon: 'dfs' },
    ]);
    expect(quest?.questions[0]?.explain).toBe('');
  });

  it('never trusts an answer key or explanation that arrives in the list payload', () => {
    const payload = served();
    const leaked = {
      ...payload,
      questions: payload.questions.map((question) => ({
        ...question,
        explain: 'leaked',
        choices: question.choices.map((choice, index) => ({ ...choice, isCorrect: index === 0 })),
      })),
    };
    const quest = patternQuestFromCheckpoint(leaked);
    for (const question of quest!.questions) {
      expect(question.explain).toBe('');
      for (const choice of question.choices) expect(choice).not.toHaveProperty('correct');
    }
  });

  it('rejects payloads that cannot be played or answered', () => {
    const base = served();
    const withQuestions = (questions: unknown) =>
      patternQuestFromCheckpoint({ ...base, questions } as Parameters<
        typeof patternQuestFromCheckpoint
      >[0]);
    const [q1, q2] = base.questions as [
      (typeof base.questions)[number],
      (typeof base.questions)[number],
    ];

    expect(withQuestions([q1])).toBeNull();
    expect(withQuestions([])).toBeNull();
    expect(withQuestions(undefined)).toBeNull();
    expect(withQuestions([q1, { ...q2, choices: [q2.choices[0]] }])).toBeNull();
    expect(withQuestions([q1, { ...q2, id: '' }])).toBeNull();
    expect(withQuestions([q1, { ...q2, id: 'q1' }])).toBeNull();
    expect(withQuestions([q1, { ...q2, prompt: '  ' }])).toBeNull();
    // A choice with no id cannot be sent back to be checked.
    expect(
      withQuestions([q1, { ...q2, choices: [{ label: 'Topo' }, { label: 'Dijkstra' }] }]),
    ).toBeNull();
    expect(
      withQuestions([
        q1,
        { ...q2, choices: q2.choices.map((choice) => ({ ...choice, id: 'same' })) },
      ]),
    ).toBeNull();
    expect(
      withQuestions([q1, { ...q2, choices: [q2.choices[0], { ...q2.choices[1], label: '' }] }]),
    ).toBeNull();
    expect(patternQuestFromCheckpoint({ ...base, contentVersion: '' })).toBeNull();
    expect(patternQuestFromCheckpoint({ ...base, questKind: 'checkpoint' })).toBeNull();
    expect(patternQuestFromCheckpoint({ ...base, id: 'graphs-checkpoint' })).toBeNull();
  });
});
