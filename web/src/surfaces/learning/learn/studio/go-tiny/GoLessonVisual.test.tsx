/**
 * @vitest-environment happy-dom
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { LessonBlock } from '@/content/lessons';
import { packCourses, packLessonById } from '@/plugins/authoringCatalog.testSupport';
import { GO_LESSON_VISUAL_TOPIC_IDS, GoLessonVisual } from './GoLessonVisual';

const ROWS = [
  ['Syntax', 'What it does'],
  ['`value := 42`', 'Infer the local variable type.'],
  ['`var total int`', 'Start from the useful zero value.'],
];

afterEach(cleanup);

describe('GoLessonVisual', () => {
  it('renders an accessible mental model and compact syntax cards without the table header', () => {
    const { container } = render(
      <GoLessonVisual
        lessonId="go-tiny-variables-zero-values"
        topicId="go-values-types"
        title="The Go variable shelf"
        rows={ROWS}
      />,
    );

    const root = container.querySelector('.go-lesson-visual');
    expect(root?.getAttribute('data-lesson')).toBe('go-tiny-variables-zero-values');
    expect(root?.getAttribute('data-topic')).toBe('go-values-types');
    expect(root?.getAttribute('data-visual-kind')).toBe('typed-value');
    expect(
      screen.getByRole('img', {
        name: /Visual model: The Go variable shelf/i,
      }),
    ).toBeTruthy();
    expect(container.querySelectorAll('.go-lesson-visual__syntax-card')).toHaveLength(2);
    expect(screen.getByText('value := 42')).toBeTruthy();
    expect(screen.queryByText('What it does')).toBeNull();
    expect(container.querySelector('.go-lesson-visual__pattern-count')?.textContent?.trim()).toBe(
      '2',
    );
    expect(container.querySelector('.go-lesson-visual__syntax')).toBeTruthy();
    expect(container.querySelector('.go-lesson-visual__model')).toBeTruthy();
  });

  it('defines a distinct visual model for every Micro Coding topic', () => {
    const kinds = new Set<string>();

    for (const topicId of GO_LESSON_VISUAL_TOPIC_IDS) {
      const { container, unmount } = render(
        <GoLessonVisual
          lessonId={`lesson-${topicId}`}
          topicId={topicId}
          title={topicId}
          rows={ROWS}
        />,
      );
      const root = container.querySelector('.go-lesson-visual');
      kinds.add(root?.getAttribute('data-visual-kind') ?? '');
      expect(
        screen.getByRole('img', { name: new RegExp(`Visual model: ${topicId}`) }),
      ).toBeTruthy();
      unmount();
    }

    expect(kinds.size).toBe(GO_LESSON_VISUAL_TOPIC_IDS.length);
  });

  it('highlights the semantic focus of a topic instead of an arbitrary lesson hash', () => {
    const first = render(
      <GoLessonVisual lessonId="a" topicId="go-arrays-slices" title="Arrays" rows={ROWS} />,
    );
    const firstFocus = first.container
      .querySelector('.go-lesson-visual')
      ?.getAttribute('data-focus-node');
    first.unmount();

    const second = render(
      <GoLessonVisual lessonId="b" topicId="go-arrays-slices" title="Slices" rows={ROWS} />,
    );
    const secondFocus = second.container
      .querySelector('.go-lesson-visual')
      ?.getAttribute('data-focus-node');

    expect(firstFocus).toBe('two');
    expect(secondFocus).toBe(firstFocus);
    expect(second.container.querySelectorAll('[data-active="true"]')).toHaveLength(1);
  });

  it('uses language-neutral mental models for Java and Python topic aliases', () => {
    const { container, rerender } = render(
      <GoLessonVisual
        lessonId="java-micro-bare-binary-tree"
        topicId="java-classes-references"
        title="Tree: the bare-bone node"
        rows={ROWS}
        languageLabel="Java"
      />,
    );

    expect(
      screen.getByRole('region', {
        name: 'Java concept visual for Tree: the bare-bone node',
      }),
    ).toBeTruthy();
    expect(container.textContent).toContain('an empty reference ends the chain');
    expect(container.textContent).not.toContain('nil');

    rerender(
      <GoLessonVisual
        lessonId="python-micro-list-basics"
        topicId="python-lists-grids"
        title="List basics"
        rows={ROWS}
        languageLabel="Python"
      />,
    );
    expect(container.textContent).toContain('An indexed container keeps ordered values');
    expect(container.textContent).not.toContain('A slice is');
  });

  it('renders one complete visual model for every authored Micro Coding lesson', () => {
    const course = packCourses.find((candidate) => candidate.id === 'golang-tiny');
    const entries = (course?.topics ?? []).flatMap((topic) =>
      topic.items
        .filter((item) => item.kind === 'reading')
        .map((item) => {
          const lesson = packLessonById.get(item.id);
          const syntaxTable = lesson?.blocks.find(
            (block): block is Extract<LessonBlock, { kind: 'table' }> =>
              block.kind === 'table' && block.rows[0]?.[0] === 'Go shape',
          );
          if (!lesson || !syntaxTable) throw new Error(`Missing visual source for ${item.id}`);
          return { lesson, rows: syntaxTable.rows.map((row) => [...row]), topicId: topic.id };
        }),
    );

    const { container } = render(
      <>
        {entries.map(({ lesson, rows, topicId }) => (
          <GoLessonVisual
            key={lesson.id}
            lessonId={lesson.id}
            topicId={topicId}
            title={lesson.title}
            rows={rows}
          />
        ))}
      </>,
    );

    expect(entries).toHaveLength(48);
    expect(container.querySelectorAll('.go-lesson-visual')).toHaveLength(entries.length);
    expect(container.querySelectorAll('svg[role="img"]')).toHaveLength(entries.length);

    for (const { lesson, rows, topicId } of entries) {
      const root = container.querySelector<HTMLElement>(`[data-lesson="${lesson.id}"]`);
      expect(root?.getAttribute('data-topic')).toBe(topicId);
      expect(root?.querySelectorAll('.go-lesson-visual__syntax-card')).toHaveLength(
        rows.length - 1,
      );
      const viewBox = root?.querySelector('svg[role="img"]')?.getAttribute('viewBox') ?? '';
      expect(viewBox).toMatch(/^0 [\d.]+ 380 [\d.]+$/);
      const [, top, width, height] = viewBox.split(/\s+/).map(Number);
      expect(width).toBe(380);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(height).toBeGreaterThan(40);
      expect(height).toBeLessThanOrEqual(160);
      for (const row of rows.slice(1)) {
        expect(root?.textContent).toContain(row[0]?.replaceAll('`', ''));
      }
    }

    const ids = Array.from(container.querySelectorAll<HTMLElement>('svg [id]'), (node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
