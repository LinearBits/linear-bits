/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/surfaces/marketing/pages/PageView', () => ({
  PageView: ({ slug }: { slug: string }) => <main data-testid="legal-page">{slug}</main>,
}));

import { PrivacyPage, TermsPage } from './LegalPageRoute';

describe('first-class legal routes', () => {
  it.each([
    ['terms', TermsPage],
    ['privacy', PrivacyPage],
  ] as const)('renders the canonical %s CMS document', (slug, Component) => {
    render(<Component />);
    expect(screen.getByTestId('legal-page').textContent).toBe(slug);
  });
});
