// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { templateForLanguage } from '@/domain/learn/patternTemplatesMultiLang';
import { AtlasModeSwitcher } from './AtlasModeSwitcher';
import { ConstraintCalculatorWidget } from './ConstraintCalculatorWidget';
import { PatternFlashTest } from './PatternFlashTest';
import { SyllabusInterviewBar } from '../courses/SyllabusInterviewBar';
import { DSA_ROADMAP_ID, PATTERN_FLOWCHART_ID } from './CatalogGraph';

describe('Milestone 6 Course Map, Pattern Flowchart & Syllabus features', () => {
  it('switches between Courses, DSA Roadmap, and Pattern Flowchart via AtlasModeSwitcher', () => {
    const onSelect = vi.fn();
    render(<AtlasModeSwitcher selectedId="" onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('tab', { name: 'DSA Roadmap' }));
    expect(onSelect).toHaveBeenCalledWith(DSA_ROADMAP_ID);

    fireEvent.click(screen.getByRole('tab', { name: 'Pattern Flowchart' }));
    expect(onSelect).toHaveBeenCalledWith(PATTERN_FLOWCHART_ID);
  });

  it('computes safe vs TLE complexities interactively in ConstraintCalculatorWidget', () => {
    render(<ConstraintCalculatorWidget />);
    const input = screen.getByLabelText('Maximum input constraint n');

    fireEvent.change(input, { target: { value: '20' } });
    expect(screen.getByText(/O\(2\^n\) or O\(n!\)/)).toBeTruthy();

    fireEvent.change(input, { target: { value: '10^9' } });
    expect(screen.getByText(/O\(log n\) or O\(√n\)/)).toBeTruthy();
  });

  it('supplies Go, TypeScript, and Java skeleton templates for core patterns', () => {
    const goBinary = templateForLanguage('res-binary-search', 'python-fallback', 'go');
    expect(goBinary.fallbackToDefault).toBe(false);
    expect(goBinary.code).toContain('lo, hi := 0');

    const javaWindow = templateForLanguage('res-sliding-window', 'python-fallback', 'java');
    expect(javaWindow.code).toContain('Map<Character, Integer>');
  });

  it('grades answers and links to template inside PatternFlashTest', () => {
    const onInspect = vi.fn();
    render(<PatternFlashTest onInspectPattern={onInspect} />);

    fireEvent.click(screen.getByRole('button', { name: 'Sliding Window' }));
    expect(screen.getByText('Spot on!')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Open template' }));
    expect(onInspect).toHaveBeenCalledWith('res-sliding-window');
  });

  it('computes remaining study time and toggles Interview Essentials in SyllabusInterviewBar', () => {
    const onApply = vi.fn();
    const onReset = vi.fn();
    render(
      <SyllabusInterviewBar
        visibleCards={[
          { refId: 'p1', kind: 'problem', status: 'available' } as never,
          { refId: 'l1', kind: 'lesson', status: 'available' } as never,
        ]}
        material="all"
        focus="all"
        hideDone={false}
        onApplyEssentials={onApply}
        onReset={onReset}
      />,
    );

    expect(screen.getByTestId('syllabus-interview-bar').textContent).toContain('2 remaining steps');
    expect(screen.getByTestId('syllabus-interview-bar').textContent).toContain('28m');
    fireEvent.click(screen.getByTestId('syllabus-interview-essentials-btn'));
    expect(onApply).toHaveBeenCalledOnce();
  });
});
