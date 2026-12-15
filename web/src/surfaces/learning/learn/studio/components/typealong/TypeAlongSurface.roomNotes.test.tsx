/** @vitest-environment happy-dom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { disposeSession, ensureSession, patchPrefs } from '@/store/typealong/typeAlongSession';
import { roomCodeCuesFor } from '@/surfaces/learning/learn/memory-room/study/roomCodeCues';
import { TypeAlongSurface } from './TypeAlongSurface';

vi.mock('@/surfaces/learning/learn/premium/useProCodeInsights', () => ({
  useProCodeInsights: () => ({ allowed: true }),
}));

const sessionId = 'room-scoped-notes-test';
const source = `lo, hi := 0, len(numbers)-1
for lo < hi {
  sum := numbers[lo] + numbers[hi]
}`;

afterEach(() => {
  cleanup();
  disposeSession(sessionId);
  patchPrefs({ sectionNotes: false });
});

describe('TypeAlongSurface room-scoped notes', () => {
  it('keeps selected-method complexity in the top of the full editor', () => {
    ensureSession(sessionId, {
      reference: source,
      lang: 'go',
      itemId: 'two-sum-sorted',
      langIdx: 0,
      tags: undefined,
      timeLabel: 'O(n)',
      spaceLabel: 'O(1)',
      difficulty: undefined,
      savePersonalization: false,
    });
    const view = render(<TypeAlongSurface sessionId={sessionId} />);
    const editor = screen.getByRole('textbox');
    expect(editor.querySelector('.tal-complexity')?.textContent).toBe('Time O(n)Space O(1)');
    view.rerender(<TypeAlongSurface sessionId={sessionId} embed />);
    expect(editor.querySelector('.tal-complexity')).toBeNull();
  });

  it('uses the selected room’s cards and clears them for a different painting', () => {
    ensureSession(sessionId, {
      reference: source,
      lang: 'go',
      itemId: 'two-sum-sorted',
      curriculumItemId: 'two-sum-sorted',
      langIdx: 0,
      tags: undefined,
      timeLabel: undefined,
      spaceLabel: undefined,
      difficulty: undefined,
      savePersonalization: false,
    });
    patchPrefs({ sectionNotes: true });

    const selected = roomCodeCuesFor(
      'two-sum-sorted',
      'problem-alternate-visual-cue-edit-1',
      source,
    );
    const view = render(
      <TypeAlongSurface sessionId={sessionId} embed memoryNotesOverride={selected} />,
    );
    expect(screen.getByText('Opposing jaws · two pointers')).toBeTruthy();

    const other = roomCodeCuesFor('two-sum-sorted', 'another-two-sum-painting', source);
    view.rerender(<TypeAlongSurface sessionId={sessionId} embed memoryNotesOverride={other} />);
    expect(screen.queryByText('Opposing jaws · two pointers')).toBeNull();
    expect(view.container.querySelector('.tal-sec__note')).toBeNull();
  });
});
