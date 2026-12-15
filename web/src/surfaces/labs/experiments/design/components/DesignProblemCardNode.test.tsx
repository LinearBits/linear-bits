/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DesignProblemCardNode } from './DesignProblemCardNode';
import { DESIGN_PROBLEMS } from '@/content/designProblems';

describe('DesignProblemCardNode', () => {
  afterEach(() => {
    cleanup();
  });

  const testProblem = DESIGN_PROBLEMS[0]!; // 'prep-design-amount-of-new-area-painted-each-day'

  const mockNodeProps = {
    id: 'test-card-1',
    data: {
      index: '01',
      problem: testProblem,
    },
    type: 'design-problem-card' as const,
    selected: false,
    zIndex: 0,
    isConnectable: false,
    positionAbsoluteX: 0,
    positionAbsoluteY: 0,
    dragging: false,
    selectable: false,
    deletable: false,
    draggable: false,
  };

  it('renders card title, index, family, difficulty and run controls', () => {
    render(<DesignProblemCardNode {...mockNodeProps} />);

    expect(screen.getByText('01')).toBeTruthy();
    expect(screen.getByText(testProblem.title)).toBeTruthy();
    expect(screen.getByText(new RegExp(testProblem.family, 'i'))).toBeTruthy();
    expect(screen.getByText(/1\/6/)).toBeTruthy();

    expect(
      screen.getByRole('button', { name: new RegExp(`Run ${testProblem.title}`, 'i') }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', {
        name: new RegExp(`Previous step for ${testProblem.title}`, 'i'),
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: new RegExp(`Next step for ${testProblem.title}`, 'i') }),
    ).toBeTruthy();
  });

  it('allows stepping forward and backward using controls', () => {
    render(<DesignProblemCardNode {...mockNodeProps} />);

    const nextBtn = screen.getByRole('button', {
      name: new RegExp(`Next step for ${testProblem.title}`, 'i'),
    });
    fireEvent.click(nextBtn);
    expect(screen.getByText('2/6')).toBeTruthy();

    const prevBtn = screen.getByRole('button', {
      name: new RegExp(`Previous step for ${testProblem.title}`, 'i'),
    });
    fireEvent.click(prevBtn);
    expect(screen.getByText('1/6')).toBeTruthy();
  });

  it('allows clicking step pips to jump directly to any step', () => {
    render(<DesignProblemCardNode {...mockNodeProps} />);

    const step4Pip = screen.getByRole('button', { name: 'Step 4 of 6' });
    fireEvent.click(step4Pip);

    expect(screen.getByText('4/6')).toBeTruthy();
  });
});
