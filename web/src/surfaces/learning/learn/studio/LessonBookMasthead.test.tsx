/**
 * @vitest-environment happy-dom
 */
import type { ComponentType } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  registerSurfaceSlots,
  type DataStructureCabinGalleryButtonSlotProps,
} from '@/components/shared/surfaceSlotRegistry';
import { DataStructureCabinGalleryButton } from '@/surfaces/learning/learn/memory-scenes/DataStructureCabinGallery';
import { LessonBookMasthead } from './LessonBookMasthead';

const openDojo = vi.hoisted(() => vi.fn());
// The masthead's memory-room button now follows the problem's own access, so an
// open item would fetch its room on render. These tests are not about rooms —
// hold the payload idle, which is the state they were written against.
// The masthead carries the orbit trigger, whose first read is a network call
// this harness forbids. These tests are about the masthead, not reactions.
vi.mock('@/surfaces/learning/learn/orbit/OrbitButton', () => ({
  OrbitButton: () => null,
}));

vi.mock('@/surfaces/learning/learn/studio/chrome/ProblemPager', () => ({
  ProblemPager: () => <nav aria-label="Lesson pagination">1 / 40</nav>,
  ProblemPagerKeys: () => null,
  resolveStudioPagerNeighbors: () => null,
  useProblemPagerNavigation: () => ({ navigate: () => false }),
}));
vi.mock('@/hooks/useProblemPager', () => ({
  resolveStudioPagerNeighbors: () => null,
  useProblemPagerNavigation: () => ({ navigate: () => false }),
}));

vi.mock('./StudioItemCrumb', () => ({
  StudioItemCrumb: ({ itemId }: { itemId: string }) => (
    <nav aria-label="Breadcrumb" data-item-id={itemId}>
      Algorithms › Dynamic Programming › 1-D tables
    </nav>
  ),
}));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: () => true,
}));

vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/premiumFeatures')>();
  return {
    ...actual,
    usePremiumFeature: (feature: Parameters<typeof actual.usePremiumFeature>[0]) => ({
      ...actual.usePremiumFeature(feature),
      ...(feature === 'games' ? { allowed: true, resolved: true } : {}),
    }),
  };
});

vi.mock('@/store/dojo/dojoDialogStore', () => ({
  openDojo: (...args: unknown[]) => openDojo(...args),
}));

