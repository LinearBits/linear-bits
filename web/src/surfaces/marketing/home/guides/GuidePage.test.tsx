/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { seoRoute } from '@/lib/seo/routes';
import { PRIMARY_CTA } from '@/lib/chrome/landingCta';
import { GUIDE_FIRST_ROOM_HREF, GUIDES } from './guideCopy';
import { WhyYouForgetPage } from './GuidePage';

const navigateToAppUrl = vi.fn();

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    goHome: vi.fn(),
    navigateToAppUrl,
  }),
}));

vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: () => undefined,
}));

vi.mock('@/hooks/useSeoRoute', () => ({
  useSeoRoute: () => undefined,
}));

describe('guide pages', () => {
  it('keeps every guide on a first-room CTA with the seo campaign', () => {
    for (const guide of GUIDES) {
      expect(guide.ctaLabel).toBe(PRIMARY_CTA);
      expect(seoRoute(guide.seoKey).path).toMatch(/^\//);
    }
    expect(GUIDE_FIRST_ROOM_HREF).toContain('utm_campaign=seo');
    expect(GUIDE_FIRST_ROOM_HREF).toContain('#room');
  });

  it('ends the forgetting guide on the public first room', () => {
    render(<WhyYouForgetPage />);
    const cta = screen.getByRole('link', { name: PRIMARY_CTA });
    expect(cta.getAttribute('href')).toBe(GUIDE_FIRST_ROOM_HREF);
    fireEvent.click(cta);
    expect(navigateToAppUrl).toHaveBeenCalledWith(GUIDE_FIRST_ROOM_HREF);
  });

  it('keeps each guide long enough to rank and cross-links the other two', () => {
    for (const guide of GUIDES) {
      expect(guide.sections.length).toBeGreaterThanOrEqual(3);
      expect(guide.related).toHaveLength(2);
      expect(guide.related.every((item) => item.key !== guide.key)).toBe(true);
    }
  });

  it('ships a crawler shell that quotes each guide and the first-room CTA', () => {
    const shells = JSON.parse(
      readFileSync(join(process.cwd(), 'public/seo-route-shells.json'), 'utf8'),
    ) as Record<string, { html?: string; type?: string }>;
    for (const guide of GUIDES) {
      const shell = shells[seoRoute(guide.seoKey).path];
      // A missing shell fails here with the guide's name, rather than as a
      // TypeError on the next line.
      if (!shell) throw new Error(`no crawler shell for guide ${guide.key}`);
      expect(shell.html).toContain(guide.h1);
      expect(shell.html).toContain(GUIDE_FIRST_ROOM_HREF);
      expect(shell.type).toBe('article');
    }
  });
});
