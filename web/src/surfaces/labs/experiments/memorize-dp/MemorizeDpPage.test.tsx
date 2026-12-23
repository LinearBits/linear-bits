/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import {
  addMemorizeDpNote,
  createEmptyMemorizeDpState,
  setMemorizeDpLastCard,
  writeMemorizeDpState,
} from './memorizeDpState';
import { MemorizeDpPage } from './MemorizeDpPage';

describe('MemorizeDpPage', () => {
  let runtime = createTestRuntime();
  const renderPage = () =>
    render(
      <RuntimeProvider runtime={runtime}>
        <MemorizeDpPage onBack={vi.fn()} />
      </RuntimeProvider>,
    );

  beforeEach(() => {
    runtime = createTestRuntime();
    localStorage.clear();
    writeMemorizeDpState(runtime, createEmptyMemorizeDpState());
    window.history.replaceState({}, '', '/experiments/memorize-dp');
  });

  it('turns each pattern into a swipeable state-transition-base recipe', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Memorize DP' })).toBeTruthy();
    expect(screen.getByText('Climbing Stairs')).toBeTruthy();
    expect(screen.getByText('01 · State')).toBeTruthy();
    expect(screen.getByText('02 · Transition')).toBeTruthy();
    expect(screen.getByText('03 · Base cases')).toBeTruthy();
    const climbingScene = screen.getByRole('button', { name: /Climbing Stairs:/ });
    expect(climbingScene.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(climbingScene);
    expect(climbingScene.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Next DP memory card' }));
    expect(screen.getByText('Decode Ways')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Decode Ways:/ })).toBeTruthy();

    const deck = screen.getByRole('region', { name: 'Dynamic programming memory deck' });
    fireEvent.pointerDown(deck, { clientX: 280 });
    fireEvent.pointerUp(deck, { clientX: 120 });
    expect(screen.getByText('Word Break')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Grids/ }));
    expect(screen.getByText('Unique Paths')).toBeTruthy();
    expect(screen.getByLabelText('Unique Paths visual memory anchor')).toBeTruthy();
  });

  it('adds and removes a persistent personal memory card from the bottom composer', () => {
    renderPage();

    fireEvent.change(screen.getByLabelText('Anchor name'), {
      target: { value: 'My off-by-one check' },
    });
    fireEvent.change(screen.getByLabelText('What should future-you remember?'), {
      target: { value: 'Draw the empty prefix row before trusting a string table.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add to my deck' }));

    expect(screen.getByText('My off-by-one check')).toBeTruthy();
    expect(screen.getByText('Your custom memory card')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove card' }));
    expect(screen.queryByText('My off-by-one check')).toBeNull();
  });

  it('returns to the last viewed personal card after a reload', () => {
    const next = addMemorizeDpNote(
      runtime,
      { title: 'Last card', body: 'Resume from my own anchor.' },
      100,
    );
    const note = next.notes[0];
    if (!note) throw new Error('Expected a stored note');
    setMemorizeDpLastCard(runtime, `note:${note.id}`);

    renderPage();
    expect(screen.getByText('Last card')).toBeTruthy();
    expect(screen.getByText('Card 17 of 17')).toBeTruthy();
  });

  it('opens the card from a deep link and updates the URL when navigating', () => {
    window.history.replaceState({}, '', '/experiments/memorize-dp/card/coin-change');
    renderPage();

    expect(screen.getByRole('heading', { name: 'Coin Change' })).toBeTruthy();
    expect(window.location.pathname).toBe('/experiments/memorize-dp/card/coin-change');

    fireEvent.click(screen.getByRole('button', { name: 'Next DP memory card' }));
    expect(screen.getByRole('heading', { name: 'House Robber' })).toBeTruthy();
    expect(window.location.pathname).toBe('/experiments/memorize-dp/card/house-robber');

    act(() => {
      window.history.pushState({}, '', '/experiments/memorize-dp/card/coin-change');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByRole('heading', { name: 'Coin Change' })).toBeTruthy();
  });
});
