/**
 * @vitest-environment happy-dom
 */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import EditorStatusBar from './EditorStatusBar';

describe('EditorStatusBar', () => {
  afterEach(cleanup);

  it('counts the characters a block shows, not its HTML escapes', () => {
    const { container } = render(
      <EditorStatusBar blocks={[{ id: 'p', type: 'paragraph', content: 'a &amp;&amp; b' }]} />,
    );
    expect(container.textContent).toContain('6 chars');
    expect(container.textContent).toContain('3 words');
  });

  it('singularizes 1 block, 1 word, and 1 char', () => {
    const { container } = render(
      <EditorStatusBar blocks={[{ id: 'p', type: 'paragraph', content: 'x' }]} />,
    );
    expect(container.textContent).toContain('1 block');
    expect(container.textContent).not.toContain('1 blocks');
    expect(container.textContent).toContain('1 word');
    expect(container.textContent).not.toContain('1 words');
    expect(container.textContent).toContain('1 char');
    expect(container.textContent).not.toContain('1 chars');
  });

  it('shows no reading time for an empty note', () => {
    const { container } = render(
      <EditorStatusBar blocks={[{ id: 'p', type: 'paragraph', content: '' }]} />,
    );
    expect(container.textContent).toContain('0 min read');
  });

  it('matches joined-and-trimmed char/word counts across multi-block notes with empty blocks', () => {
    const b1 = { id: 'b1', type: 'paragraph', content: '  hi  ' };
    const b2 = { id: 'b2', type: 'paragraph', content: '' };
    const b3 = { id: 'b3', type: 'paragraph', content: '<b>yo</b>  ' };
    const { container, rerender } = render(<EditorStatusBar blocks={[b1, b2, b3]} />);
    // stripHtml trims each block: ['hi', '', 'yo'].join(' ').trim() === 'hi  yo' (6 chars, 2 words)
    expect(container.textContent).toContain('6 chars');
    expect(container.textContent).toContain('2 words');

    // Re-rendering with unchanged block references plus one edited block updates accurately.
    const b3Edited = { ...b3, content: '<b>yo there</b>' };
    rerender(<EditorStatusBar blocks={[b1, b2, b3Edited]} />);
    expect(container.textContent).toContain('12 chars');
    expect(container.textContent).toContain('3 words');
  });
});
