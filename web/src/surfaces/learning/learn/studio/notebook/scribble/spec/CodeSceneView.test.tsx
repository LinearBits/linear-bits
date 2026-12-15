/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CodeSceneView } from './SpecGraphAndCodeScenes';
import type { CodeScene } from './scribbleSpec';

const scene: CodeScene = {
  kind: 'code',
  code: 'func f(xs []int) int {\n\tseen := map[int]bool{}\n\treturn len(seen)\n}',
  notes: [
    {
      match: 'seen :=',
      note: 'an empty notebook',
      tone: 'blue',
      role: 'setup',
      why: 'The map answers **have I met this?** in one step.',
    },
    { match: 'return', note: 'how many we met', tone: 'green' },
  ],
  cost: { time: 'O(n)', space: 'O(n)' },
};

describe('CodeSceneView', () => {
  afterEach(cleanup);

  it('draws the role glyph and opens a line why on demand', () => {
    const { container } = render(<CodeSceneView scene={scene} />);
    expect(container.querySelector('svg[data-code-role="setup"]')).not.toBeNull();
    const toggle = screen.getByRole('button', { name: /an empty notebook/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText(/have I met this/)).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('have I met this?').tagName).toBe('B');
    fireEvent.click(toggle);
    expect(screen.queryByText(/have I met this/)).toBeNull();
  });

  it('keeps a note without a why as plain text', () => {
    render(<CodeSceneView scene={scene} />);
    expect(screen.queryByRole('button', { name: /how many we met/ })).toBeNull();
    expect(screen.getByText(/how many we met/)).toBeTruthy();
  });
});
