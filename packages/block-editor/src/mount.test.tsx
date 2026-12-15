/**
 * @vitest-environment happy-dom
 */
import { Profiler } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BlockNotesEditor } from './BlockNotesEditor';
import { blocksJsonFromPlain } from './serialize';

describe('block notes editor', () => {
  it('renders a paragraph from plain text', () => {
    render(<BlockNotesEditor value={blocksJsonFromPlain('Ship the notes')} onChange={() => {}} />);
    expect(screen.getByText('Ship the notes')).toBeTruthy();
  });

  it('does not re-render on a page mousedown while the slash menu is closed', () => {
    let commits = 0;
    const value = blocksJsonFromPlain('Ship the notes');
    const onChange = () => {};
    render(
      <Profiler id="editor" onRender={() => (commits += 1)}>
        <BlockNotesEditor value={value} onChange={onChange} />
      </Profiler>,
    );
    const settled = commits;
    fireEvent.mouseDown(document.body);
    fireEvent.mouseDown(document.body);
    expect(commits).toBe(settled);
  });
});
