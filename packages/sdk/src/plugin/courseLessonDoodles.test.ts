import { describe, expect, it } from 'vitest';
import { courseLessonDoodles, type LessonFigure } from './courseLessonDoodles.js';
import type { PackLesson } from './packCurriculum.js';

function lesson(
  title: string,
  run: { expectedStdout?: string; stdin?: string; challenge?: string } = {},
): PackLesson {
  return {
    id: 'demo-lesson',
    title,
    contentVersion: '1',
    summary: 'Seed every source at distance zero and the ordinary FIFO loop finds the nearest one.',
    blocks: [
      {
        kind: 'code',
        id: 'lab',
        lang: 'go',
        code: 'package main\n\nfunc main() {}\n',
        run: { expectedStdout: '[0 1 1 0 1]\n', ...run },
      },
    ],
  };
}

const figure: LessonFigure = {
  definition: { keyword: 'multi-source BFS', examples: ['distance[source] = 0'] },
  anatomy: {
    caption: 'Seed every source, then run one FIFO loop.',
    lines: [
      { code: 'ListNode previous = null;', note: 'reversed prefix, empty at first' },
      { code: 'queue = append(queue, source)', note: 'all origins enter together' },
    ],
  },
  comic: {
    panels: [
      {
        speaker: 'a',
        mood: 'smug',
        bubble: 'Mark after popping.',
        code: 'seen[n] = true',
        output: 'twice',
      },
      {
        speaker: 'b',
        mood: 'happy',
        bubble: 'Mark before enqueueing.',
        code: 'seen[n] = true',
        output: 'once',
      },
    ],
  },
};

