/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { memoryTopic } from '@/lib/memory/memoryLanguage';
import { ATLAS_STATIONS, BigOTransitAtlasPage } from './BigOTransitAtlasPage';

describe('BigOTransitAtlasPage', () => {
  it('renders transit atlas heading and default selected station', () => {
    render(<BigOTransitAtlasPage />);

    expect(screen.getByText(/BigO City Transit Atlas/i)).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Two Pointers Hall/i })).toBeTruthy();
    expect(screen.getByText(/Time: O\(N\)/i)).toBeTruthy();
    expect(screen.getByText(/Space: O\(1\)/i)).toBeTruthy();
  });

  it('selects station when clicked from the stations list', () => {
    render(<BigOTransitAtlasPage />);

    const bisectionBtn = screen.getByRole('button', { name: /Bisection Junction/i });
    fireEvent.click(bisectionBtn);

    expect(screen.getByRole('heading', { name: /Binary Search Staircase/i })).toBeTruthy();
    // Binary search runs on a sorted array: Link's Array Avenue (memory-language registry).
    expect(screen.getByText('Guide: Link · Array Avenue')).toBeTruthy();
    expect(screen.getByText(/Time: O\(log N\)/i)).toBeTruthy();

    // The per-pattern `/start` walk is retired: every station offers the free room.
    const walkBtn = screen.getByRole('link', { name: 'Try the free room: Two Sum' });
    expect(walkBtn.getAttribute('href')).toBe('/start?ref=big_o_atlas#room');
  });

  it('never promises a station its own room: the CTA is the free room everywhere', () => {
    render(<BigOTransitAtlasPage />);
    for (const station of [/Canal Central Beacon/i, /Weavers Crossroads/i, /Priority Overlook/i]) {
      fireEvent.click(screen.getByRole('button', { name: station }));
      expect(screen.queryByRole('link', { name: /^Walk / })).toBeNull();
      expect(
        screen.getByRole('link', { name: 'Try the free room: Two Sum' }).getAttribute('href'),
      ).toBe('/start?ref=big_o_atlas#room');
    }
  });

  it('exposes the map stations as options of one listbox', () => {
    render(<BigOTransitAtlasPage />);
    const map = screen.getByRole('listbox', { name: 'Stations on the map' });
    expect(map.querySelectorAll('[role="option"]')).toHaveLength(ATLAS_STATIONS.length);
  });

  it('keeps the station list, map, and details on the selected transit line', () => {
    render(<BigOTransitAtlasPage />);

    const logChip = screen.getByRole('button', { name: /Logarithmic Line O\(log N\)/i });
    fireEvent.click(logChip);

    expect(screen.getByText(/Stations on this Network \(1\)/i)).toBeTruthy();
    expect(screen.getAllByRole('option')).toEqual([
      screen.getByRole('option', { name: /Bisection Junction/i, selected: true }),
    ]);
    expect(screen.getByRole('button', { name: /Bisection Junction/i, pressed: true })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Binary Search Staircase' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'All Lines' }));

    expect(screen.getAllByRole('option')).toHaveLength(ATLAS_STATIONS.length);
    expect(screen.getByRole('heading', { name: 'Two Pointers Hall' })).toBeTruthy();
  });

  it('offers only lines that have a station to filter by', () => {
    render(<BigOTransitAtlasPage />);
    // No station rides the exponential line; its chip emptied the list.
    expect(screen.queryByRole('button', { name: /Exponential Express/i })).toBeNull();
    for (const chip of screen
      .getByRole('toolbar', { name: 'Transit line filter' })
      .querySelectorAll('button:not(:first-child)')) {
      fireEvent.click(chip);
      expect(screen.queryByText(/Stations on this Network \(0\)/i)).toBeNull();
      fireEvent.click(chip);
    }
  });

  it('reads every guide and district from the registry, with no guarantee or 3D claim', () => {
    const { container } = render(<BigOTransitAtlasPage />);
    for (const station of ATLAS_STATIONS) {
      const topic = memoryTopic(station.slug === 'dp' ? 'dynamic-programming' : station.slug)!;
      expect(station.guide, station.id).toBe(topic.guide);
      expect(station.district, station.id).toBe(topic.district);
    }
    // The Two Pointers station is Link's Array Avenue, not Ness and a balance scale.
    expect(screen.getByText('Guide: Link · Array Avenue')).toBeTruthy();
    expect(container.textContent).not.toMatch(/Guarantee|3D|1:12|Ness/);
  });
});
