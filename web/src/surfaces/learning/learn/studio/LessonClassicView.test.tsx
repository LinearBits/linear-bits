/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@/shell/registerShellSurfaceSlots';

import { LessonClassicView } from './LessonClassicView';

function renderView(itemId: string) {
  return render(
    <LessonClassicView
      itemId={itemId}
      titleId="lesson-title"
      title="Frequency tables"
      summary="Count each value once."
      topicTitle="Hash maps"
      isMicroCodingLesson={false}
      done={false}
      onToggleComplete={vi.fn()}
      backToBrowse={vi.fn()}
      course={{ id: 'hash-maps', title: 'Hash maps' }}
      enterCourseMap={vi.fn()}
      articleBlocks={<p>Lesson body</p>}
      guide={<aside>Guide</aside>}
    />,
  );
}

describe('LessonClassicView', () => {
  it('opens the mapped Cabin scene for a designated Data Structures lesson', async () => {
    renderView('hash-maps-frequency-table');

    const button = await screen.findByRole('button', {
      name: 'Open memory scene for Hash Table',
    });
    fireEvent.click(button);
    expect(screen.getByRole('dialog', { name: 'The Drawer Knows the Name' })).toBeTruthy();
  });

  it('does not show a Memory button for an unrelated lesson', () => {
    renderView('dp-1d-tables');
    expect(screen.queryByRole('button', { name: /Open memory scene/ })).toBeNull();
  });
});
