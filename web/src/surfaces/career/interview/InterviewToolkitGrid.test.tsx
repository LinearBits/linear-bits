/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { InterviewToolkitGrid } from './InterviewToolkitGrid';
import { INTERVIEW_TOOLS } from './interviewToolkit';

describe('InterviewToolkitGrid', () => {
  afterEach(() => {
    cleanup();
    localStorage.removeItem('lb:interview-toolkit-fold');
  });
  it('renders all interview tools with the section label by default', () => {
    const html = renderToStaticMarkup(<InterviewToolkitGrid onSelect={() => {}} />);

    expect(html).toContain('>Interview<');
    for (const tool of INTERVIEW_TOOLS) {
      expect(html).toContain(tool.title);
      expect(html).toContain(tool.subtitle);
    }
  });

  it('can hide the section label for nested profile layouts', () => {
    const html = renderToStaticMarkup(
      <InterviewToolkitGrid onSelect={() => {}} showLabel={false} />,
    );

    expect(html).not.toContain('>Interview<');
    expect(html).toContain('Collaboration board');
    // Was 'Code' — a name no surface in the product uses. The tile opens the
    // Practice hub.
    expect(html).toContain('Practice');
  });

  it('folds and expands the toolkit grid persistently', () => {
    const first = render(<InterviewToolkitGrid onSelect={() => {}} />);
    const toggle = screen.getByRole('button', { name: 'Collapse interview tools' });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(toggle);
    expect(localStorage.getItem('lb:interview-toolkit-fold')).toBe('1');
    expect(screen.queryByRole('button', { name: /Practice/ })).toBeNull();

    first.unmount();
    cleanup();
    render(<InterviewToolkitGrid onSelect={() => {}} />);
    expect(
      screen.getByRole('button', { name: 'Expand interview tools' }).getAttribute('aria-expanded'),
    ).toBe('false');
  });
});
