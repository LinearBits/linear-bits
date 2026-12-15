/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const { mockGetPublicPage } = vi.hoisted(() => ({ mockGetPublicPage: vi.fn() }));

vi.mock('@linearbits/shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@linearbits/shared')>();
  return {
    ...actual,
    getPublicPage: mockGetPublicPage,
    PageRenderer: () => <div>Rendered CMS page</div>,
  };
});
vi.mock('@linearbits/shared/api/usersApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@linearbits/shared/api/usersApi')>();
  return {
    ...actual,
    getPublicPage: mockGetPublicPage,
  };
});
vi.mock('@/store/workspace', () => {
  const workspace = { goHome: vi.fn() };
  return {
    useWorkspace: () => workspace,
    useWorkspaceNavigation: () => workspace,
    useWorkspaceChrome: () => workspace,
    useWorkspaceAppearance: () => workspace,
  };
});
vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: () => undefined,
  AppHeaderActions: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import { PageView } from './PageView';

describe('PageView', () => {
  beforeEach(() => vi.clearAllMocks());

  it('retries a failed CMS request without leaving the page', async () => {
    mockGetPublicPage
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ title: 'Student handbook', content: { root: [{ type: 'text' }] } });
    render(<PageView slug="student-handbook" />);

    expect(await screen.findByText(/could not be loaded/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Rendered CMS page')).toBeTruthy();
    expect(mockGetPublicPage).toHaveBeenCalledTimes(2);
  });

  it('keeps policy sections in order and makes their published headings directly addressable', async () => {
    mockGetPublicPage.mockResolvedValueOnce({
      title: 'Privacy',
      content: {
        root: [
          { id: 'privacy-intro', pluginId: 'text', data: { body: 'Introductory copy.' } },
          {
            id: 'privacy-collect',
            pluginId: 'text',
            data: { body: '1. What we collect\n\nParagraph one.\n\nParagraph two.' },
          },
          {
            id: 'privacy-contact',
            pluginId: 'text',
            data: { body: '2. Contact\r\n\r\nContact information.' },
          },
        ],
      },
    });
    render(<PageView slug="privacy" />);
    expect(await screen.findByText('Introductory copy.')).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      '1. What we collect',
      '2. Contact',
    ]);
    expect(screen.getByRole('link', { name: '1. What we collect' }).getAttribute('href')).toBe(
      '#section-privacy-collect',
    );
    expect(screen.getByText(/Paragraph one/).textContent).toBe('Paragraph one.\n\nParagraph two.');
    expect(screen.getByText('Contact information.')).toBeTruthy();
  });

  it('keeps mixed content and rich documents on the CMS renderer', async () => {
    mockGetPublicPage.mockResolvedValueOnce({
      title: 'Help',
      content: {
        root: [
          { id: 'help-basic', pluginId: 'text', data: { body: 'First topic\n\nPlain copy' } },
          {
            id: 'help-extra',
            pluginId: 'text',
            data: { body: 'Second topic\n\nOther copy', blocksJson: '[]' },
          },
        ],
      },
    });
    render(<PageView slug="help" />);
    expect(await screen.findByText('Rendered CMS page')).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'On this page' })).toBeNull();
  });

  it('publishes its own title, canonical and robots for a published page', async () => {
    mockGetPublicPage.mockResolvedValueOnce({
      title: 'Student handbook',
      content: { root: [{ type: 'text' }] },
    });
    render(<PageView slug="student-handbook" />);

    expect(await screen.findByText('Rendered CMS page')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Student handbook' })).toBeTruthy();
    expect(document.title).toContain('Student handbook');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toMatch(
      /\/pages\/student-handbook$/,
    );
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'index,follow',
    );
  });

  it.each([
    ['terms', '/terms'],
    ['privacy', '/privacy'],
    ['help', '/help'],
  ] as const)('canonicalizes the retained /pages/%s alias to %s', async (slug, path) => {
    mockGetPublicPage.mockResolvedValueOnce({
      title: slug === 'terms' ? 'Terms of Service' : slug === 'help' ? 'Help' : 'Privacy Policy',
      content: { root: [{ type: 'text' }] },
    });
    render(<PageView slug={slug} />);

    expect(await screen.findByText('Rendered CMS page')).toBeTruthy();
    const canonical = document.head.querySelector('link[rel="canonical"]')?.getAttribute('href');
    // The whole pathname: `/pages/help` also ends in `/help`.
    expect(new URL(canonical ?? '', 'https://example.test').pathname).toBe(path);
  });
});
