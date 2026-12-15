// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TopicJourney } from '../learningInsights';
import { DistrictMap } from './DistrictMap';

function journeys(): TopicJourney[] {
  return [
    {
      id: 'graphs',
      title: 'Graphs',
      total: 10,
      completed: 10,
      nextItemId: null,
      nextItemTitle: null,
    },
    { id: 'arrays', title: 'Arrays', total: 12, completed: 5, nextItemId: 'x', nextItemTitle: 'X' },
    {
      id: 'dynamic-programming',
      title: 'Dynamic programming',
      total: 8,
      completed: 0,
      nextItemId: null,
      nextItemTitle: null,
    },
  ];
}

describe('DistrictMap', () => {
  it('renders one district per journey with real counts in the accessible name', () => {
    render(<DistrictMap journeys={journeys()} dueByCourse={{}} onEnterMap={() => {}} />);
    expect(
      screen.getByRole('button', { name: 'Graphs — 10 of 10 complete. Open course map.' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Arrays — 5 of 12 complete. Open course map.' }),
    ).toBeTruthy();
  });

  it('marks a complete course with due reviews as fading, not mastered', () => {
    render(<DistrictMap journeys={journeys()} dueByCourse={{ graphs: 3 }} onEnterMap={() => {}} />);
    const card = screen.getByRole('button', {
      name: 'Graphs — 10 of 10 complete, 3 reviews due. Open course map.',
    });
    expect(card.getAttribute('data-state')).toBe('fading');
  });

  it('gives unlinked courses a neutral count instead of a borrowed guide', () => {
    render(<DistrictMap journeys={journeys()} dueByCourse={{}} onEnterMap={() => {}} />);
    const dp = screen.getByRole('button', {
      name: 'Dynamic programming — 0 of 8 complete. Open course map.',
    });
    expect(dp.getAttribute('data-state')).toBe('fresh');
    // Districts hold readings and quizzes too, so the label says "steps".
    expect(dp.textContent).toContain('8 steps');
    expect(dp.querySelector('.city-guide-mark')).toBeNull();
  });

  it('opens the course map on click', () => {
    const onEnterMap = vi.fn();
    render(<DistrictMap journeys={journeys()} dueByCourse={{}} onEnterMap={onEnterMap} />);
    fireEvent.click(
      screen.getByRole('button', { name: 'Arrays — 5 of 12 complete. Open course map.' }),
    );
    expect(onEnterMap).toHaveBeenCalledWith('arrays');
  });

  it('renders nothing for an empty catalog', () => {
    const { container } = render(
      <DistrictMap journeys={[]} dueByCourse={{}} onEnterMap={() => {}} />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('marks the dense row layout without dropping districts', () => {
    const { container } = render(
      <DistrictMap journeys={journeys()} dueByCourse={{}} onEnterMap={() => {}} dense />,
    );
    expect(container.querySelector('.city-districts')?.getAttribute('data-dense')).toBe('true');
    expect(screen.getAllByRole('button', { name: /Open course map/ })).toHaveLength(3);
  });

  it('keeps fading districts when the list is capped', () => {
    render(
      <DistrictMap
        journeys={journeys()}
        dueByCourse={{ graphs: 3 }}
        onEnterMap={() => {}}
        limit={1}
      />,
    );
    expect(
      screen.getByRole('button', {
        name: 'Graphs — 10 of 10 complete, 3 reviews due. Open course map.',
      }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Arrays/ })).toBeNull();
  });
});