describe('courseLessonDoodles', () => {
  it('shortens long titles at a word boundary', () => {
    expect(
      courseLessonDoodles(lesson('Linked lists change by rewiring saved references'), figure).title,
    ).toBe('Linked lists change by rewiring saved…');
    expect(
      courseLessonDoodles(lesson('Single-source, level, and multi-source BFS'), figure).title,
    ).toBe('Single-source, level, and multi-source…');
  });

  it('keeps short titles and never leaves half a code span', () => {
    expect(
      courseLessonDoodles(lesson('Lower bounds by hand and via sort.Search'), figure).title,
    ).toBe('Lower bounds by hand and via sort.Search');
    expect(
      courseLessonDoodles(lesson('Lower bounds by hand and with `sort.Search` too'), figure).title,
    ).toBe('Lower bounds by hand and with…');
  });

  it('uses the full 29-char 3-line card budget on Anatomy cards instead of clipping at 20 chars', () => {
    const anatomy = courseLessonDoodles(lesson('Short'), figure).steps.find(
      (step) => step.id === 'anatomy',
    );
    expect(anatomy?.scene.kind).toBe('cards');
    if (anatomy?.scene.kind !== 'cards') return;
    expect(anatomy.scene.cards[0]?.lines).toEqual([
      'ListNode previous = null;',
      'reversed prefix, empty at',
      'first',
    ]);
    expect(anatomy.scene.cards[1]?.lines).toEqual([
      'queue = append(queue, source)',
      'all origins enter together',
    ]);
    const allLines = anatomy.scene.cards.flatMap((card) => card.lines);
    expect(allLines.every((line) => line.length <= 29)).toBe(true);
  });

  it('keeps Python lesson 13 Anatomy, Compare, and Predict cards untruncated and clearly labeled', () => {
    const branchesFigure: LessonFigure = {
      definition: {
        keyword: 'FIRST MATCH WINS',
        examples: ['if value < 0:', 'elif value == 0:', 'else:'],
      },
      anatomy: {
        caption: 'Each early return shrinks the world the next test has to consider.',
        lines: [
          {
            code: 'def classify(value: int) -> str:',
            note: 'one question in, one word out',
            tone: 'pink',
          },
          { code: '    if value < 0:', note: 'carve off one case first', tone: 'blue' },
        ],
      },
      comic: {
        panels: [
          {
            speaker: 'a',
            mood: 'smug',
            code: 'if value >= 0: return "positive"',
            output: "classify(3) -> 'positive'",
            bubble: 'Broadest net first — it caught 3 on the very first line!',
          },
          {
            speaker: 'b',
            mood: 'worried',
            code: 'classify(0)',
            output: "'positive'",
            bubble: 'My big net caught 0 too — the zero branch below is unreachable!',
          },
        ],
      },
    };
    const steps = courseLessonDoodles(
      lesson('Branch with ordered conditions', {
        expectedStdout: "['negative', 'zero', 'positive']\n",
        challenge: 'Add an even-positive category without making zero incorrectly match it.',
      }),
      branchesFigure,
    ).steps;

    const anatomy = steps.find((step) => step.id === 'anatomy');
    expect(anatomy?.scene.kind).toBe('cards');
    if (anatomy?.scene.kind === 'cards') {
      expect(anatomy.scene.cards[0]?.lines).toEqual([
        'def classify(value: int) ->',
        'str:',
        'one question in, one word out',
      ]);
      expect(anatomy.scene.cards[1]?.lines).toEqual(['if value < 0:', 'carve off one case first']);
    }

    const contrast = steps.find((step) => step.id === 'contrast');
    expect(contrast?.scene.kind).toBe('cards');
    if (contrast?.scene.kind === 'cards') {
      expect(contrast.scene.cards[0]?.lines).toEqual([
        'if value >= 0: return',
        '"positive"',
        "classify(3) -> 'positive'",
      ]);
      expect(contrast.scene.cards[1]?.lines).toEqual(['classify(0)', "'positive'"]);
    }

    const predict = steps.find((step) => step.id === 'predict');
    expect(predict?.scene.kind).toBe('cards');
    if (predict?.scene.kind === 'cards') {
      expect(predict.scene.cards[1]?.title).toBe('Baseline output');
      expect(predict.scene.cards[1]?.lines).toEqual(["['negative', 'zero',", "'positive']"]);
      expect(predict.scene.footer).toBe('Output of the unchanged baseline lab (before Try this).');
      expect(predict.body[0]).toMatch(/unchanged lab code/i);
      expect(predict.body[1]).toBe(
        '**Try this after the baseline:** Add an even-positive category without making zero incorrectly match it.',
      );
    }

    for (const step of steps) {
      if (step.scene.kind !== 'cards') continue;
      for (const card of step.scene.cards) {
        expect(card.lines.length).toBeLessThanOrEqual(3);
        expect(card.lines.every((line) => line.length <= 29)).toBe(true);
      }
    }
  });

  it('clips genuinely overflowing card prose at word boundaries within 29 characters', () => {
    const longFigure: LessonFigure = {
      ...figure,
      definition: {
        keyword:
          'VERY LONG CONCEPT KEYWORD THAT EXCEEDS THREE FULL LINES OF TWENTY NINE CHARACTERS EACH AND MUST CLIP',
        examples: ['short_example()'],
      },
      anatomy: {
        caption: figure.anatomy!.caption,
        lines: [
          {
            code: 'result = transform_every_single_element_in_place(items, multiplier, offset)',
            note: 'replaces each value in place across the entire sequence without allocating a second copy',
          },
          figure.anatomy!.lines[1]!,
        ],
      },
    };
    const steps = courseLessonDoodles(lesson('Overflow'), longFigure).steps;
    const concept = steps.find((step) => step.id === 'concept');
    const anatomy = steps.find((step) => step.id === 'anatomy');
    for (const step of [concept, anatomy]) {
      expect(step?.scene.kind).toBe('cards');
      if (step?.scene.kind !== 'cards') continue;
      for (const card of step.scene.cards) {
        expect(card.lines.length).toBeLessThanOrEqual(3);
        expect(card.lines.every((line) => line.length <= 29)).toBe(true);
      }
    }
    if (anatomy?.scene.kind === 'cards') {
      expect(anatomy.scene.cards[0]?.lines.at(-1)).toMatch(/…$/);
    }
  });

  it('shows complete 22-char baseline stdout without truncation and separates Try this prompts', () => {
    const predict = courseLessonDoodles(
      lesson('Append, alias, and copy lists deliberately', {
        expectedStdout: '3 [1, 2] [1, 2] [1, 2]\n',
        challenge: 'Put a nested list inside `base` and observe what a shallow copy still shares.',
      }),
      figure,
    ).steps.find((step) => step.id === 'predict');

    expect(predict?.body).toHaveLength(2);
    expect(predict?.body[0]).toMatch(/unchanged lab code/i);
    expect(predict?.body[0]).toMatch(/baseline output/i);
    expect(predict?.body[1]).toBe(
      '**Try this after the baseline:** Put a nested list inside `base` and observe what a shallow copy still shares.',
    );
    expect(predict?.scene.kind).toBe('cards');
    if (predict?.scene.kind !== 'cards') return;
    expect(predict.scene.cards.map((card) => card.title)).toEqual([
      'Baseline input',
      'Baseline output',
    ]);
    expect(predict.scene.cards[1]?.lines).toEqual(['3 [1, 2] [1, 2] [1, 2]']);
    expect(predict.scene.footer).toBe('Output of the unchanged baseline lab (before Try this).');
  });

  it('wraps longer single-line and two-line outputs across card lines within 29 characters', () => {
    const single = courseLessonDoodles(
      lesson('Counter multiset', {
        expectedStdout: "['a', 'b', 'c'] {'a': 2, 'b': 1} 3 [('c', 5), ('a', 4)]\n",
      }),
      figure,
    ).steps.find((step) => step.id === 'predict');
    expect(single?.scene.kind).toBe('cards');
    if (single?.scene.kind === 'cards') {
      const lines = single.scene.cards[1]?.lines ?? [];
      expect(lines.length).toBeLessThanOrEqual(3);
      expect(lines.every((line) => line.length <= 29)).toBe(true);
      expect(lines.join(' ')).toBe("['a', 'b', 'c'] {'a': 2, 'b': 1} 3 [('c', 5), ('a', 4)]");
      expect(single.scene.footer).toBe('Output of the unchanged baseline lab code.');
    }

    const twoLine = courseLessonDoodles(
      lesson('Groupby and accumulate', {
        expectedStdout: '[(2, 2), (5, 3), (1, 1), (8, 2)]\n[0, 2, 5, 6, 8]\n',
      }),
      figure,
    ).steps.find((step) => step.id === 'predict');
    expect(twoLine?.scene.kind).toBe('cards');
    if (twoLine?.scene.kind === 'cards') {
      const lines = twoLine.scene.cards[1]?.lines ?? [];
      expect(lines).toEqual(['[(2, 2), (5, 3), (1, 1),', '(8, 2)]', '[0, 2, 5, 6, 8]']);
      expect(lines.every((line) => line.length <= 29)).toBe(true);
    }
  });

  it('discloses omitted lines in the footer when baseline output exceeds three lines', () => {
    const multi = courseLessonDoodles(
      lesson('Recursive memo', {
        expectedStdout: '1\n1\n8\n34\n',
        challenge: 'Allow jumps of one, two, or three steps.',
      }),
      figure,
    ).steps.find((step) => step.id === 'predict');
    expect(multi?.scene.kind).toBe('cards');
    if (multi?.scene.kind !== 'cards') return;
    expect(multi.scene.cards[1]?.lines).toEqual(['1', '1', '8']);
    expect(multi.scene.footer).toBe('Baseline lab prints 4 lines — run the lab to see all.');
    expect((multi.scene.footer ?? '').length).toBeLessThanOrEqual(60);

    const wideThreeLine = courseLessonDoodles(
      lesson('Flood fill', {
        expectedStdout: '5\n[[0 0 0 0] [0 0 0 0] [1 0 0 0]]\n0\n',
      }),
      figure,
    ).steps.find((step) => step.id === 'predict');
    expect(wideThreeLine?.scene.kind).toBe('cards');
    if (wideThreeLine?.scene.kind !== 'cards') return;
    expect(wideThreeLine.scene.cards[1]?.lines).toEqual(['5', '[[0 0 0 0] [0 0 0 0] [1 0 0…', '0']);
    expect(wideThreeLine.scene.footer).toBe(
      'Baseline output trimmed to fit — run the lab to see all.',
    );
  });
});
