/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { memoryTopic } from '@/lib/memory/memoryLanguage';
import { COMPANIES_DATA, CompanyPortalPage } from './CompanyPortalPage';

describe('CompanyPortalPage', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/company-prep');
  });

  it('renders default company (Meta) with a suggested focus and memory rooms', () => {
    render(<CompanyPortalPage />);

    expect(screen.getByText(/Coding interview practice by company/i)).toBeTruthy();
    expect(screen.getByText('Meta study plan')).toBeTruthy();
    expect(screen.getByText(/Two pointers on sorted arrays/i)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Topics to practice in order' })).toBeTruthy();
    // A suggested study order, not measured interview data: no shares, timings or rounds.
    expect(screen.queryByText(/% of prep time|of rounds|Historical|15 minutes/i)).toBeNull();
    expect(screen.getByText(/Start with a sorted array/)).toBeTruthy();

    // Halls come from the memory-room registry.
    expect(screen.getByText('Two Pointers Hall')).toBeTruthy();
    expect(screen.getByText('Sliding Window Gallery')).toBeTruthy();
    expect(screen.getByText('BFS Ripple Pool')).toBeTruthy();
  });

  it('falls back to Meta for a company query that names an object built-in', () => {
    for (const company of ['constructor', '__proto__', 'toString']) {
      window.history.replaceState({}, '', `/company-prep?company=${company}`);
      const view = render(<CompanyPortalPage />);
      expect(screen.getByText('Meta study plan')).toBeTruthy();
      view.unmount();
    }
  });

  it('names the guide each room actually draws, not a balance scale', () => {
    const { container } = render(<CompanyPortalPage />);
    // Topic level: Link's Array Avenue. Room level: Two Sum II is Leo with the rod rack.
    expect(screen.getAllByText(/Link · Array Avenue/).length).toBeGreaterThan(0);
    expect(container.textContent).toContain(
      'Two Sum II room — Leo, sorted rod rack + brass caliper',
    );
    expect(container.textContent).not.toMatch(/Balance Scale|Milo|Aria|Lyra|Kael|Silas|Vaughn/);
    expect(container.textContent).not.toMatch(/Guarantee|3D|1:12/);
  });

  it('reads every guide and district from the memory-language registry', () => {
    for (const company of Object.values(COMPANIES_DATA)) {
      for (const room of company.rooms) {
        const topic = memoryTopic(room.slug)!;
        expect(room.guide, `${company.id} ${room.title}`).toBe(topic.guide);
        expect(room.district, `${company.id} ${room.title}`).toBe(topic.district);
      }
    }
    // Trees are Bitty's Binary Tree Gardens.
    expect(COMPANIES_DATA.amazon!.rooms.find((r) => r.slug === 'trees')?.guide).toBe('Bitty');
  });

  it('switches companies when tab is clicked (e.g. Google)', () => {
    render(<CompanyPortalPage />);

    const googleTab = screen.getByRole('button', { name: /Google/i });
    fireEvent.click(googleTab);

    expect(screen.getByText('Google study plan')).toBeTruthy();
    expect(screen.getByText(/Topological sorting/i)).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Try Two Sum for Google prep' }).getAttribute('href'),
    ).toBe('/start?company=google&ref=company_portal#room');
  });

  it('sends every room card to the free room, keeping the company for attribution', () => {
    render(<CompanyPortalPage />);

    const walk = screen.getByRole('link', { name: 'Try the free room before Two Pointers Hall' });
    expect(walk.getAttribute('href')).toBe('/start?company=meta&ref=company_portal#room');
    expect(walk.textContent).toContain('Try the free room: Two Sum');
  });

  it('never names a room the free-room link will not open', () => {
    render(<CompanyPortalPage />);
    fireEvent.click(screen.getByRole('button', { name: /Bloomberg/i }));
    expect(screen.queryByRole('link', { name: /^Walk / })).toBeNull();
    const link = screen.getByRole('link', {
      name: 'Try the free room before Monotonic Stack Tower',
    });
    expect(new URL(link.getAttribute('href')!, 'https://x.test').searchParams.has('pattern')).toBe(
      false,
    );
  });
});
