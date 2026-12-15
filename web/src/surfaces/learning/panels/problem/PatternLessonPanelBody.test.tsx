/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getLesson } from '@/content/lessons';
import { allPatternLessons } from '@/content/patternLessons';
import { getPatternCard, patternsForTags } from '@/content/patterns';
import { preferredVariantIndex } from '@/domain/learn/codeVariants';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import { runnerSnippetSupported } from '@/lib/run/runnerSnippetSupport';
import { RUNNER_SNIPPET_SUPPORT } from '@/lib/run/runnerVariantSupport.generated';
import { setProgrammingLanguage } from '@/store/user-prefs';
import { PatternLessonPanelBody } from './PatternLessonPanelBody';

const mocks = vi.hoisted(() => ({
  openPatternLesson: vi.fn(),
  useCanvasActionsOptional: vi.fn(),
}));

vi.mock('@/surfaces/collaboration/canvas', async () => {
  const actual = await vi.importActual<typeof import('@/surfaces/collaboration/canvas')>(
    '@/surfaces/collaboration/canvas',
  );
  return {
    ...actual,
    useCanvasActionsOptional: mocks.useCanvasActionsOptional,
  };
});

vi.mock('@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet', () => ({
  TypeAlongSnippet: ({ code, itemId, lang }: { code: string; itemId: string; lang: string }) => (
    <pre data-item-id={itemId} data-lang={lang}>
      {code}
    </pre>
  ),
}));

function renderLesson(
  patternId: string,
  props: { variant?: 'full' | 'inline'; embedded?: boolean } = {},
) {
  mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });
  return render(<PatternLessonPanelBody patternId={patternId} {...props} />);
}

beforeEach(() => {
  setProgrammingLanguage(DEFAULT_PROGRAMMING_LANGUAGE);
});

afterEach(() => {
  cleanup();
  mocks.openPatternLesson.mockClear();
});

describe('PatternLessonPanelBody', () => {
  it('renders every pattern as one concise summary and one sample-code canvas', async () => {
    for (const lesson of allPatternLessons()) {
      const view = renderLesson(lesson.id);
      const implementation =
        lesson.implementations[
          preferredVariantIndex(lesson.implementations, DEFAULT_PROGRAMMING_LANGUAGE)
        ];
      const design = lesson.designs[0];

      expect(implementation).toBeDefined();
      expect(design).toBeDefined();
      if (!implementation || !design) continue;

      expect(screen.getByRole('heading', { level: 2, name: lesson.title })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Open memory scene for/i })).toBeTruthy();
      expect(
        view.container.querySelector('.pattern-guide.ws-scroll')?.getAttribute('data-pattern-id'),
      ).toBe(lesson.id);
      expect(view.container.querySelectorAll('.pattern-focus__summary')).toHaveLength(1);
      expect(view.container.querySelectorAll('.pattern-focus__code')).toHaveLength(1);
      expect(view.container.querySelector('.pattern-focus__flow')).toBeNull();
      expect(view.container.querySelector('[data-testid="pattern-flow"]')).toBeNull();
      await waitFor(() => {
        expect(view.container.querySelector('.pattern-focus__code-frame pre')?.textContent).toBe(
          implementation.code,
        );
      });
      expect(view.container.querySelectorAll('.pattern-guide__path')).toHaveLength(0);
      expect(view.container.querySelectorAll('.pattern-guide__section')).toHaveLength(0);
      expect(view.container.querySelectorAll('.pattern-guide__insight')).toHaveLength(0);
      expect(view.container.querySelectorAll('.pattern-guide__resource')).toHaveLength(0);
      expect(view.container.querySelectorAll('details')).toHaveLength(0);
      expect(getPatternCard(lesson.id)?.id).toBe(lesson.id);
      expect(patternsForTags([lesson.id]).map((card) => card.id)).toEqual([lesson.id]);

      view.unmount();
    }
  });

  it('moves through the pattern library without leaving the canvas', () => {
    const lessons = allPatternLessons();
    const first = lessons[0];
    const next = lessons[1];
    expect(first).toBeDefined();
    expect(next).toBeDefined();
    if (!first || !next) return;

    renderLesson(first.id);
    fireEvent.click(screen.getByRole('button', { name: `Next pattern: ${next.title}` }));

    expect(mocks.openPatternLesson).toHaveBeenCalledWith(next.id);
  });

  it('returns to the problem from the playbook', () => {
    const lesson = allPatternLessons()[0];
    expect(lesson).toBeDefined();
    if (!lesson) return;

    renderLesson(lesson.id);
    fireEvent.click(screen.getByRole('button', { name: 'Back to problem' }));

    expect(mocks.openPatternLesson).toHaveBeenCalledWith(null);
  });

  it('embeds without back chrome and pages via onPatternChange', () => {
    const lessons = allPatternLessons();
    const first = lessons[0];
    const next = lessons[1];
    expect(first).toBeDefined();
    expect(next).toBeDefined();
    if (!first || !next) return;

    const onPatternChange = vi.fn();
    mocks.useCanvasActionsOptional.mockReturnValue({ openPatternLesson: mocks.openPatternLesson });
    render(
      <PatternLessonPanelBody patternId={first.id} embedded onPatternChange={onPatternChange} />,
    );

    expect(screen.queryByRole('button', { name: 'Back to problem' })).toBeNull();
    expect(screen.getByRole('button', { name: /Open memory scene for/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: `Next pattern: ${next.title}` }));
    expect(onPatternChange).toHaveBeenCalledWith(next.id);
    expect(mocks.openPatternLesson).not.toHaveBeenCalled();
  });

  it('renders an inline variant without toolbar, pager, or back chrome', () => {
    const lesson = allPatternLessons()[0];
    expect(lesson).toBeDefined();
    if (!lesson) return;

    const view = renderLesson(lesson.id, { variant: 'inline' });
    const root = view.container.querySelector('.pattern-focus--inline');

    expect(root?.getAttribute('data-pattern-id')).toBe(lesson.id);
    expect(root?.getAttribute('data-variant')).toBe('inline');
    expect(view.container.querySelector('.pattern-focus__toolbar')).toBeNull();
    expect(view.container.querySelector('.pattern-guide__pager')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back to problem' })).toBeNull();
    expect(screen.getByRole('button', { name: /Open memory scene for/i })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: lesson.title })).toBeTruthy();
    expect(view.container.querySelector('.pattern-focus__flow')).toBeNull();
    expect(view.container.querySelectorAll('.pattern-focus__summary')).toHaveLength(1);
    expect(view.container.querySelectorAll('.pattern-focus__code')).toHaveLength(1);
    expect(screen.getByText(/This sample illustrates the pattern/)).toBeTruthy();
  });
});

