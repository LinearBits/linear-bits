/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChessPuzzlePage } from './ChessPuzzlePage';
import { createEmptyChessPuzzleState, writeChessPuzzleState } from './chessPuzzleState';

describe('ChessPuzzlePage', () => {
  beforeEach(() => {
    localStorage.clear();
    writeChessPuzzleState(createEmptyChessPuzzleState());
    window.history.replaceState({}, '', '/experiments/chess-puzzle');
  });

  it('turns a study into an accessible, correctable board interaction', () => {
    render(<ChessPuzzlePage onBack={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Chess tactics' })).toBeTruthy();
    expect(screen.getByRole('grid', { name: /Chessboard: Back-rank bolt/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('gridcell', { name: 'White rook on e1' }));
    fireEvent.click(screen.getByRole('gridcell', { name: 'Empty e7' }));
    expect(screen.getByText(/Not this time/)).toBeTruthy();

    fireEvent.click(screen.getByRole('gridcell', { name: 'Black rook on e8' }));
    expect(screen.getByText(/Puzzle solved/)).toBeTruthy();
    expect(screen.getByText(/Rxe8#/)).toBeTruthy();
  });

  it('supports keyboard selection and moving through a multi-step line', () => {
    render(<ChessPuzzlePage onBack={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Next chess puzzle' }));
    expect(screen.getByRole('heading', { name: 'Royal fork' })).toBeTruthy();

    const knight = screen.getByRole('gridcell', { name: 'White knight on e4' });
    fireEvent.keyDown(knight, { key: 'Enter' });
    expect(knight.getAttribute('aria-pressed')).toBe('true');
    fireEvent.keyDown(screen.getByRole('gridcell', { name: 'Empty f6' }), { key: 'Enter' });
    expect(screen.getByText(/Kh8 is the reply/)).toBeTruthy();

    fireEvent.click(screen.getByRole('gridcell', { name: 'White knight on f6' }));
    fireEvent.click(screen.getByRole('gridcell', { name: 'Black queen on d7' }));
    expect(screen.getByText(/Puzzle solved/)).toBeTruthy();
  });

  it('does not start keyboard focus on the piece the solution moves', () => {
    render(<ChessPuzzlePage onBack={vi.fn()} />);

    const tabStops = screen.getAllByRole('gridcell').filter((cell) => cell.tabIndex === 0);
    expect(tabStops).toHaveLength(1);
    expect(tabStops[0]?.getAttribute('aria-label')).toBe('White king on g1');
  });

  it('reveals progressive hints, flips the board, and resets a solved position', () => {
    render(<ChessPuzzlePage onBack={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Reveal next hint' }));
    expect(screen.getAllByText(/Begin with checks/)).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Flip chessboard' }));
    expect(screen.getByRole('gridcell', { name: 'White rook on e1' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reset puzzle' }));
    expect(screen.getByText(/Fresh board/)).toBeTruthy();
  });

  it('opens the puzzle from a deep link and updates the URL when navigating', () => {
    window.history.replaceState({}, '', '/experiments/chess-puzzle/study/royal-fork');
    render(<ChessPuzzlePage onBack={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Royal fork' })).toBeTruthy();
    expect(window.location.pathname).toBe('/experiments/chess-puzzle/study/royal-fork');

    fireEvent.click(screen.getByRole('button', { name: 'Previous chess puzzle' }));
    expect(screen.getByRole('heading', { name: 'Back-rank bolt' })).toBeTruthy();
    expect(window.location.pathname).toBe('/experiments/chess-puzzle/study/back-rank-bolt');

    act(() => {
      window.history.pushState({}, '', '/experiments/chess-puzzle/study/royal-fork');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByRole('heading', { name: 'Royal fork' })).toBeTruthy();
  });
});
