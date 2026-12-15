/** @vitest-environment happy-dom */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MEMORY_DISTRICTS } from '@/lib/memory/memoryLanguage';
import { CERTIFICATION_RULES } from '@/store/persistence/certifications';
import {
  MemoryHouseShowcasePage,
  SHOWCASE_CANDIDATES,
  sampleCertification,
} from './MemoryHouseShowcasePage';

describe('MemoryHouseShowcasePage', () => {
  it('renders showcase candidates and allows inspecting a featured room', () => {
    render(<MemoryHouseShowcasePage />);

    expect(screen.getByRole('heading', { name: /bigo city memory house showcases/i })).toBeTruthy();
    expect(screen.getByText('Sarah Chen')).toBeTruthy();
    expect(screen.getByText('David Lin')).toBeTruthy();
    // Sample profiles are labelled as samples: no "verified" portfolio or landed offer.
    expect(screen.getByText(/illustrative sample profiles, not real candidates/i)).toBeTruthy();
    expect(screen.queryByText(/verified recall portfolios/i)).toBeNull();
    expect(screen.queryByText(/^Landed /)).toBeNull();

    const inspectBtn = screen.getByRole('button', { name: /inspect sarah chen's memory room/i });
    fireEvent.click(inspectBtn);

    expect(screen.getByTestId('showcase-modal')).toBeTruthy();
    // The featured room is described as drawn: Two Sum II is Leo with the rod rack.
    expect(screen.getByText(/Leo, sorted rod rack \+ brass caliper/)).toBeTruthy();

    const closeBtn = screen.getByRole('button', { name: /close inspection/i });
    fireEvent.click(closeBtn);

    expect(screen.queryByTestId('showcase-modal')).toBeNull();

    fireEvent.click(inspectBtn);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('showcase-modal')).toBeNull();
  });

  it('keeps sample profiles from reading as testimonials: no company or level', () => {
    const { container } = render(<MemoryHouseShowcasePage />);
    expect(container.textContent).not.toMatch(/\b(Meta|Google|Stripe)\b|\b[EL]\d\b/);
  });

  it('uses the real certification tiers, ranked by the numbers they show', () => {
    render(<MemoryHouseShowcasePage />);
    expect(screen.getAllByText(/^DSA (Foundations|Practitioner|Master)$/)).toHaveLength(3);
    const titles = CERTIFICATION_RULES.map((rule) => rule.title);
    const rank = (title: string) => titles.indexOf(title);
    for (const candidate of SHOWCASE_CANDIDATES) {
      expect(titles, candidate.id).toContain(candidate.certification);
    }
    const byRooms = [...SHOWCASE_CANDIDATES].sort((a, b) => a.roomsMastered - b.roomsMastered);
    for (let i = 1; i < byRooms.length; i += 1) {
      expect(rank(byRooms[i]!.certification)).toBeGreaterThanOrEqual(
        rank(byRooms[i - 1]!.certification),
      );
    }
    expect(screen.queryByText(/Memory Architect|Grandmaster/)).toBeNull();
    expect(sampleCertification(0, 0)).toBe('Working toward DSA Foundations');
  });

  it('names only registry districts', () => {
    const districts = new Set(MEMORY_DISTRICTS.map((d) => d.district));
    for (const candidate of SHOWCASE_CANDIDATES) {
      for (const district of candidate.districts)
        expect(districts.has(district), district).toBe(true);
    }
  });
});
