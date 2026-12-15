/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CodeLanguageDock } from './CodeLanguageDock';

afterEach(cleanup);

describe('CodeLanguageDock', () => {
  it('presses the selected language and reports a pick', () => {
    const onSelect = vi.fn();
    render(<CodeLanguageDock languages={['go', 'python']} lang="go" onSelect={onSelect} />);
    const group = screen.getByRole('group', { name: 'Language' });
    expect(within(group).getByRole('button', { name: 'GO' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(within(group).getByRole('button', { name: 'PY' }).getAttribute('aria-pressed')).toBe(
      'false',
    );

    fireEvent.click(within(group).getByRole('button', { name: 'PY' }));
    expect(onSelect).toHaveBeenCalledWith('python');
  });

  it('shows a single-language mark when only one variant exists', () => {
    const { container } = render(
      <CodeLanguageDock languages={['go']} lang="go" variantLang="go" onSelect={vi.fn()} />,
    );
    expect(screen.queryByRole('group', { name: 'Language' })).toBeNull();
    expect(container.querySelector('.code-lang-dock__tag')).toBeTruthy();
    expect(container.querySelector('.code-lang-dock__tag')?.getAttribute('title')).toBe('Go');
  });

  it('renders nothing without languages or a variant mark', () => {
    const { container } = render(
      <CodeLanguageDock languages={[]} lang={undefined} onSelect={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });
});
