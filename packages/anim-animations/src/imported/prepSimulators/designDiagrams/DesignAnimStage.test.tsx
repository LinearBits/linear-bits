import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DesignAnimStage, hasDesignAnimation } from './DesignAnimStage';

describe('DesignAnimStage', () => {
  afterEach(() => {
    cleanup();
  });

  it('correctly reports available animations via hasDesignAnimation', () => {
    expect(hasDesignAnimation('prep-design-lru-cache')).toBe(true);
    expect(hasDesignAnimation('prep-design-find-median-from-data-stream')).toBe(true);
    expect(hasDesignAnimation('non-existent-problem')).toBe(false);
    expect(hasDesignAnimation(undefined)).toBe(false);
  });

  it('renders transport controls for an existing design animation', () => {
    render(<DesignAnimStage problemId="prep-design-lru-cache" title="LRU Cache" />);

    // Check transport controls
    expect(screen.getByRole('button', { name: /Pause animation|Play animation/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Previous step/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Next step/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Restart animation/i })).toBeTruthy();

    // Check stepper pips
    const pips = screen.getAllByRole('button', { name: /Jump to step/i });
    expect(pips.length).toBe(6);

    // Check speed input
    expect(screen.getByLabelText(/Animation speed/i)).toBeTruthy();
  });

  it('allows clicking step pips to jump between steps', () => {
    render(<DesignAnimStage problemId="prep-design-lru-cache" title="LRU Cache" />);

    const step3Pip = screen.getByRole('button', { name: 'Jump to step 3' });
    fireEvent.click(step3Pip);

    expect(screen.getByText('3/6')).toBeTruthy();
  });

  it('allows stepping forward and backward', () => {
    render(<DesignAnimStage problemId="prep-design-lru-cache" title="LRU Cache" />);

    // Jump to step 1 (index 0)
    fireEvent.click(screen.getByRole('button', { name: 'Jump to step 1' }));
    expect(screen.getByText('1/6')).toBeTruthy();

    // Step forward
    const nextBtn = screen.getByRole('button', { name: /Next step/i });
    fireEvent.click(nextBtn);
    expect(screen.getByText('2/6')).toBeTruthy();

    // Step backward
    const prevBtn = screen.getByRole('button', { name: /Previous step/i });
    fireEvent.click(prevBtn);
    expect(screen.getByText('1/6')).toBeTruthy();
  });

  it('handles play and pause toggles', () => {
    render(<DesignAnimStage problemId="prep-design-lru-cache" title="LRU Cache" />);

    const toggleBtn = screen.getByRole('button', { name: /Pause animation|Play animation/i });
    const initialPressed = toggleBtn.getAttribute('aria-pressed');

    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute('aria-pressed')).not.toBe(initialPressed);
  });
});
