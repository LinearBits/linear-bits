/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ApiContentCourse } from '@linearbits/shared/api/types';

const virtualizerState = vi.hoisted(() => ({ count: 0 }));

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number }) => {
    virtualizerState.count = options.count;
    return {
      getTotalSize: () => options.count * 30,
      getVirtualItems: () =>
        Array.from({ length: Math.min(options.count, 12) }, (_, index) => ({
          index,
          key: `row-${index}`,
          start: index * 30,
        })),
      measureElement: vi.fn(),
    };
  },
}));

import { ContentCatalogTree, flattenVisibleCatalogRows } from './ContentCatalogTree';

function courseWithItems(count: number): ApiContentCourse {
  return {
    id: 'course-a',
    title: 'Course A',
    group: 'curated',
    family: 'Algorithms',
    sortOrder: 0,
    problemCount: count,
    topics: [
      {
        id: 'topic-a',
        title: 'Topic A',
        sortOrder: 0,
        items: Array.from({ length: count }, (_, index) => ({
          id: `item-${index}`,
          courseId: 'course-a',
          topicId: 'topic-a',
          kind: 'problem',
          title: `Item ${index}`,
          summary: '',
          prereqs: [],
          sortOrder: index,
          published: true,
        })),
      },
    ],
  };
}

describe('ContentCatalogTree virtualization', () => {
  it('flattens only expanded catalog branches', () => {
    const course = courseWithItems(3);
    expect(flattenVisibleCatalogRows([course], {})).toHaveLength(1);
    expect(flattenVisibleCatalogRows([course], { 'course-a': true })).toHaveLength(2);
    expect(flattenVisibleCatalogRows([course], { 'course-a': true, 'topic-a': true })).toHaveLength(
      5,
    );
  });

  it('searches across collapsed branches without touching the expanded map', () => {
    const course = courseWithItems(3);
    const rows = flattenVisibleCatalogRows([course], {}, 'Item 2');
    // course + topic + the single matching item, none of which are expanded.
    expect(rows.map((row) => row.key)).toEqual(['course:course-a', 'topic:topic-a', 'item:item-2']);
    // A course-level hit keeps the whole branch reachable.
    expect(flattenVisibleCatalogRows([course], {}, 'Course A')).toHaveLength(5);
    // A miss drops the course entirely, and clearing the query restores collapse.
    expect(flattenVisibleCatalogRows([course], {}, 'nothing here')).toHaveLength(0);
    expect(flattenVisibleCatalogRows([course], {}, '')).toHaveLength(1);
  });

  it('shows unplaced items under their course and selects them without a topic', () => {
    const course = courseWithItems(1);
    const unplaced = {
      ...course.topics[0]!.items[0]!,
      id: 'standalone',
      title: 'Standalone',
      topicId: '',
    };
    course.unplacedItems = [unplaced];
    expect(flattenVisibleCatalogRows([course], {}, 'Standalone').map((row) => row.key)).toEqual([
      'course:course-a',
      'item:standalone',
    ]);

    const onSelectItem = vi.fn();
    render(
      <ContentCatalogTree
        loading={false}
        error={null}
        courses={[course]}
        query=""
        onClearQuery={vi.fn()}
        expanded={{ 'course-a': true }}
        onToggleExpanded={vi.fn()}
        selection={null}
        saving={false}
        canCreate={true}
        canEdit={true}
        onSelectCourse={vi.fn()}
        onSelectTopic={vi.fn()}
        onSelectItem={onSelectItem}
        onAddTopic={vi.fn()}
        onAddItem={vi.fn()}
        onMoveItem={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Standalone/ }));
    expect(onSelectItem).toHaveBeenCalledWith(course, null, unplaced);
    expect(screen.queryByRole('button', { name: /Move Standalone/ })).toBeNull();
  });

  it('keeps move-control indices anchored to the whole topic while filtered', () => {
    const rows = flattenVisibleCatalogRows([courseWithItems(3)], {}, 'Item 2');
    const item = rows.find((row) => row.kind === 'item');
    expect(item).toMatchObject({ itemIndex: 2, itemCount: 3 });
  });

  it('names the empty catalog instead of rendering a blank column', () => {
    render(
      <ContentCatalogTree
        loading={false}
        error={null}
        courses={[]}
        query=""
        onClearQuery={vi.fn()}
        expanded={{}}
        onToggleExpanded={vi.fn()}
        selection={null}
        saving={false}
        canCreate={true}
        canEdit={true}
        onSelectCourse={vi.fn()}
        onSelectTopic={vi.fn()}
        onSelectItem={vi.fn()}
        onAddTopic={vi.fn()}
        onAddItem={vi.fn()}
        onMoveItem={vi.fn()}
      />,
    );

    // Only a query used to get a message, so an empty catalog and a broken one
    // looked identical: a blank 280px column.
    expect(screen.getByText(/No courses yet/)).toBeTruthy();
  });

  it('does not invite a view-only operator to create the first course', () => {
    render(
      <ContentCatalogTree
        loading={false}
        error={null}
        courses={[]}
        query=""
        onClearQuery={vi.fn()}
        expanded={{}}
        onToggleExpanded={vi.fn()}
        selection={null}
        saving={false}
        canCreate={false}
        canEdit={false}
        onSelectCourse={vi.fn()}
        onSelectTopic={vi.fn()}
        onSelectItem={vi.fn()}
        onAddTopic={vi.fn()}
        onAddItem={vi.fn()}
        onMoveItem={vi.fn()}
      />,
    );

    expect(screen.getByText('No courses yet.')).toBeTruthy();
    expect(screen.queryByText(/Use “Course”/)).toBeNull();
  });

  it('says the catalog is unavailable rather than empty when the pull failed', () => {
    render(
      <ContentCatalogTree
        loading={false}
        error="Could not load the catalog. Use Refresh to retry."
        courses={[]}
        query=""
        onClearQuery={vi.fn()}
        expanded={{}}
        onToggleExpanded={vi.fn()}
        selection={null}
        saving={false}
        canCreate={true}
        canEdit={true}
        onSelectCourse={vi.fn()}
        onSelectTopic={vi.fn()}
        onSelectItem={vi.fn()}
        onAddTopic={vi.fn()}
        onAddItem={vi.fn()}
        onMoveItem={vi.fn()}
      />,
    );

    // A failed pull blanks `courses` too, and an operator who follows "start a
    // course" during an outage authors a duplicate of one that already exists.
    expect(screen.queryByText(/No courses yet/)).toBeNull();
    expect(screen.getByText(/Catalog unavailable/)).toBeTruthy();
  });

  it('offers a way out of a search that matched nothing', () => {
    const onClearQuery = vi.fn();
    render(
      <ContentCatalogTree
        loading={false}
        error={null}
        courses={[courseWithItems(3)]}
        query="nothing here"
        onClearQuery={onClearQuery}
        expanded={{}}
        onToggleExpanded={vi.fn()}
        selection={null}
        saving={false}
        canCreate={true}
        canEdit={true}
        onSelectCourse={vi.fn()}
        onSelectTopic={vi.fn()}
        onSelectItem={vi.fn()}
        onAddTopic={vi.fn()}
        onAddItem={vi.fn()}
        onMoveItem={vi.fn()}
      />,
    );

    expect(screen.getByText(/No catalog rows match/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));

    expect(onClearQuery).toHaveBeenCalled();
  });

  it('gives every icon-only authoring control a contextual name', () => {
    render(
      <ContentCatalogTree
        loading={false}
        error={null}
        courses={[courseWithItems(2)]}
        query=""
        onClearQuery={vi.fn()}
        expanded={{ 'course-a': true, 'topic-a': true }}
        onToggleExpanded={vi.fn()}
        selection={null}
        saving={false}
        canCreate={true}
        canEdit={true}
        onSelectCourse={vi.fn()}
        onSelectTopic={vi.fn()}
        onSelectItem={vi.fn()}
        onAddTopic={vi.fn()}
        onAddItem={vi.fn()}
        onMoveItem={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: 'Add topic to Course A' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add item to Topic A' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Move Item 0 down' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Move Item 1 up' })).toBeTruthy();
  });

  it('mounts only the virtual window for a large expanded catalog', () => {
    const course = courseWithItems(100);
    render(
      <ContentCatalogTree
        loading={false}
        error={null}
        courses={[course]}
        query=""
        onClearQuery={vi.fn()}
        expanded={{ 'course-a': true, 'topic-a': true }}
        onToggleExpanded={vi.fn()}
        selection={null}
        saving={false}
        canCreate={true}
        canEdit={true}
        onSelectCourse={vi.fn()}
        onSelectTopic={vi.fn()}
        onSelectItem={vi.fn()}
        onAddTopic={vi.fn()}
        onAddItem={vi.fn()}
        onMoveItem={vi.fn()}
      />,
    );

    expect(virtualizerState.count).toBe(102);
    expect(screen.getAllByRole('treeitem')).toHaveLength(12);
    expect(screen.queryByText('Item 99')).toBeNull();
  });

  it('blanks the column only for the first pull, not for a reload', () => {
    const props = {
      error: null,
      query: '',
      onClearQuery: vi.fn(),
      expanded: { 'course-a': true, 'topic-a': true },
      onToggleExpanded: vi.fn(),
      selection: null,
      saving: false,
      canCreate: true,
      canEdit: true,
      onSelectCourse: vi.fn(),
      onSelectTopic: vi.fn(),
      onSelectItem: vi.fn(),
      onAddTopic: vi.fn(),
      onAddItem: vi.fn(),
      onMoveItem: vi.fn(),
    };
    const { rerender } = render(<ContentCatalogTree {...props} loading={true} courses={[]} />);
    expect(screen.getByText('Loading catalog…')).toBeTruthy();
    expect(screen.queryByRole('tree')).toBeNull();

    const course = courseWithItems(3);
    rerender(<ContentCatalogTree {...props} loading={true} courses={[course]} />);
    expect(screen.queryByText('Loading catalog…')).toBeNull();
    expect(screen.getByText('Refreshing…')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Item 1$/ }));
    expect(props.onSelectItem).toHaveBeenCalledWith(
      course,
      course.topics[0],
      course.topics[0]!.items[1],
    );

    rerender(<ContentCatalogTree {...props} loading={true} courses={[courseWithItems(100)]} />);
    expect(screen.getByText('Refreshing…')).toBeTruthy();
    expect(screen.getAllByRole('treeitem')).toHaveLength(12);

    rerender(<ContentCatalogTree {...props} loading={false} courses={[course]} />);
    expect(screen.queryByText('Refreshing…')).toBeNull();
  });

  it('keeps virtualized catalog rows selectable in view-only mode', () => {
    const onSelectItem = vi.fn();
    render(
      <ContentCatalogTree
        loading={false}
        error={null}
        courses={[courseWithItems(100)]}
        query=""
        onClearQuery={vi.fn()}
        expanded={{ 'course-a': true, 'topic-a': true }}
        onToggleExpanded={vi.fn()}
        selection={null}
        saving={false}
        canCreate={false}
        canEdit={false}
        onSelectCourse={vi.fn()}
        onSelectTopic={vi.fn()}
        onSelectItem={onSelectItem}
        onAddTopic={vi.fn()}
        onAddItem={vi.fn()}
        onMoveItem={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Item 0$/ }));
    expect(onSelectItem).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: /Add topic|Add item|Move Item/ })).toBeNull();
  });
});
