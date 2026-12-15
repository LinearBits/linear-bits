/** @vitest-environment happy-dom */

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CompareCodingDrillsPage } from './CompareCodingDrillsPage';

describe('CompareCodingDrillsPage', () => {
  it('compares practice approaches and links to a plan', () => {
    render(<CompareCodingDrillsPage />);

    expect(screen.getByRole('heading', { name: /problem drills vs\. memory rooms/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /^problem drills$/i })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /linearbits spatial memory palace/i })).toBeTruthy();

    expect(screen.getByText(/scheduled notes-away rebuilds/i)).toBeTruthy();
    expect(screen.getByText(/repeat problems on your schedule/i)).toBeTruthy();

    const cta = screen.getByRole('link', { name: /explore a practice plan/i });
    expect(cta.getAttribute('href')).toContain('pace=sprint');
  });
});
