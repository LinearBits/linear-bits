/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppHeaderProvider, useAppHeaderActionHostRefs } from '@/shell/AppHeaderContext';
import { ReaderBar } from './ReaderSections';

function HeaderSubbar() {
  const { setPageBarHost } = useAppHeaderActionHostRefs();
  return <div data-testid="subbar" ref={setPageBarHost} />;
}

const bar = {
  title: 'Two pointers',
  recallMode: false,
  status: 'Why it works',
  timeLeft: '4 min left',
  progress: 0.4,
  onToggleRecall: vi.fn(),
};

describe('ReaderBar', () => {
  it('rides in the header from the top of the article page', () => {
    render(
      <AppHeaderProvider>
        <HeaderSubbar />
        <ReaderBar {...bar} visible={false} inHeader />
      </AppHeaderProvider>,
    );

    const subbar = screen.getByTestId('subbar');
    const recall = screen.getByRole('button', { name: 'Recall' });
    expect(subbar.contains(recall)).toBe(true);
    expect(recall.tabIndex).toBe(0);
    expect(subbar.textContent).toContain('4 min left');
    // The header row already carries the title.
    expect(subbar.textContent).not.toContain('Two pointers');
  });

  it('stays a hidden in-page bar until the hero scrolls away anywhere else', () => {
    render(
      <AppHeaderProvider>
        <HeaderSubbar />
        <ReaderBar {...bar} visible={false} />
      </AppHeaderProvider>,
    );

    expect(screen.getByTestId('subbar').childElementCount).toBe(0);
    const hidden = document.querySelector('.article-reader__bar');
    expect(hidden?.getAttribute('aria-hidden')).toBe('true');
    expect(hidden?.textContent).toContain('Two pointers');
  });
});
