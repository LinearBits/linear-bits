/** @vitest-environment happy-dom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TypeAlongExplainBody } from './TypeAlongExplainBody';
import { TypeAlongMemoryNote } from './TypeAlongMemoryNote';
import type { MemoryRoomNote } from './memoryRoomNotes';

const note: MemoryRoomNote = {
  cue: 'doodle',
  title: 'an empty notebook',
  detail: 'The map answers [[blue|have I met this?]] in **one** step.',
  role: 'setup',
  tone: 'blue',
};

describe('Type-along line notes', () => {
  afterEach(cleanup);

  it('draws the why markup instead of printing it', () => {
    const { container } = render(<TypeAlongMemoryNote note={note} />);
    expect(container.textContent).not.toContain('[[');
    expect(container.textContent).not.toContain('**');
    expect(container.querySelector('mark[data-tone="blue"]')?.textContent).toBe('have I met this?');
    expect(screen.getByText('one').tagName).toBe('STRONG');
  });

  it('shows the line note even where the generic explainer has nothing', () => {
    const { container } = render(
      <TypeAlongExplainBody activeExplain={null} activeLineIndex={3} lineNote={note} />,
    );
    expect(container.querySelector('svg[data-code-role="setup"]')).not.toBeNull();
    expect(screen.queryByText(/Explanation appears/)).toBeNull();
  });
});
