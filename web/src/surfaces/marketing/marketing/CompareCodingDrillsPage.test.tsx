/** @vitest-environment happy-dom */

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CompareCodingDrillsPage } from './CompareCodingDrillsPage';

describe('CompareCodingDrillsPage', () => {
  it('compares practice approaches and links to a plan', () => {
    render(<CompareCodingDrillsPage />);

    expect(screen.getByRole('heading', { name: /problem drills vs\. memory rooms/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /^problem drills$/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /^memory rooms$/i })).toBeTruthy();

    expect(screen.getByText(/revisit a room and solve from memory/i)).toBeTruthy();
    expect(screen.getByText(/repeat problems on your schedule/i)).toBeTruthy();

    const cta = screen.getByRole('link', { name: /try the two sum room/i });
    expect(cta.getAttribute('href')).toBe('/start?utm_source=comparison_page#room');
  });
});
