/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AnimationsEditor, animationsError } from './AnimationsEditor';

describe('animationsError', () => {
  it('rejects a blank id rather than letting the save substitute the problem id', () => {
    expect(animationsError([{ animationId: '', isDefault: true, sortOrder: 0 }])).toMatch(
      /needs an ID/,
    );
    expect(animationsError([{ animationId: 'bfs-alt', isDefault: true, sortOrder: 0 }])).toBeNull();
  });

  it('rejects duplicate ids', () => {
    expect(
      animationsError([
        { animationId: 'bfs', isDefault: true, sortOrder: 0 },
        { animationId: 'bfs', isDefault: false, sortOrder: 1 },
      ]),
    ).toBe('Duplicate animation ID: bfs');
  });
});

describe('AnimationsEditor', () => {
  it('marks the offending row so the operator sees which variant blocks the save', () => {
    render(
      <AnimationsEditor
        problemId="problem-a"
        animations={[
          { animationId: 'problem-a', isDefault: true, sortOrder: 0 },
          { animationId: '', isDefault: false, sortOrder: 1 },
        ]}
        onChange={vi.fn()}
      />,
    );

    expect(screen.getByText('Required')).toBeTruthy();
  });

  it('flags an id the animation manifest does not know', () => {
    render(
      <AnimationsEditor
        problemId="two-sum-sorted"
        animations={[
          { animationId: 'two-sum-sorted', isDefault: true, sortOrder: 0 },
          { animationId: 'two-sum-sortd', isDefault: false, sortOrder: 1 },
        ]}
        onChange={vi.fn()}
      />,
    );

    expect(screen.getAllByText('Not in the animation manifest — check the ID')).toHaveLength(1);
  });

  it('names the default-variant toggle and reports its pressed state', () => {
    render(
      <AnimationsEditor
        problemId="problem-a"
        animations={[
          { animationId: 'problem-a', isDefault: true, sortOrder: 0 },
          { animationId: 'alt', isDefault: false, sortOrder: 1 },
        ]}
        onChange={vi.fn()}
      />,
    );
    const toggles = screen.getAllByRole('button', { name: 'Mark default variant' });
    expect(toggles.map((toggle) => toggle.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
  });

  it('seeds a new variant with a blank id instead of duplicating the problem id', () => {
    const onChange = vi.fn();
    render(
      <AnimationsEditor
        problemId="problem-a"
        animations={[{ animationId: 'problem-a', isDefault: true, sortOrder: 0 }]}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Variant' }));
    expect(onChange).toHaveBeenCalledWith([
      { animationId: 'problem-a', isDefault: true, sortOrder: 0 },
      { animationId: '', label: '', isDefault: false, sortOrder: 1 },
    ]);
  });
});
