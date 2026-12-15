/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import type { LessonBlock } from '@/content/lessons';
import { LessonBookPages } from './LessonBookPages';

describe('LessonBookPages', () => {
  it('renders partitioned blocks on facing leaves', () => {
    const leftBlock: LessonBlock = { kind: 'prose', text: 'Lead.' };
    const rightBlock: LessonBlock = {
      kind: 'code',
      lang: 'go',
      code: 'func main() {}',
    };

    const { container } = render(
      <LessonBookPages
        titleId="lesson-title"
        leftId="lesson-left"
        rightId="lesson-right"
        leftLabel="Reference page"
        rightLabel="Practice page"
        left={[{ index: 0, block: leftBlock }]}
        right={[{ index: 1, block: rightBlock }]}
        renderBlock={({ block, index }) => (
          <div key={index} data-kind={block.kind} data-index={index} />
        )}
      />,
    );

    expect(container.querySelector('.lesson-article--pages')).toBeTruthy();
    expect(container.querySelector('.lesson-page--left [data-kind="prose"]')).toBeTruthy();
    expect(container.querySelector('.lesson-page--right [data-kind="code"]')).toBeTruthy();
    expect(container.querySelector('#lesson-left')?.getAttribute('data-book-page')).toBe('left');
    expect(container.querySelector('#lesson-right')?.getAttribute('data-book-page')).toBe('right');
    expect(container.querySelector('#lesson-left')?.getAttribute('aria-label')).toBe(
      'Reference page',
    );
    expect(container.querySelector('.lesson-page--left .lesson-hero')).toBeFalsy();
    expect(
      [...container.querySelectorAll<HTMLElement>('[data-index]')].map(
        (node) => node.dataset.index,
      ),
    ).toEqual(['0', '1']);
  });

  it('renders every right-leaf section inline, in order, with no tab chrome', () => {
    const right: Array<{ index: number; block: LessonBlock }> = [
      { index: 1, block: { kind: 'heading', level: 2, text: 'Practice' } },
      { index: 2, block: { kind: 'code', lang: 'go', code: 'package main' } },
      { index: 3, block: { kind: 'callout', tone: 'warn', title: 'Semantic trap', text: 'x' } },
      { index: 4, block: { kind: 'keyPoints', points: ['a'] } },
    ];

    const { container } = render(
      <LessonBookPages
        titleId="lesson-title"
        leftId="lesson-left"
        rightId="lesson-right"
        leftLabel="Reference page"
        rightLabel="Practice page"
        left={[{ index: 0, block: { kind: 'prose', text: 'Lead.' } }]}
        right={right}
        renderBlock={({ block, index }) => (
          <div key={index} data-kind={block.kind} data-index={index} />
        )}
      />,
    );

    expect(container.querySelector('[role="tablist"]')).toBeNull();
    expect(container.querySelector('[role="tabpanel"]')).toBeNull();
    expect(container.querySelector('.lesson-page--right [data-kind="callout"]')).toBeTruthy();
    expect(
      [...container.querySelectorAll<HTMLElement>('.lesson-page--right [data-index]')].map(
        (node) => node.dataset.index,
      ),
    ).toEqual(['1', '2', '3', '4']);
  });

  it('renders the right leaf flat when it has fewer than two sections', () => {
    const { container } = render(
      <LessonBookPages
        titleId="lesson-title"
        leftId="lesson-left"
        rightId="lesson-right"
        leftLabel="Reference page"
        rightLabel="Practice page"
        left={[{ index: 0, block: { kind: 'prose', text: 'Lead.' } }]}
        right={[{ index: 1, block: { kind: 'code', lang: 'go', code: 'x' } }]}
        renderBlock={({ block, index }) => (
          <div key={index} data-kind={block.kind} data-index={index} />
        )}
      />,
    );

    expect(container.querySelector('[role="tablist"]')).toBeNull();
    expect(container.querySelector('.lesson-page--right [data-kind="code"]')).toBeTruthy();
  });
});
