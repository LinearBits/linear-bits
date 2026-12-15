/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ArticleDocView } from './ArticleDocView';
import { ARTICLE_BLOCK } from './articleDocFormat';

afterEach(cleanup);

describe('ArticleDocView toggles', () => {
  it('show the body the block editor saved inside the disclosure', () => {
    const { container } = render(
      <ArticleDocView
        doc={{
          format: 'linear-blocks',
          version: 1,
          blocks: [
            {
              id: 't1',
              type: 'toggle',
              content: 'Why it works',
              props: { body: 'The window never shrinks.\n\nSo each index is read once.' },
            },
          ],
        }}
      />,
    );
    const details = container.querySelector('details.article-doc__toggle')!;
    expect(details.querySelector('summary')!.textContent).toBe('Why it works');
    expect([...details.querySelectorAll('p')].map((p) => p.textContent)).toEqual([
      'The window never shrinks.',
      'So each index is read once.',
    ]);
  });

  it('renders interactive article-simulator blocks with presets, sliders, and Add to Canvas', () => {
    const { container } = render(
      <ArticleDocView
        doc={{
          format: 'linear-blocks',
          version: 1,
          blocks: [
            {
              id: 'sim-1',
              type: ARTICLE_BLOCK.SIMULATOR,
              content: 'Interactive Mahalanobis simulator',
              props: {
                simulatorId: 'mahalanobis-distance',
                title: '2. Mahalanobis Distance (Multivariate)',
              },
            },
          ],
        }}
      />,
    );
    expect(container.querySelector('[data-simulator-id="mahalanobis-distance"]')).toBeTruthy();
    expect(screen.getByText('2. Mahalanobis Distance (Multivariate)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Off-Axis Anomaly (Euclidean Misses!)' }));
    expect(screen.getByRole('button', { name: /Add to Canvas/i })).toBeTruthy();
  });
});