/**
 * Rebuild the runner-certification key exactly the way the lesson surface does
 * (`lesson-<lessonId>-<blockId|blockIndex>`; see LessonSurface.tsx), off the live
 * lesson registry, so this pin follows a re-key of the generated table instead of
 * freezing a literal that would rot beside it.
 */
function certifiedLabSnippet(patternId: string) {
  const lesson = getLesson(`pattern-${patternId}`);
  if (!lesson) return null;
  const blockIndex = lesson.blocks.findIndex((block) => block.kind === 'code');
  const block = lesson.blocks[blockIndex];
  if (!block || block.kind !== 'code') return null;
  return {
    itemId: `lesson-${lesson.id}-${block.id?.trim() || blockIndex}`,
    code: block.code,
    language: block.lang,
  };
}

describe('pattern sample-code runner certification', () => {
  it('certifies every pattern lab under the registry key the runner table is keyed on', async () => {
    const lessons = allPatternLessons();
    expect(lessons.length).toBeGreaterThan(0);

    for (const lesson of lessons) {
      const lab = certifiedLabSnippet(lesson.id);
      expect(lab, `no Algorithm Patterns lab lesson for "${lesson.id}"`).not.toBeNull();
      if (!lab) continue;

      expect(RUNNER_SNIPPET_SUPPORT, lab.itemId).toHaveProperty(lab.itemId);
      await expect(runnerSnippetSupported(lab), lab.itemId).resolves.toBe(true);
    }
  });

  it('never claims a runner key the source this panel renders cannot back', async () => {
    for (const lesson of allPatternLessons()) {
      const view = renderLesson(lesson.id);
      await waitFor(() => {
        expect(view.container.querySelector('.pattern-focus__code-frame pre')).toBeTruthy();
      });
      const snippet = view.container.querySelector('.pattern-focus__code-frame pre');
      const itemId = snippet?.getAttribute('data-item-id') ?? '';
      const language = snippet?.getAttribute('data-lang') ?? '';
      const code = snippet?.textContent ?? '';

      expect(code).toBeTruthy();
      // The key stays derived from the lesson, whatever shape the surface gives it.
      expect(itemId).toContain(lesson.id);

      // Certification is source-bound: a key the table holds but the rendered
      // source cannot satisfy is a silent lie. Re-prefixing this id to the
      // lesson-surface key while still rendering the illustrative
      // `implementations` snippet would produce exactly that, so the launcher
      // must either resolve or make no claim at all.
      const resolved = await runnerSnippetSupported({ itemId, code, language });
      const claimsKey = Object.prototype.hasOwnProperty.call(RUNNER_SNIPPET_SUPPORT, itemId);
      expect(resolved || !claimsKey).toBe(true);

      view.unmount();
    }
  });
});