describe('LessonBookMasthead', () => {
  beforeAll(() => {
    registerSurfaceSlots({
      DataStructureCabinGalleryButton:
        DataStructureCabinGalleryButton as ComponentType<DataStructureCabinGalleryButtonSlotProps>,
    });
  });

  afterEach(() => {
    cleanup();
    registerSurfaceSlots({ ProblemMemoryRoomButton: null });
  });

  it('renders a compact two-leaf masthead with scaled typography hooks', () => {
    const { container } = render(
      <LessonBookMasthead
        itemId="dp-1d-tables"
        titleId="lesson-title"
        title="Filling a 1-D table"
        summary="When one index of state is enough."
        isMicroCodingLesson={false}
        done={false}
        onToggleComplete={vi.fn()}
      />,
    );

    expect(container.querySelector('.lesson-topbar--book-masthead')).toBeTruthy();
    expect(container.querySelector('.lesson-breadcrumb')).toBeNull();
    expect(
      screen.getByRole('navigation', { name: 'Breadcrumb' }).getAttribute('data-item-id'),
    ).toBe('dp-1d-tables');
    expect(container.querySelector('.lesson-book-masthead__title')?.textContent).toBe(
      'Filling a 1-D table',
    );
    expect(container.querySelector('[data-testid="lesson-mark"]')).toBeTruthy();
    expect(container.querySelector('.lesson-book-masthead__summary')?.textContent).toBe(
      'When one index of state is enough.',
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Filling a 1-D table' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Read' })).toBeTruthy();
    expect(
      screen.getByLabelText('Lesson pagination').closest('.lesson-book-masthead__binding'),
    ).toBeTruthy();
  });

  it('shows Micro Coding context, reading controls, progress, and completion state', () => {
    const onToggleComplete = vi.fn();
    const { container, rerender } = render(
      <LessonBookMasthead
        itemId="go-values-types-zero-values"
        titleId="micro-lesson-title"
        title="Variables and zero values"
        summary="Declare values with a predictable starting state."
        topicTitle="Values & types"
        microLanguage="Go"
        minutes={6}
        position={{ current: 12, total: 40 }}
        isMicroCodingLesson
        done={false}
        onToggleComplete={onToggleComplete}
      />,
    );

    expect(screen.getByText('Micro Coding')).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
    expect(container.querySelector('.lesson-book-masthead__language')?.textContent).toBe('Go');
    expect(container.querySelector('.lesson-book-masthead__eyebrow svg')).toBeTruthy();
    expect(screen.getByText('Values & types')).toBeTruthy();
    expect(screen.getByLabelText('Lesson 12 of 40')).toBeTruthy();
    expect(container.querySelector('.lesson-book-masthead__position-current')?.textContent).toBe(
      '12',
    );
    expect(container.querySelector('.lesson-book-masthead__position-total')?.textContent).toBe(
      '40',
    );
    expect(screen.getByText('6 min')).toBeTruthy();
    expect(container.querySelector('.lesson-book-masthead__folio')).toBeTruthy();
    expect(container.querySelector('.lesson-book-masthead__runtime')).toBeTruthy();

    const progress = screen.getByRole('progressbar', { name: 'Go course position' });
    expect(progress.getAttribute('aria-valuemin')).toBe('1');
    expect(progress.getAttribute('aria-valuemax')).toBe('40');
    expect(progress.getAttribute('aria-valuenow')).toBe('12');
    expect(progress.getAttribute('aria-valuetext')).toBe('Lesson 12 of 40 in course');
    expect(progress.querySelector('span')?.style.width).toBe('30%');

    const appearance = screen.getByRole('button', { name: 'Book appearance' });
    expect(appearance.getAttribute('aria-haspopup')).toBe('dialog');
    expect(appearance.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(appearance);
    expect(appearance.getAttribute('aria-expanded')).toBe('true');

    const completion = screen.getByRole('button', { name: 'Read' });
    expect(completion.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(completion);
    expect(onToggleComplete).toHaveBeenCalledOnce();

    rerender(
      <LessonBookMasthead
        itemId="go-values-types-zero-values"
        titleId="micro-lesson-title"
        title="Variables and zero values"
        summary="Declare values with a predictable starting state."
        topicTitle="Values & types"
        microLanguage="Go"
        minutes={6}
        position={{ current: 12, total: 40 }}
        isMicroCodingLesson
        done
        onToggleComplete={onToggleComplete}
      />,
    );

    expect(screen.getByRole('button', { name: 'Read' }).getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('.lesson-topbar__complete--done')).toBeTruthy();
  });

  it('shows a Dojo button when the course lesson id maps to a live game', () => {
    openDojo.mockClear();
    render(
      <LessonBookMasthead
        itemId="pattern-two-pointers"
        titleId="lesson-title"
        title="Two pointers"
        summary="Walk the array from both ends."
        isMicroCodingLesson={false}
        done={false}
        onToggleComplete={vi.fn()}
      />,
    );

    const button = screen.getByRole('button', { name: 'Open Pincer' });
    fireEvent.click(button);
    expect(openDojo).toHaveBeenCalledWith({ gameId: 'two-pointers' }, expect.anything());
  });

  it('opens the mapped Cabin scene from a designated Data Structures lesson', async () => {
    render(
      <LessonBookMasthead
        itemId="arrays-two-pointer-sorted"
        titleId="lesson-title"
        title="Two pointers on sorted data"
        summary="Shrink the search interval."
        isMicroCodingLesson={false}
        done={false}
        onToggleComplete={vi.fn()}
      />,
    );

    const button = await screen.findByRole('button', { name: 'Open memory scene for Array' });
    fireEvent.click(button);
    expect(screen.getByRole('dialog', { name: 'Six Bays, One Reach' })).toBeTruthy();
  });

  it('opens the Binary Search Tree Cabin scene and omits ProblemMemoryRoomButton on trees-recursion-subtree', async () => {
    registerSurfaceSlots({
      ProblemMemoryRoomButton: ({ itemId }) => (
        <button type="button" tabIndex={0} data-testid="memory-room-slot">
          {itemId}
        </button>
      ),
    });

    render(
      <LessonBookMasthead
        itemId="trees-recursion-subtree"
        titleId="lesson-title"
        title="Recursion on trees: a subtree is a smaller tree"
        summary="Many tree questions reduce naturally to answers from child subtrees."
        isMicroCodingLesson={false}
        done={false}
        onToggleComplete={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('memory-room-slot')).toBeNull();
    const button = await screen.findByRole('button', {
      name: 'Open memory scene for Binary Search Tree',
    });
    fireEvent.click(button);
    expect(screen.getByRole('dialog', { name: 'Every Branch Chooses a Side' })).toBeTruthy();
  });

  it('hides the Dojo button when the lesson id is unmapped', () => {
    render(
      <LessonBookMasthead
        itemId="dp-1d-tables"
        titleId="lesson-title"
        title="Filling a 1-D table"
        summary="When one index of state is enough."
        isMicroCodingLesson={false}
        done={false}
        onToggleComplete={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: 'Open Pincer' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Open memory scene/ })).toBeNull();
  });
});
