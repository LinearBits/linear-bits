import { describe, expect, it } from 'vitest';
import { courseLessonDoodles, type LessonFigure } from './courseLessonDoodles.js';
import type { PackLesson } from './packCurriculum.js';

function lesson(title: string): PackLesson {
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
        run: { expectedStdout: '[0 1 1 0 1]\n' },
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

  it('cuts notes at word boundaries and code by characters within 20 characters', () => {
    const anatomy = courseLessonDoodles(lesson('Short'), figure).steps.find(
      (step) => step.id === 'anatomy',
    );
    const lines =
      anatomy?.scene.kind === 'cards' ? anatomy.scene.cards.flatMap((card) => card.lines) : [];
    expect(lines).toContain('reversed prefix…');
    expect(lines).toContain('ListNode previous =…');
    expect(lines.every((line) => line.length <= 20)).toBe(true);
  });
});
