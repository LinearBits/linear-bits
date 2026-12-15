/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LandingSiteFooter, statusPageUrl } from './LandingSiteFooter';

vi.mock('@/lib/appUrls', () => ({
  getCompanyUrl: (path = '') => `https://company.test${path}`,
}));

describe('LandingSiteFooter', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('renders company info and product links', () => {
    vi.stubEnv('VITE_PUBLIC_APP_URL', 'https://linearbits.com');
    render(
      <LandingSiteFooter
        onOpenLearn={vi.fn()}
        onOpenPlans={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenCanvas={vi.fn()}
      />,
    );

    expect(screen.getByRole('contentinfo', { name: 'Site footer' })).toBeTruthy();
    expect(screen.getByText(/Remember the pattern on interview day/i)).toBeTruthy();
    expect(screen.getByText(/still know this on interview day/i)).toBeTruthy();
    expect(screen.queryByText(/September/)).toBeNull();
    expect(
      screen.getByText(new RegExp(`© ${new Date().getFullYear()} Linear Bits LLC`)),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'hello@linearbits.com' }).getAttribute('href')).toBe(
      'mailto:hello@linearbits.com',
    );
    expect(screen.getAllByRole('link', { name: 'hello@linearbits.com' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: /^Built by / })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'LinearBits' }).getAttribute('href')).toBe(
      'https://company.test/',
    );
    expect(screen.getByRole('link', { name: 'Purpose & Mission' }).getAttribute('href')).toBe(
      '/about#mission',
    );
    expect(screen.getByRole('link', { name: 'Contact' }).getAttribute('href')).toBe(
      '/about#contact',
    );
    expect(screen.queryByRole('link', { name: 'Jobs' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Games' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Software licenses' }).getAttribute('href')).toBe(
      '/software-licenses.txt',
    );
    expect(screen.queryByRole('link', { name: 'Source code' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'GitHub' })).toBeNull();
    for (const link of screen.getAllByRole('link')) {
      expect(link.getAttribute('href')).not.toContain('github.com');
    }
    for (const [label, href] of [
      ['LinkedIn', 'https://www.linkedin.com/company/linearbits/'],
      ['Instagram', 'https://www.instagram.com/linearbits/'],
      ['Facebook', 'https://www.facebook.com/linearbits/'],
    ] as const) {
      const link = screen.getByRole('link', { name: label });
      expect(link.getAttribute('href')).toBe(href);
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    }
  });

  it('uses the configured operator details on a self-hosted instance', () => {
    vi.stubEnv('VITE_PUBLIC_APP_URL', 'https://learn.example.test');
    vi.stubEnv(
      'VITE_PUBLIC_OPERATOR',
      JSON.stringify({
        name: 'Example Learning',
        contactEmail: 'support@example.test',
        socialLinks: [{ label: 'Community', url: 'https://community.example.test' }],
      }),
    );
    render(
      <LandingSiteFooter
        onOpenLearn={vi.fn()}
        onOpenPlans={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenCanvas={vi.fn()}
      />,
    );
    expect(screen.getByRole('link', { name: 'support@example.test' }).getAttribute('href')).toBe(
      'mailto:support@example.test',
    );
    expect(screen.getByRole('link', { name: 'Community' }).getAttribute('href')).toBe(
      'https://community.example.test',
    );
    expect(screen.getByText('Operated by Example Learning')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'LinkedIn' })).toBeNull();
  });

  it('links Help, Sub-processors, and the status page when one is configured', () => {
    vi.stubEnv('VITE_STATUS_PAGE_URL', 'https://status.linearbits.com');
    vi.stubEnv('VITE_SOURCE_CODE_URL', 'https://example.test/source/release.tar.gz');
    const onNavigate = vi.fn();
    const { unmount } = render(
      <LandingSiteFooter
        onOpenLearn={vi.fn()}
        onOpenPlans={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenCanvas={vi.fn()}
        onNavigate={onNavigate}
      />,
    );
    expect(screen.getByRole('link', { name: 'Help' }).getAttribute('href')).toBe('/help');
    expect(screen.getByRole('link', { name: 'Sub-processors' }).getAttribute('href')).toBe(
      '/pages/subprocessors',
    );
    const status = screen.getByRole('link', { name: 'Status' });
    expect(status.getAttribute('href')).toBe('https://status.linearbits.com');
    expect(status.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getByRole('link', { name: 'Source code' }).getAttribute('href')).toBe(
      'https://example.test/source/release.tar.gz',
    );
    fireEvent.click(screen.getByRole('link', { name: 'Help' }));
    expect(onNavigate).toHaveBeenCalledWith('/help');
    unmount();
    vi.unstubAllEnvs();

    vi.stubEnv('VITE_STATUS_PAGE_URL', 'http://insecure.example');
    vi.stubEnv('VITE_SOURCE_CODE_URL', 'javascript:alert(1)');
    render(
      <LandingSiteFooter
        onOpenLearn={vi.fn()}
        onOpenPlans={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenCanvas={vi.fn()}
      />,
    );
    expect(screen.queryByRole('link', { name: 'Status' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Source code' })).toBeNull();
    expect(statusPageUrl({})).toBe('');
    vi.unstubAllEnvs();
  });

  it('routes Learn, Plans, Pricing, About, and Interview via callbacks', () => {
    const onOpenLearn = vi.fn();
    const onOpenPlans = vi.fn();
    const onOpenPricing = vi.fn();
    const onOpenAbout = vi.fn();
    const onOpenCanvas = vi.fn();
    render(
      <LandingSiteFooter
        onOpenLearn={onOpenLearn}
        onOpenPlans={onOpenPlans}
        onOpenPricing={onOpenPricing}
        onOpenAbout={onOpenAbout}
        onOpenCanvas={onOpenCanvas}
      />,
    );

    fireEvent.click(screen.getByRole('link', { name: 'Learn' }));
    fireEvent.click(screen.getByRole('link', { name: 'Practice' }));
    fireEvent.click(screen.getByRole('link', { name: 'Pricing' }));
    fireEvent.click(screen.getByRole('link', { name: 'About' }));
    fireEvent.click(screen.getByRole('button', { name: 'Interview' }));

    expect(onOpenLearn).toHaveBeenCalledOnce();
    expect(onOpenPlans).toHaveBeenCalledOnce();
    expect(onOpenPricing).toHaveBeenCalledOnce();
    expect(onOpenAbout).toHaveBeenCalledOnce();
    expect(onOpenCanvas).toHaveBeenCalledOnce();
  });

  it('renders in-app product destinations as crawlable anchors', () => {
    render(
      <LandingSiteFooter
        onOpenLearn={vi.fn()}
        onOpenPlans={vi.fn()}
        onOpenPricing={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenCanvas={vi.fn()}
        onOpenMindMaps={vi.fn()}
        onOpenCourseMap={vi.fn()}
        onOpenDojo={vi.fn()}
        onOpenProblems={vi.fn()}
        onOpenPatternVerse={vi.fn()}
      />,
    );

    const hrefs = new Map([
      ['Learn', '/learn'],
      ['Features', '#features'],
      ['Practice', '/learn/plans'],
      ['Pricing', '/pricing'],
      ['Mind maps', '/learn/mind-maps'],
      ['About', '/about'],
      // Both are indexable in SEO_ROUTES but had no inbound link anywhere in the app.
      ['Course map', '/learn/map'],
      ['Game Dojos', '/learn/dojo'],
      ['Memory gallery', '/learn/problems'],
      ['City cast', '/learn/pattern-verse'],
      ['Why you forget', '/why-you-forget'],
      ['Spaced repetition', '/spaced-repetition'],
      ['Anki vs a room', '/anki-vs-memory-room'],
    ] as const);
    for (const [name, path] of hrefs) {
      expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(path);
    }
  });

  it('can point Learn at the public library instead of My Learning', () => {
    render(
      <LandingSiteFooter
        onOpenLearn={vi.fn()}
        learnHref="/learn/studio"
        onOpenPlans={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenCanvas={vi.fn()}
      />,
    );

    expect(screen.getByRole('link', { name: 'Learn' }).getAttribute('href')).toBe('/learn/studio');
  });

  it('leaves modifier clicks to the browser so the anchor opens a new tab', () => {
    const onOpenPricing = vi.fn();
    render(
      <LandingSiteFooter
        onOpenLearn={vi.fn()}
        onOpenPlans={vi.fn()}
        onOpenPricing={onOpenPricing}
        onOpenAbout={vi.fn()}
        onOpenCanvas={vi.fn()}
      />,
    );

    const pricing = screen.getByRole('link', { name: 'Pricing' });
    const meta = new MouseEvent('click', { bubbles: true, cancelable: true });
    Object.defineProperty(meta, 'metaKey', { value: true });
    fireEvent(pricing, meta);
    expect(onOpenPricing).not.toHaveBeenCalled();
    expect(meta.defaultPrevented).toBe(false);

    const middle = new MouseEvent('click', { bubbles: true, cancelable: true, button: 1 });
    fireEvent(pricing, middle);
    expect(onOpenPricing).not.toHaveBeenCalled();
    expect(middle.defaultPrevented).toBe(false);

    const plain = new MouseEvent('click', { bubbles: true, cancelable: true });
    fireEvent(pricing, plain);
    expect(onOpenPricing).toHaveBeenCalledOnce();
    expect(plain.defaultPrevented).toBe(true);
  });

  it('transitions legal pages client-side while keeping crawlable hrefs', () => {
    window.history.replaceState(null, '', '/');
    const onNavigate = vi.fn();
    render(
      <LandingSiteFooter
        onOpenLearn={vi.fn()}
        onOpenPlans={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenCanvas={vi.fn()}
        onNavigate={onNavigate}
      />,
    );

    const terms = screen.getByRole('link', { name: 'Terms' });
    expect(terms.getAttribute('href')).toBe('/terms');

    const plain = new MouseEvent('click', { bubbles: true, cancelable: true });
    fireEvent(terms, plain);
    expect(plain.defaultPrevented).toBe(true);
    expect(onNavigate).toHaveBeenCalledWith('/terms');

    const meta = new MouseEvent('click', { bubbles: true, cancelable: true });
    Object.defineProperty(meta, 'metaKey', { value: true });
    fireEvent(terms, meta);
    expect(meta.defaultPrevented).toBe(false);
  });

  it('hides product links when their site-config flags are off', () => {
    render(
      <LandingSiteFooter
        onOpenLearn={vi.fn()}
        onOpenPlans={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenCanvas={vi.fn()}
        showLearn={false}
        showPlans={false}
        showInterview={false}
      />,
    );

    expect(screen.queryByRole('link', { name: 'Learn' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Features' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Practice' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Interview' })).toBeNull();
  });

  it('lays out Product, Method, Company and Legal columns with real destinations', () => {
    const onOpenCodeStudio = vi.fn();
    const onOpenReviewDeck = vi.fn();
    const onOpenBigOCity = vi.fn();
    const onOpenMemoryRooms = vi.fn();
    const onOpenMemoryAlphabet = vi.fn();
    const onOpenCertifications = vi.fn();
    const onOpenPatternVerse = vi.fn();
    render(
      <LandingSiteFooter
        onOpenLearn={vi.fn()}
        onOpenPlans={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenCanvas={vi.fn()}
        codeStudioHref="/learn/studio?item=two-sum-sorted"
        onOpenCodeStudio={onOpenCodeStudio}
        onOpenReviewDeck={onOpenReviewDeck}
        onOpenBigOCity={onOpenBigOCity}
        onOpenPatternVerse={onOpenPatternVerse}
        onOpenMemoryRooms={onOpenMemoryRooms}
        onOpenMemoryAlphabet={onOpenMemoryAlphabet}
        onOpenCertifications={onOpenCertifications}
      />,
    );

    for (const title of ['Product', 'Method', 'Company', 'Legal']) {
      expect(screen.getByRole('heading', { level: 3, name: title })).toBeTruthy();
    }
    // In-page jumps and app routes — never a '#' placeholder.
    const hrefs = new Map([
      ['Features', '#features'],
      ['How it works', '#journey'],
      ['Code studio', '/learn/studio?item=two-sum-sorted'],
      ['Review deck', '/learn/mobile'],
      ['BigO City', '/learn/memory-language'],
      ['City cast', '/learn/pattern-verse'],
      ['Memory House', '/learn/memory-rooms'],
      ['Memory alphabet', '/learn/memory-alphabet'],
      ['Certifications', '/learn/certifications'],
      ['Terms', '/terms'],
    ] as const);
    for (const [name, path] of hrefs) {
      expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(path);
    }
    for (const link of screen.getAllByRole('link')) {
      expect(link.getAttribute('href')).not.toBe('#');
    }
    fireEvent.click(screen.getByRole('link', { name: 'Code studio' }));
    fireEvent.click(screen.getByRole('link', { name: 'Review deck' }));
    fireEvent.click(screen.getByRole('link', { name: 'BigO City' }));
    fireEvent.click(screen.getByRole('link', { name: 'City cast' }));
    expect(screen.queryByRole('link', { name: 'Scene Book' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Memory House' }));
    fireEvent.click(screen.getByRole('link', { name: 'Memory alphabet' }));
    fireEvent.click(screen.getByRole('link', { name: 'Certifications' }));
    expect(onOpenCodeStudio).toHaveBeenCalledOnce();
    expect(onOpenReviewDeck).toHaveBeenCalledOnce();
    expect(onOpenBigOCity).toHaveBeenCalledOnce();
    expect(onOpenPatternVerse).toHaveBeenCalledOnce();
    expect(onOpenMemoryRooms).toHaveBeenCalledOnce();
    expect(onOpenMemoryAlphabet).toHaveBeenCalledOnce();
    expect(onOpenCertifications).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Cookie settings' })).toBeTruthy();
  });

  it('links the Scene Book and names the Discord page for what it is', () => {
    const onOpenSceneBook = vi.fn();
    render(
      <LandingSiteFooter
        onOpenLearn={vi.fn()}
        onOpenPlans={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenCanvas={vi.fn()}
        onOpenSceneBook={onOpenSceneBook}
      />,
    );
    const scenes = screen.getByRole('link', { name: 'Scene Book' });
    expect(scenes.getAttribute('href')).toBe('/learn/scenes');
    fireEvent.click(scenes);
    expect(onOpenSceneBook).toHaveBeenCalledOnce();
    // LinearBits does not run a bot; the page is a webhook payload template.
    const discord = screen.getByRole('link', { name: 'Daily BigO Paradox post' });
    expect(discord.getAttribute('href')).toBe('/integrations/discord');
    expect(screen.queryByText(/Discord bot/i)).toBeNull();
  });

  it('drops the learn-gated Product/Method links when learn is off', () => {
    render(
      <LandingSiteFooter
        onOpenLearn={vi.fn()}
        onOpenPlans={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenCanvas={vi.fn()}
        onOpenSceneBook={vi.fn()}
        onOpenCourseMap={vi.fn()}
        onOpenPatternVerse={vi.fn()}
        codeStudioHref="/learn/studio?item=two-sum-sorted"
        onOpenCodeStudio={vi.fn()}
        onOpenReviewDeck={vi.fn()}
        onOpenBigOCity={vi.fn()}
        onOpenMindMaps={vi.fn()}
        showLearn={false}
      />,
    );
    for (const name of [
      'Features',
      'Code studio',
      'Review deck',
      'Mind maps',
      'BigO City',
      'City cast',
      'Scene Book',
      'Memory House',
      'Memory alphabet',
      'Certifications',
      'Course map',
    ]) {
      expect(screen.queryByRole('link', { name })).toBeNull();
    }
    // The in-page jumps do not depend on the flag.
    expect(screen.getByRole('link', { name: 'How it works' })).toBeTruthy();
  });

  it('drops landing-band jumps when the host page does not paint those bands', () => {
    render(
      <LandingSiteFooter
        onOpenLearn={vi.fn()}
        onOpenPlans={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenCanvas={vi.fn()}
        onOpenCourseMap={vi.fn()}
        showSectionJumps={false}
      />,
    );

    for (const name of ['Features', 'How it works']) {
      expect(screen.queryByRole('link', { name })).toBeNull();
    }
    expect(screen.getByRole('link', { name: 'Course map' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Practice' })).toBeTruthy();
  });

  it('omits the pricing link when the host page has no pricing section', () => {
    render(
      <LandingSiteFooter
        onOpenLearn={vi.fn()}
        onOpenPlans={vi.fn()}
        onOpenAbout={vi.fn()}
        onOpenCanvas={vi.fn()}
      />,
    );

    expect(screen.queryByRole('link', { name: 'Pricing' })).toBeNull();
  });
});
