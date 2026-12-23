// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { CompanyInterviewTags } from './CompanyInterviewTags';

const exact = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('./useCompanyFrequency', () => ({ useCompanyFrequency: () => exact.value }));
vi.mock('@/content/companyInterviews', async (importOriginal) => {
  const { resolveProblemEntry, INTERVIEW_COMPANIES } =
    await importOriginal<typeof import('@/content/companyInterviews')>();
  const companies = [
    { id: 'google', name: 'Google', shortName: 'Google', color: '#4285f4' },
    { id: 'amazon', name: 'Amazon', shortName: 'Amazon', color: '#f59e0b' },
    { id: 'meta', name: 'Meta', shortName: 'Meta', color: '#0866ff' },
    {
      id: 'microsoft',
      name: 'Microsoft',
      shortName: 'Microsoft',
      color: '#737373',
    },
  ];
  return {
    resolveProblemEntry,
    INTERVIEW_COMPANIES,
    getInterviewCompany: (id: string) =>
      companies.find((company) => company.id === (id === 'facebook' ? 'meta' : id)),
    getProblemCompanyEvidence: (problem: string | { id: string }) =>
      (typeof problem === 'string' ? problem : problem.id) === 'unreported'
        ? []
        : companies.map((company) => ({
            company,
            evidence: [
              {
                sourceId: `${company.id}-report`,
                label: `${company.name} interview report`,
                url: `https://example.com/reports/${company.id}/two-sum`,
                kind: 'community-dataset',
                retrievedAt: '2026-09-09',
              },
            ],
          })),
  };
});

afterEach(() => {
  cleanup();
  exact.value = undefined;
});

describe('CompanyInterviewTags', () => {
  it('keeps an entire card actionable without nesting interactive controls', () => {
    const onOpen = vi.fn();
    const { container } = render(
      <button tabIndex={0} type="button" onClick={onOpen}>
        Two Sum
        <CompanyInterviewTags problem="two-sum" maxVisible={2} compact />
      </button>,
    );

    const card = screen.getByRole('button', {
      name: /Two Sum.*Community-reported at.*Google.*Amazon/,
    });
    expect(container.querySelectorAll('button')).toHaveLength(1);
    expect(container.querySelector('a, details, [tabindex]')).toBeNull();
    expect(screen.getByLabelText('2 more companies: Meta, Microsoft')).toBeTruthy();
    expect(screen.queryByText('Meta')).toBeNull();
    fireEvent.click(screen.getByText('Google'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(card.querySelectorAll('.company-avatar')).toHaveLength(2);
    expect(screen.getByText('Google').classList.contains('sr-only')).toBe(true);
    expect(screen.getByText('Community-reported at').classList.contains('sr-only')).toBe(true);
    expect(screen.getByTitle('Google')).toBeTruthy();
  });

  it('keeps visible company names in compact detail headers when requested', () => {
    render(<CompanyInterviewTags problem="two-sum" compact showNames interactive />);
    expect(screen.getByText('Google').classList.contains('sr-only')).toBe(false);
    expect(screen.getByText('Community-reported at').classList.contains('sr-only')).toBe(false);
    expect(screen.getByRole('button', { name: 'View interview company sources' })).toBeTruthy();
  });

  it('opens attributed sources without triggering the enclosing row action', () => {
    const onOpen = vi.fn();
    render(
      <div onClick={onOpen}>
        <CompanyInterviewTags problem={{ id: 'two-sum' }} interactive maxVisible={1} />
      </div>,
    );

    const trigger = screen.getByRole('button', { name: 'View interview company sources' });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Reported company interviews' });
    expect(onOpen).not.toHaveBeenCalled();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(within(dialog).getByText(/not official confirmation or endorsement/)).toBeTruthy();
    expect(within(dialog).getByText('Microsoft')).toBeTruthy();
    const source = within(dialog).getByRole('link', { name: /Google interview report/ });
    expect(source.getAttribute('href')).toBe('https://example.com/reports/google/two-sum');
    expect(source.getAttribute('rel')).toBe('noopener noreferrer');
    expect(source.getAttribute('target')).toBe('_blank');
    expect(within(dialog).getAllByText('Checked 2026-09-09')).toHaveLength(4);
    expect(within(dialog).queryByText(/Reported 20/)).toBeNull();
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Close company sources' }),
    );

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('lists dated reports once the Pro data is available', () => {
    exact.value = {
      available: true,
      maxCompanies: 14,
      aliases: {},
      items: {
        'two-sum': {
          companyCount: 4,
          score: 30,
          tier: 'medium',
          reportCount: 1,
          recency: 'classic',
          reports: [
            { sourceId: 'r1', companyId: 'google', label: 'Google onsite', reportedAt: '2019' },
          ],
        },
      },
    };
    render(<CompanyInterviewTags problem="two-sum" interactive />);
    fireEvent.click(screen.getByRole('button', { name: 'View interview company sources' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Google onsite')).toBeTruthy();
    expect(within(dialog).getByText('Reported 2019 · Checked 2026-09-09')).toBeTruthy();
  });

  it('keeps keyboard focus inside the source panel and dismisses on an outside pointer', () => {
    render(<CompanyInterviewTags problem="two-sum" interactive />);
    const trigger = screen.getByRole('button', { name: 'View interview company sources' });
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog');
    const close = within(dialog).getByRole('button', { name: 'Close company sources' });
    const links = within(dialog).getAllByRole('link');
    const lastLink = links[links.length - 1]!;
    lastLink.focus();
    fireEvent.keyDown(lastLink, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(lastLink);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('stays open when focusing the dialog scrolls without moving', () => {
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = function scrollIntoView() {
      document.dispatchEvent(new Event('scroll'));
    };
    try {
      render(<CompanyInterviewTags problem="two-sum" interactive />);
      fireEvent.click(screen.getByRole('button', { name: 'View interview company sources' }));
      expect(screen.getByRole('dialog', { name: 'Reported company interviews' })).toBeTruthy();
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });

  it('closes when the page actually scrolls', () => {
    render(<CompanyInterviewTags problem="two-sum" interactive />);
    fireEvent.click(screen.getByRole('button', { name: 'View interview company sources' }));
    const previous = Object.getOwnPropertyDescriptor(window, 'scrollY');
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => 80 });
    try {
      fireEvent.scroll(document);
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally {
      if (previous) Object.defineProperty(window, 'scrollY', previous);
      else Reflect.deleteProperty(window, 'scrollY');
    }
  });

  it('does not manufacture company claims for an unreported problem', () => {
    const { container } = render(<CompanyInterviewTags problem="unreported" interactive />);
    expect(container.childElementCount).toBe(0);
  });

  it('renders deduplicated company practice labels without claiming problem evidence', () => {
    render(
      <CompanyInterviewTags
        companyIds={['google', 'google', 'unknown', 'amazon', 'facebook', 'meta']}
        interactive
      />,
    );
    expect(screen.getAllByText('Google')).toHaveLength(1);
    expect(screen.getByText('Amazon')).toBeTruthy();
    expect(screen.getAllByText('Meta')).toHaveLength(1);
    expect(screen.queryByText('Community-reported at')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
