// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  SiteDisplayMenu,
  SiteDisplayProvider,
  readSiteDisplay,
  siteDisplayAttrs,
  useSiteDisplay,
} from './components/SiteDisplay';
import { Faq, matchFaq } from './sections/Faq';
import { FAQ } from './data/sections';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

function Probe() {
  const display = useSiteDisplay();
  return <div data-testid="probe" {...siteDisplayAttrs(display)} />;
}

describe('site display menu', () => {
  it('stills ambient motion and hides background art, and remembers both', () => {
    render(
      <SiteDisplayProvider>
        <SiteDisplayMenu />
        <Probe />
      </SiteDisplayProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Site display' }));
    fireEvent.click(screen.getByRole('switch', { name: /Ambient motion/ }));
    fireEvent.click(screen.getByRole('switch', { name: /Background art/ }));
    const probe = screen.getByTestId('probe');
    expect(probe.dataset.motion).toBe('still');
    expect(probe.dataset.art).toBe('off');
    cleanup();

    render(
      <SiteDisplayProvider>
        <Probe />
      </SiteDisplayProvider>,
    );
    expect(screen.getByTestId('probe').dataset.motion).toBe('still');
    expect(screen.getByTestId('probe').dataset.art).toBe('off');
  });

  it('falls back to both on for malformed saved data', () => {
    expect(readSiteDisplay('{nope')).toEqual({ motion: true, art: true });
    expect(readSiteDisplay('{"motion":"x","art":false}')).toEqual({ motion: true, art: false });
  });

  it('renders nothing outside a provider', () => {
    const { container } = render(<SiteDisplayMenu />);
    expect(container.innerHTML).toBe('');
  });
});

describe('FAQ', () => {
  it('searches questions and answers, and expands every match at once', () => {
    render(<Faq />);
    const word = 'linear';
    expect(matchFaq(word).length).toBeGreaterThan(1);
    expect(matchFaq(word).length).toBeLessThanOrEqual(FAQ.length);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search questions' }), {
      target: { value: word },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
    for (const button of screen.getAllByRole('button', { expanded: true })) {
      expect(button.getAttribute('aria-expanded')).toBe('true');
    }
    expect(screen.getAllByRole('button', { expanded: true })).toHaveLength(matchFaq(word).length);
    expect(screen.getByRole('button', { name: 'Collapse all' })).toBeTruthy();
  });

  it('says so when nothing matches, and offers to clear or ask', () => {
    render(<Faq />);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search questions' }), {
      target: { value: 'zzqxnothing' },
    });
    expect(screen.getByRole('status').textContent).toContain('No questions match');
    expect(screen.getByRole('link', { name: 'Ask a question' }).getAttribute('href')).toBe(
      '#contact',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Show all questions' }));
    expect(screen.queryByRole('status')).toBeNull();
  });
});
