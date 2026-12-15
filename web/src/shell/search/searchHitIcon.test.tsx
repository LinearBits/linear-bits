/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import type { SearchHit } from '@/lib/search';
import { searchHitIcon } from './searchHitIcon';

function hit(partial: Partial<SearchHit> & Pick<SearchHit, 'kind' | 'id' | 'title'>): SearchHit {
  return { score: 1, ...partial };
}

describe('searchHitIcon', () => {
  it('maps workspace actions to distinct glyphs', () => {
    const { container: share } = render(
      <>{searchHitIcon(hit({ kind: 'action', id: 'share', title: 'Share' }))}</>,
    );
    const { container: settings } = render(
      <>{searchHitIcon(hit({ kind: 'action', id: 'settings', title: 'Settings' }))}</>,
    );
    expect(share.querySelector('svg')).toBeTruthy();
    expect(settings.querySelector('svg')).toBeTruthy();
    expect(share.innerHTML).not.toBe(settings.innerHTML);
  });

  it('swaps theme glyph for dark vs light', () => {
    const { container: dark } = render(
      <>{searchHitIcon(hit({ kind: 'action', id: 'theme', title: 'Theme' }), 'dark')}</>,
    );
    const { container: light } = render(
      <>{searchHitIcon(hit({ kind: 'action', id: 'theme', title: 'Theme' }), 'light')}</>,
    );
    expect(dark.innerHTML).not.toBe(light.innerHTML);
  });

  it('falls back by hit kind for catalog results', () => {
    const { container } = render(
      <>{searchHitIcon(hit({ kind: 'problem', id: 'two-sum', title: 'Two Sum' }))}</>,
    );
    expect(container.querySelector('[data-testid="problem-mark"]')).toBeTruthy();
  });

  it('uses the P monogram when the catalog item is a problem', () => {
    const { container } = render(
      <>
        {searchHitIcon(
          hit({ kind: 'problem', id: 'two-sum', title: 'Two Sum' }),
          undefined,
          'problem',
        )}
      </>,
    );
    expect(container.querySelector('[data-testid="problem-mark"]')).toBeTruthy();
  });

  it('uses the language brand mark for Micro Coding courses', () => {
    const { container: go } = render(
      <>{searchHitIcon(hit({ kind: 'course', id: 'golang-tiny', title: 'Go (Micro)' }))}</>,
    );
    const { container: book } = render(
      <>{searchHitIcon(hit({ kind: 'course', id: 'graphs', title: 'Graphs' }))}</>,
    );
    expect(go.querySelector('svg title')?.textContent).toBe('Go');
    expect(book.querySelector('svg')).toBeTruthy();
    expect(go.innerHTML).not.toBe(book.innerHTML);
  });
});
