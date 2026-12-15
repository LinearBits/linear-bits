// @vitest-environment happy-dom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryHouseStudio } from './MemoryHouseStudio';
import { MEMORY_HOUSE_ROUTE, memoryHouseAddress } from './memoryHouseModel';
import { ALL_PEGS, pegById } from './pegs';

const choices = Object.fromEntries(ALL_PEGS.map((peg) => [peg.id, peg.options[0]!.id]));
afterEach(() => vi.useRealTimers());

function detailMoment(root: ParentNode): string | null {
  const detail = root.querySelector('[data-house-view="detail"]');
  if (!detail) return null;
  return (
    detail.querySelector('[data-story-moment]')?.getAttribute('data-story-moment') ??
    detail.querySelector('[data-heart-moment]')?.getAttribute('data-heart-moment') ??
    detail.querySelector('[data-scene-moment]')?.getAttribute('data-scene-moment') ??
    null
  );
}

describe('the fixed memory house', () => {
  it('gives all 36 symbols a unique address that survives picture changes', () => {
    expect(MEMORY_HOUSE_ROUTE).toHaveLength(36);
    expect(
      new Set(MEMORY_HOUSE_ROUTE.map((entry) => `${entry.roomIndex}:${entry.placeIndex}`)).size,
    ).toBe(36);
    expect(MEMORY_HOUSE_ROUTE.map((entry) => entry.symbol).join('')).toBe(
      '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    );
    for (const peg of ALL_PEGS)
      for (const option of peg.options) {
        expect(memoryHouseAddress(option).pegId, option.id).toBe(peg.id);
      }
  });

  it('keeps empty places empty and chooses a picture for the exact address', () => {
    const onChoose = vi.fn();
    const { container, rerender } = render(
      <MemoryHouseStudio choices={{}} language="en" active disabled={false} onChoose={onChoose} />,
    );
    expect(container.querySelectorAll('[data-story-glyph]')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Choose picture' }));
    expect(onChoose).toHaveBeenCalledWith('n0', expect.any(HTMLButtonElement));
    rerender(
      <MemoryHouseStudio
        choices={choices}
        language="en"
        active
        disabled={false}
        onChoose={onChoose}
      />,
    );
    const room = container.querySelector('[data-house-view="room"]')!;
    expect(room.querySelectorAll('[data-house-locus]')).toHaveLength(6);
    expect(room.querySelectorAll('[data-house-room]')).toHaveLength(1);
    expect(
      container.querySelector('[data-house-view="detail"]')!.querySelectorAll('[data-house-locus]'),
    ).toHaveLength(1);
    expect(screen.getByRole('heading', { name: pegById('n0')!.options[0]!.name })).toBeTruthy();
  });

  it('walks all 36 places in order and completes only at the last place', () => {
    render(
      <MemoryHouseStudio choices={{}} language="en" active disabled={false} onChoose={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Walk the house' }));
    for (let index = 0; index < 36; index++) {
      expect(screen.getByText(`Place ${index + 1} of 36`)).toBeTruthy();
      expect(screen.queryByText('Back at the front door')).toBeNull();
      const plan = screen.getByRole('navigation', { name: 'Choose a room' });
      for (const button of within(plan).getAllByRole('button'))
        expect((button as HTMLButtonElement).disabled).toBe(true);
      fireEvent.click(
        screen.getByRole('button', {
          name: index === 35 ? 'Finish walk' : 'Next place',
        }),
      );
    }
    expect(screen.getByText('Back at the front door')).toBeTruthy();
    expect(screen.getByText(/Choose pictures to give these addresses/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Next place' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Walk again' }));
    expect(screen.getByRole('button', { name: 'Next place' })).toBeTruthy();
  });

  it('hands keyboard focus on when a walk ends, instead of dropping it with the footer', () => {
    render(
      <MemoryHouseStudio choices={{}} language="en" active disabled={false} onChoose={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Walk the house' }));
    fireEvent.click(screen.getByRole('button', { name: 'End walk' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Walk the house' }));

    fireEvent.click(screen.getByRole('button', { name: 'Walk the house' }));
    for (let index = 0; index < 36; index++) {
      fireEvent.click(
        screen.getByRole('button', { name: index === 35 ? 'Finish walk' : 'Next place' }),
      );
    }
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Walk again' }));
  });

  it('keeps a walk going when the house asks for the place on screen', () => {
    const props = { choices: {}, language: 'en' as const, active: true, disabled: false };
    const { rerender } = render(<MemoryHouseStudio {...props} onChoose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Walk the house' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next place' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next place' }));
    expect(screen.getByText('Place 3 of 36')).toBeTruthy();
    rerender(<MemoryHouseStudio {...props} requestedPegId="n2" onChoose={vi.fn()} />);
    expect(screen.getByText('Place 3 of 36')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next place' })).toBeTruthy();
    rerender(<MemoryHouseStudio {...props} requestedPegId="a" onChoose={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Next place' })).toBeNull();
  });

  it('conceals objects and names until recall reveal, and resets on the next address', () => {
    const { container } = render(
      <MemoryHouseStudio
        choices={choices}
        language="en"
        active
        disabled={false}
        onChoose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Walk from memory' }));
    expect(container.querySelector('[data-story-glyph]')).toBeNull();
    expect(screen.queryByRole('heading', { name: pegById('n0')!.options[0]!.name })).toBeNull();
    expect((screen.getByRole('button', { name: 'Next place' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reveal this memory' }));
    expect(
      container.querySelector('[data-house-view="room"]')!.querySelectorAll('[data-story-glyph]'),
    ).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Next place' }));
    expect(container.querySelector('[data-story-glyph]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Reveal this memory' })).toBeTruthy();
  });

  it('recalls only chosen pictures in house order and completes after the last one', () => {
    const sparseChoices = Object.fromEntries(
      ['n2', 'a', 'c'].map((id) => [id, pegById(id)!.options[0]!.id]),
    );
    const props = { language: 'en' as const, active: true, disabled: false, onChoose: vi.fn() };
    const { rerender } = render(<MemoryHouseStudio {...props} choices={{}} />);
    expect(
      (screen.getByRole('button', { name: 'Walk from memory' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    rerender(<MemoryHouseStudio {...props} choices={sparseChoices} />);
    fireEvent.click(screen.getByRole('button', { name: 'Walk from memory' }));
    expect(screen.getByText('Place 3 of 36')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal this memory' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next place' }));
    expect(screen.getByText('Place 11 of 36')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous place' }));
    expect(screen.getByText('Place 3 of 36')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal this memory' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next place' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reveal this memory' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next place' }));
    expect(screen.getByText('Place 13 of 36')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal this memory' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish walk' }));
    expect(screen.getByText('Pictures recalled')).toBeTruthy();
    expect(screen.getByText(/recalled all 3 pictures/)).toBeTruthy();
  });

  it('stops replay when leaving the tab or changing the active picture', () => {
    vi.useFakeTimers();
    const onChoose = vi.fn();
    const { container, rerender } = render(
      <MemoryHouseStudio
        choices={choices}
        language="en"
        active
        disabled={false}
        onChoose={onChoose}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Replay the scene' }));
    act(() => vi.advanceTimersByTime(1800));
    expect(detailMoment(container)).toBe('impact');
    const activeNodeCount = container.querySelectorAll('*').length;
    rerender(
      <MemoryHouseStudio
        choices={choices}
        language="en"
        active={false}
        disabled={false}
        onChoose={onChoose}
      />,
    );
    act(() => vi.advanceTimersByTime(5000));
    expect(container.querySelectorAll('[data-house-view]')).toHaveLength(0);
    expect(activeNodeCount - container.querySelectorAll('*').length).toBeGreaterThan(100);
    rerender(
      <MemoryHouseStudio
        choices={choices}
        language="en"
        active
        disabled={false}
        onChoose={onChoose}
      />,
    );
    expect(detailMoment(container)).toBe('impact');
    fireEvent.click(screen.getByRole('button', { name: 'Replay the scene' }));
    rerender(
      <MemoryHouseStudio
        choices={{ ...choices, n0: pegById('n0')!.options[1]!.id }}
        language="en"
        active
        disabled={false}
        onChoose={onChoose}
      />,
    );
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByRole('button', { name: 'Replay the scene' })).toBeTruthy();
    expect(detailMoment(container)).toBe('reveal');
  });
});
