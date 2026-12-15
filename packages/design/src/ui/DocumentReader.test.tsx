// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { DocumentReader } from './DocumentReader';

const sections = [
  { id: 'first', title: 'Accounts', content: 'First paragraph' },
  { id: 'data-rights', title: 'Your rights', content: 'Second paragraph' },
];

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', window.location.pathname);
});

it('connects the desktop outline and compact picker to the same accessible headings', () => {
  render(<DocumentReader title="Privacy" sections={sections} />);
  expect(screen.getByRole('link', { name: 'Accounts' }).getAttribute('href')).toBe('#first');
  expect(screen.getByRole('region', { name: 'Accounts' }).textContent).toContain('First paragraph');
  fireEvent.change(screen.getByRole('combobox', { name: 'Jump to section' }), {
    target: { value: 'data-rights' },
  });
  expect(window.location.hash).toBe('#data-rights');
  fireEvent(window, new Event('hashchange'));
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Your rights' }));
  expect(screen.getByRole('link', { name: 'Back to top' }).getAttribute('href')).toBe(
    '#document-start',
  );
});

it('keeps the chosen final section active when it is too short to reach the top', async () => {
  render(<DocumentReader title="Support" sections={sections} />);
  const target = screen.getByRole('heading', { name: 'Your rights' });
  target.getBoundingClientRect = () => new DOMRect(0, 400, 400, 30);
  fireEvent.change(screen.getByRole('combobox', { name: 'Jump to section' }), {
    target: { value: 'data-rights' },
  });
  fireEvent(window, new Event('hashchange'));
  fireEvent.scroll(document);
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  expect(screen.getByRole('link', { name: 'Your rights' }).getAttribute('aria-current')).toBe(
    'location',
  );
});

it('omits the rail for short pages and preserves introductory material', () => {
  render(
    <DocumentReader
      title="Support"
      metadata="Updated today"
      introduction="Read first"
      sections={sections.slice(0, 1)}
    />,
  );
  expect(screen.queryByRole('navigation')).toBeNull();
  expect(screen.getByText('Updated today')).toBeTruthy();
  expect(screen.getByText('Read first')).toBeTruthy();
  expect(screen.getByText('First paragraph')).toBeTruthy();
});
