// @vitest-environment happy-dom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryHouseAddress } from './memoryHouseModel';
import { PegHeartScene } from './PegHeartScene';
import { PegScene } from './PegScene';
import { PegObjectStudio } from './PegObjectStudio';
import { pegById } from './pegs';

const heart = pegById('n3')!.options.find((option) => option.glyph === 'heart')!;

function storyMoment(root: ParentNode): string | null {
  return (
    root.querySelector('[data-heart-moment]')?.getAttribute('data-heart-moment') ??
    root.querySelector('[data-story-moment]')?.getAttribute('data-story-moment') ??
    root.querySelector('[data-scene-moment]')?.getAttribute('data-scene-moment') ??
    null
  );
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the Heart memory story', () => {
  it('shows a complete memorable tableau while keeping isolated artwork intact', () => {
    const { container, rerender } = render(
      <PegHeartScene
        id="heart-tableau"
        moment="reveal"
        roomIndex={memoryHouseAddress(heart).roomIndex}
      />,
    );
    expect(container.querySelector('[data-heart-moment]')?.getAttribute('data-heart-moment')).toBe(
      'reveal',
    );
    expect(container.querySelector('[data-heart-spare]')?.getAttribute('opacity')).toBe('1');
    expect(container.querySelector('[data-scene-reaction="astonished"]')).not.toBeNull();
    expect(container.querySelector('[data-scene-depth="hallway"]')).not.toBeNull();
    expect(
      Array.from(container.querySelectorAll('[data-room-prop]'), (element) =>
        element.getAttribute('data-room-prop'),
      ).sort(),
    ).toEqual(['hammer']);
    rerender(<PegScene option={heart} isolated />);
    expect(
      container.querySelector('[data-heart-moment], [data-room-prop], [data-city-character]'),
    ).toBeNull();
    expect(container.querySelector('.peg-art__subject')).not.toBeNull();
  });

  it('plays wind-up, impact and reveal, and manual moments stop playback', () => {
    vi.useFakeTimers();
    const { container } = render(<PegObjectStudio option={heart} />);
    fireEvent.click(screen.getByRole('button', { name: 'Replay the scene' }));
    const currentMoment = () => storyMoment(container);
    expect(currentMoment()).toBe('windup');
    expect(
      (screen.getByRole('button', { name: 'Download SVG' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    act(() => vi.advanceTimersByTime(1800));
    expect(currentMoment()).toBe('impact');
    const heartImpact = container.querySelector('[data-heart-impact]');
    if (heartImpact) expect(heartImpact.getAttribute('opacity')).toBe('1');
    act(() => vi.advanceTimersByTime(1800));
    expect(currentMoment()).toBe('reveal');
    act(() => vi.advanceTimersByTime(1800));
    expect(screen.getByRole('button', { name: 'Replay the scene' })).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Download SVG' }) as HTMLButtonElement).disabled,
    ).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Replay the scene' }));
    fireEvent.click(screen.getByRole('button', { name: '2. Crack!' }));
    act(() => vi.advanceTimersByTime(6000));
    expect(currentMoment()).toBe('impact');
    expect(screen.getByRole('button', { name: 'Replay the scene' })).toBeTruthy();
  });

  it('cancels playback on closing, isolation, backgrounding, or a changed object', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<PegObjectStudio option={heart} />);
    fireEvent.click(screen.getByRole('button', { name: 'Replay the scene' }));
    fireEvent(container.querySelector('details')!, new Event('toggle'));
    act(() => vi.advanceTimersByTime(6000));
    expect(storyMoment(container)).toBe('windup');
    expect(screen.getByRole('button', { name: 'Replay the scene' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Replay the scene' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Object only' }));
    expect(container.querySelector('[data-heart-moment], [data-story-moment]')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Object only' }));
    fireEvent.click(screen.getByRole('button', { name: 'Replay the scene' }));
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    fireEvent(document, new Event('visibilitychange'));
    act(() => vi.advanceTimersByTime(6000));
    expect(storyMoment(container)).toBe('windup');
    expect(screen.getByRole('button', { name: 'Replay the scene' })).toBeTruthy();
    rerender(<PegObjectStudio option={pegById('n0')!.options[0]!} />);
    expect(container.querySelector('[data-heart-moment]')).toBeNull();
    expect(storyMoment(container)).toBe('reveal');
    expect(screen.getByRole('button', { name: 'Replay the scene' })).toBeTruthy();
  });

  it('gives repeated Heart scenes independent, self-contained paint references', () => {
    const { container } = render(
      <>
        <PegHeartScene
          id="heart-a"
          moment="reveal"
          roomIndex={memoryHouseAddress(heart).roomIndex}
        />
        <PegHeartScene
          id="heart-b"
          moment="reveal"
          roomIndex={memoryHouseAddress(heart).roomIndex}
        />
      </>,
    );
    const allIds = Array.from(container.querySelectorAll('[id]'), (element) => element.id);
    expect(new Set(allIds).size).toBe(allIds.length);
    for (const scene of container.querySelectorAll('.peg-art__drawing')) {
      const ids = new Set(Array.from(scene.querySelectorAll('[id]'), (element) => element.id));
      for (const element of scene.querySelectorAll('*')) {
        for (const attribute of element.attributes) {
          for (const match of attribute.value.matchAll(/url\(#([^)]*)\)/g))
            expect(ids.has(match[1]!)).toBe(true);
        }
      }
    }
  });
});
