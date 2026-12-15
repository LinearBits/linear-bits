// @vitest-environment happy-dom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CityGuideMark } from './CityGuideMark';

describe('CityGuideMark', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders the portrait image, aria-hidden by contract', () => {
    const { container } = render(<CityGuideMark guideId="dex" />);
    const mark = container.querySelector('.city-guide-mark');
    expect(mark?.getAttribute('aria-hidden')).toBe('true');
    expect(mark?.querySelector('img')).toBeTruthy();
    expect(mark?.querySelector('.city-guide-mark__sigil')).toBeNull();
  });

  it('falls back to the district sigil when the portrait fails to load', () => {
    const { container } = render(<CityGuideMark guideId="dex" />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.city-guide-mark__sigil')).toBeTruthy();
  });

  it('honours the size variant', () => {
    const { container } = render(<CityGuideMark guideId="tya" size="lg" />);
    expect(container.querySelector('.city-guide-mark')?.getAttribute('data-size')).toBe('lg');
  });

  it('shows the guide description when the avatar is hovered', () => {
    vi.useFakeTimers();
    const { container } = render(<CityGuideMark guideId="dex" />);
    fireEvent.mouseEnter(container.querySelector('.char-avatar-popover')!);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.getByRole('tooltip').textContent).toMatch(/invisible connections/);
  });

  it('stays quiet when the hint is turned off', () => {
    vi.useFakeTimers();
    const { container } = render(<CityGuideMark guideId="dex" hint={false} />);
    expect(container.querySelector('.char-avatar-popover')).toBeNull();
  });
});
