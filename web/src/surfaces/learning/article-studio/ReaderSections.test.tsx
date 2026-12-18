/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ReaderBar } from './ReaderSections';

const bar = {
  title: 'Two pointers',
  recallMode: false,
  status: 'Why it works',
  timeLeft: '4 min left',
  progress: 0.4,
  onToggleRecall: vi.fn(),
};

describe('ReaderBar', () => {
  it('stays visible in place from the top of the article page when pinned', () => {
    render(<ReaderBar {...bar} visible={false} inHeader />);

    const barEl = document.querySelector('.article-reader__bar');
    const recall = screen.getByRole('button', { name: 'Recall' });
    expect(barEl?.getAttribute('aria-hidden')).toBe('false');
    expect(barEl?.contains(recall)).toBe(true);
    expect(recall.tabIndex).toBe(0);
    expect(barEl?.textContent).toContain('4 min left');
    expect(barEl?.textContent).toContain('Two pointers');
  });

  it('stays a hidden in-page bar until the hero scrolls away anywhere else', () => {
    render(<ReaderBar {...bar} visible={false} />);

    const hidden = document.querySelector('.article-reader__bar');
    expect(hidden?.getAttribute('aria-hidden')).toBe('true');
    expect(hidden?.textContent).toContain('Two pointers');
  });
});
