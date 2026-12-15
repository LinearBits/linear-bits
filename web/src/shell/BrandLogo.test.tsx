// @vitest-environment happy-dom

import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrandLogo, BrandWordmark } from './BrandLogo';

afterEach(() => vi.unstubAllEnvs());

describe('BrandWordmark', () => {
  it('renders the product name without a textual space', () => {
    const { container } = render(<BrandWordmark />);
    const wordmark = container.querySelector('.brand-wordmark');

    expect(wordmark?.textContent).toBe('LinearBits');
    expect(wordmark?.querySelector('.text-accent')?.textContent).toBe('Bits');
  });

  it('supports custom suffix such as Job for the jobs module', () => {
    const { container } = render(<BrandWordmark suffix="Job" />);
    const wordmark = container.querySelector('.brand-wordmark');

    expect(wordmark?.textContent).toBe('LinearJob');
    expect(wordmark?.querySelector('.text-accent')?.textContent).toBe('Job');
  });
});

it('uses the deployment mark and name in the displayed logo', () => {
  vi.stubEnv(
    'VITE_PUBLIC_OPERATOR',
    JSON.stringify({
      name: 'Example Education',
      productName: 'Example Learn',
      logoPath: '/brand/mark.webp',
    }),
  );

  render(<BrandLogo />);

  const mark = screen.getByRole('img', { name: 'Example Learn brand mark' });
  expect(mark.getAttribute('src')).toBe('/brand/mark.webp');
});
